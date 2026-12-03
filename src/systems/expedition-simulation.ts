import { ENEMY_TYPES, EXPLORATION as rules, ITEM_TYPES, RULES } from '../config/balance'
import type { Expedition, ItemKind, Resident, Result, State } from '../core/types'
import { effectiveStat } from './attributes'
import { resolveCombatRound } from './combat'
import { receiveItem } from './equipment'
import { cargoIntake } from './expedition-cargo'
import { maxHP } from './metrics'
import { note, random } from './shared'

function record(trip: Expedition, time: number, text: string) {
  trip.log.unshift({ time, text })
  if (trip.log.length > rules.logLimit) trip.log.pop()
}

function arrive(trip: Expedition, at: number) {
  trip.phase = 'arrived'
  trip.remainingSeconds = 0
  record(trip, at, '已返回前哨，可清点行囊')
}

function beginReturn(trip: Expedition, at: number, reason: string) {
  trip.enemy = null
  trip.phase = 'returning'
  trip.remainingSeconds = Math.ceil(trip.elapsedSeconds * rules.returnFraction)
  record(trip, at, reason)
  if (trip.remainingSeconds === 0) arrive(trip, at)
}

export function recallExpedition(state: State, id: string): Result {
  const trip = state.expeditions.find(t => t.id === id)
  if (!trip || !['exploring', 'encounter', 'combat'].includes(trip.phase))
    return { ok: false, message: '此行程当前无法召回' }
  beginReturn(trip, state.lastTick, '接到召回指令，沿原路返程')
  return { ok: true, message: trip.phase === 'arrived' ? '居民已回到前哨' : '召回指令已确认' }
}

export function recoverExpedition(state: State, id: string): Result {
  const trip = state.expeditions.find(t => t.id === id)
  if (trip?.phase !== 'dead') return { ok: false, message: '当前没有待接回的阵亡居民' }
  trip.phase = 'returning'
  trip.remainingSeconds = rules.recoverySeconds
  record(trip, state.lastTick, '接回队出发，遗体与原有装备将带回前哨')
  return { ok: true, message: '已开始接回阵亡居民' }
}

function packSlots(state: State, person: Resident) {
  return rules.baseSlots + Math.floor(effectiveStat(state, person, 'S') / rules.strengthPerSlot)
}

function finishEvent(state: State, trip: Expedition, person: Resident, at: number) {
  trip.enemy = null
  if (trip.elapsedSeconds >= trip.durationSeconds || trip.events >= rules.maxEvents)
    return beginReturn(trip, at, '达到探索时限，开始返程')
  if (person.hp <= maxHP(person) * rules.retreatThreshold)
    return beginReturn(trip, at, '伤势严重，紧急返程')
  if (trip.loot.length >= packSlots(state, person))
    return beginReturn(trip, at, '装备行囊已满，开始返程')
  trip.phase = 'exploring'
  // Event cadence follows elapsed outbound time across encounters and combat rounds.
  trip.remainingSeconds = Math.min(trip.durationSeconds - trip.elapsedSeconds,
    rules.eventSeconds - trip.elapsedSeconds % rules.eventSeconds)
}

function scavenge(state: State, trip: Expedition, person: Resident, at: number) {
  const hours = trip.elapsedSeconds / 3600
  const chance = rules.equipmentChance * (1 + rules.perceptionBonus * effectiveStat(state, person, 'P'))
  if (trip.loot.length >= packSlots(state, person) || random(trip) >= chance) return
  const luck = effectiveStat(state, person, 'L')
  const legendary = hours >= rules.legendaryAfterHours ? rules.legendaryBase + rules.legendaryPerLuck * luck : 0
  const rare = rules.rareBase + rules.rarePerHour * Math.min(hours, rules.rareTimeCapHours) + rules.rarePerLuck * luck
  const roll = random(trip)
  const rarity = roll < legendary ? 'legendary' : roll < legendary + rare ? 'rare' : 'common'
  const pool = (Object.keys(ITEM_TYPES) as ItemKind[]).filter(kind => ITEM_TYPES[kind].rarity === rarity)
  const kind = pool[Math.floor(random(trip) * pool.length)]
  trip.loot.push(kind)
  record(trip, at, '找到' + ITEM_TYPES[kind].name)
}

function awardCredits(trip: Expedition, amount: number) {
  const earned = Math.min(rules.maxCredits - trip.credits, amount)
  trip.credits += earned
  return earned
}

function creditEntry(trip: Expedition, at: number, description: string, amount: number) {
  const earned = awardCredits(trip, amount)
  record(trip, at, description + (earned ? '，建设券 +' + earned : '，券袋已满'))
}

function useFieldKit(trip: Expedition, person: Resident, at: number) {
  const maximum = maxHP(person)
  if (!trip.kits || person.hp > maximum * rules.healThreshold) return
  person.hp = Math.min(maximum, person.hp + RULES.medical.healHP)
  trip.kits--
  record(trip, at, '已使用携带的医疗包')
}

// Noncombat sites use the same bag, effective attributes and persisted trip RNG as battle loot.
function exploreSite(state: State, trip: Expedition, person: Resident, at: number) {
  let draw = random(trip) * rules.sites.reduce((sum, site) => sum + site.weight, 0)
  const site = rules.sites.find(site => (draw -= site.weight) < 0)!
  switch (site.kind) {
    case 'shed':
      creditEntry(trip, at, '搜索废弃工棚', rules.searchCredits)
      scavenge(state, trip, person, at)
      break
    case 'relay':
      if (random(trip) < rules.siteCheckBase + rules.siteCheckPerStat * effectiveStat(state, person, 'I')) {
        creditEntry(trip, at, '修复中继箱，打开检修格', rules.relayCredits)
        scavenge(state, trip, person, at)
      } else record(trip, at, '中继箱线路烧断，未能打开检修格')
      break
    case 'slope':
      if (random(trip) < rules.siteCheckBase + rules.siteCheckPerStat * effectiveStat(state, person, 'A')) {
        creditEntry(trip, at, '穿过碎石坡，取回散落补给', rules.searchCredits)
      } else {
        const loss = Math.min(rules.slopeDamage, Math.max(0, person.hp - 1))
        person.hp -= loss
        record(trip, at, '碎石坡滑坠，损失 ' + Math.ceil(loss) + ' 点生命')
        useFieldKit(trip, person, at)
      }
      break
    case 'shelter': {
      const gain = Math.min(rules.restHP, maxHP(person) - person.hp)
      person.hp += gain
      record(trip, at, '在背风站棚休整' + (gain ? '，恢复 ' + Math.ceil(gain) + ' 点生命' : '，确认下一段路线'))
      break
    }
    case 'empty':
      record(trip, at, '发现空营地，物资已被搬走')
  }
}

function encounter(state: State, trip: Expedition, person: Resident, at: number) {
  const hours = trip.elapsedSeconds / 3600
  if (random(trip) < Math.min(rules.encounterCap, rules.encounterChance + hours * rules.encounterGrowth)) {
    const kind = random(trip) < rules.advancedEnemyChance ? 'glowMoth' : 'shaleMite'
    trip.enemy = { id: 'enemy', kind, hp: ENEMY_TYPES[kind].maxHP }
    trip.phase = 'combat'
    trip.remainingSeconds = RULES.combat.roundSeconds
    record(trip, at, '遭遇' + ENEMY_TYPES[kind].name)
    return
  }
  if (random(trip) < rules.tradePerCharisma * effectiveStat(state, person, 'C')) {
    creditEntry(trip, at, '驿站交换', rules.tradeCredits)
  } else {
    exploreSite(state, trip, person, at)
  }
  finishEvent(state, trip, person, at)
}

function fight(state: State, trip: Expedition, person: Resident, at: number) {
  const enemies = [trip.enemy!]
  const priorHP = person.hp
  resolveCombatRound(state, [person], enemies, undefined, trip, at)
  const damage = priorHP - person.hp
  if (damage > 0) {
    // Consecutive hits update a single entry. Treatment separates successive groups of hits.
    if (trip.log[0]?.damage === undefined) {
      record(trip, at, '')
      trip.log[0].damage = 0
    }
    const hit = trip.log[0]
    hit.damage = (hit.damage ?? 0) + damage
    hit.time = at
    hit.text = '交战损失 ' + Math.ceil(hit.damage) + ' 点生命，剩余 ' + Math.ceil(person.hp)
  }
  if (person.hp === 0) {
    trip.phase = 'dead'
    trip.remainingSeconds = 0
    trip.enemy = null
    trip.loot = []
    trip.credits = 0
    record(trip, at, '居民阵亡，拾获物遗失，等待接回')
    return
  }
  useFieldKit(trip, person, at)
  if (enemies.length) {
    trip.remainingSeconds = RULES.combat.roundSeconds
    return
  }
  creditEntry(trip, at, '击退生物', rules.searchCredits)
  scavenge(state, trip, person, at)
  finishEvent(state, trip, person, at)
}

function processBoundary(state: State, trip: Expedition, at: number) {
  if (trip.phase === 'returning') return arrive(trip, at)
  const person = state.residents.find(p => p.id === trip.residentId)!
  if (trip.phase === 'combat') return fight(state, trip, person, at)
  if (trip.phase === 'encounter') return encounter(state, trip, person, at)
  trip.events++
  trip.phase = 'encounter'
  trip.remainingSeconds = rules.encounterSeconds
  if (trip.events === 1) record(trip, at, '发现废土踪迹')
}

/** Settle at chronological boundaries across all trips, independent of caller chunk size. */
export function advanceExpeditions(state: State, seconds: number, fromMs: number) {
  let elapsed = 0
  while (elapsed < seconds) {
    const active = state.expeditions.filter(trip => trip.phase !== 'arrived' && trip.phase !== 'dead')
    if (!active.length) return
    const delta = Math.min(seconds - elapsed, ...active.map(trip => trip.remainingSeconds))
    elapsed += delta
    for (const trip of active) {
      trip.remainingSeconds -= delta
      if (trip.phase !== 'returning') trip.elapsedSeconds = Math.min(trip.durationSeconds, trip.elapsedSeconds + delta)
      if (trip.remainingSeconds === 0) processBoundary(state, trip, fromMs + elapsed * 1000)
    }
  }
}

/** Time beyond the offline encounter budget can only finish an already safe trip home. */
export function advanceReturnTransit(state: State, seconds: number, fromMs: number) {
  for (const trip of state.expeditions) {
    if (trip.phase !== 'returning') continue
    const elapsed = Math.min(seconds, trip.remainingSeconds)
    trip.remainingSeconds -= elapsed
    if (trip.remainingSeconds === 0) arrive(trip, fromMs + elapsed * 1000)
  }
}

export function claimExpedition(state: State, id: string): Result {
  const trip = state.expeditions.find(t => t.id === id)
  if (trip?.phase !== 'arrived') return { ok: false, message: '此行程没有待领取的行囊' }
  const { credits, kits, blocked } = cargoIntake(state, trip)
  if (blocked) return { ok:false, message:'库存已满，行囊已保留' }
  const firstItem = state.items.length
  while (trip.loot.length && receiveItem(state, trip.loot[0]).ok) {
    trip.loot.shift()
  }
  trip.kits -= kits
  trip.credits -= credits
  state.medical.kits += kits
  state.resources.credits += credits
  const complete = !trip.kits && !trip.credits && !trip.loot.length
  if (complete) state.expeditions = state.expeditions.filter(t => t !== trip)
  const items = state.items.slice(firstItem).map(({ id, kind }) => ({ id, kind }))
  const message = '清点行囊：建设券 +' + credits + '，医疗包 +' + kits + '，装备 +' + items.length
    + (complete ? '，行程已结束' : '，余下物资待领')
  note(state, message)
  return { ok:true, message, expeditionReceipt: {
    tripId: id, residentId: trip.residentId, credits, kits, items,
    remaining: { credits: trip.credits, kits: trip.kits, loot: [...trip.loot] },
  } }
}

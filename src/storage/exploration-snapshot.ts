import { ENEMY_TYPES, EXPLORATION, ITEM_TYPES, RULES } from '../config/balance'
import type { Enemy, EnemyKind, Expedition, ItemKind, State } from '../core/types'
import { effectiveStat } from '../systems/attributes'
import { defenseFields, readV6 } from './defense-snapshot'
import { SaveVersionError, id, integer, invalid, list, number, object, string } from './fields'

export function migrateV6(state: ReturnType<typeof readV6>): State {
  return { ...state, version: 7, expeditions: [], expeditionDepartures: [] }
}

function readEnemy(value: unknown): Enemy {
  const e = object(value, '探索敌人')
  if (e.id !== 'enemy' || typeof e.kind !== 'string' || !Object.hasOwn(ENEMY_TYPES, e.kind)) invalid('探索敌人')
  const kind = e.kind as EnemyKind
  return { id: 'enemy', kind, hp: integer(e.hp, '探索敌人生命值', 1, ENEMY_TYPES[kind].maxHP) }
}

function readTrip(value: unknown, state: State): Expedition {
  const t = object(value, '探索行程')
  const residentId = id(t.residentId)
  const person = state.residents.find(p => p.id === residentId)
  if (!person || person.adultAt !== null) invalid('探索居民')
  const phase = t.phase
  if (phase !== 'exploring' && phase !== 'encounter' && phase !== 'combat' && phase !== 'returning' &&
      phase !== 'dead' && phase !== 'arrived') invalid('探索阶段')
  if (phase !== 'arrived' && (person.roomId !== null || person.awaitingAssignment || person.pregnancy ||
      state.pairs.some(pair => pair.motherId === residentId || pair.fatherId === residentId))) invalid('外勤居民岗位或家庭')
  if (phase === 'dead' && person.hp !== 0) invalid('探索阵亡')
  if (person.hp === 0 && phase !== 'dead' && phase !== 'returning' && phase !== 'arrived') invalid('探索居民生命值')
  const durationSeconds = integer(t.durationSeconds, '计划时长')
  if (!EXPLORATION.durations.some(duration => duration === durationSeconds)) invalid('计划时长')
  const elapsedSeconds = integer(t.elapsedSeconds, '探索进度', 0, durationSeconds)
  if (phase === 'exploring' && elapsedSeconds === durationSeconds) invalid('探索已到期')
  const secondsLimit = {
    exploring: EXPLORATION.eventSeconds, encounter: EXPLORATION.encounterSeconds, combat: RULES.combat.roundSeconds,
    returning: Math.max(EXPLORATION.recoverySeconds, Math.ceil(durationSeconds * EXPLORATION.returnFraction)),
    dead: 0, arrived: 0,
  }[phase]
  const remainingSeconds = integer(t.remainingSeconds, '阶段剩余时间', secondsLimit ? 1 : 0, secondsLimit)
  const events = integer(t.events, '探索事件数', 0, Math.min(EXPLORATION.maxEvents, durationSeconds / EXPLORATION.eventSeconds))
  if (phase === 'exploring' && (elapsedSeconds + remainingSeconds > durationSeconds ||
      events >= durationSeconds / EXPLORATION.eventSeconds)) invalid('下次探索超出行程')
  const enemy = t.enemy === null ? null : readEnemy(t.enemy)
  if ((phase === 'combat') !== (enemy !== null)) invalid('探索战斗阶段')
  const startedAt = integer(t.startedAt, '出发时间', state.started, state.lastTick)
  const log = list(t.log, '探索记录', EXPLORATION.logLimit, raw => {
    const entry = object(raw, '探索记录')
    const logEntry = { time: integer(entry.time, '记录时间', startedAt, state.lastTick), text: string(entry.text, '记录内容', 1024) }
    return entry.damage === undefined ? logEntry : { ...logEntry, damage: number(entry.damage, '遭遇伤害', 0) }
  })
  if (log.some((entry, i) => i > 0 && log[i - 1].time < entry.time)) invalid('探索记录顺序')
  // Once home, the traveler can change clothes while an earlier bag still awaits collection.
  const strength = phase === 'arrived' ? RULES.growth.effectiveLimit : effectiveStat(state, person, 'S')
  const bagLimit = EXPLORATION.baseSlots + Math.floor(strength / EXPLORATION.strengthPerSlot)
  const loot = list(t.loot, '探索装备', bagLimit, item => {
    if (typeof item !== 'string' || !Object.hasOwn(ITEM_TYPES, item)) invalid('探索装备类型')
    return item as ItemKind
  })
  const credits = integer(t.credits, '探索建设券', 0, EXPLORATION.maxCredits)
  if ((phase === 'dead' || (phase === 'returning' && person.hp === 0)) && (credits || loot.length)) invalid('阵亡遗物')
  return {
    id: id(t.id), residentId, phase, seed: integer(t.seed, '探索种子', 0, 0xffffffff), startedAt,
    durationSeconds, elapsedSeconds, remainingSeconds, events,
    kits: integer(t.kits, '随行医疗包', 0, EXPLORATION.maxKits), credits, loot, enemy, log,
  }
}

export function readV7(value: unknown): State {
  const source = object(value, '基地')
  if (source.version !== 7) throw new SaveVersionError('此存档需要其他版本的游戏')
  const state: State = { version: 7, ...defenseFields(source), expeditions: [], expeditionDepartures: [] }
  state.expeditionDepartures = list(source.expeditionDepartures, '探索派遣登记', EXPLORATION.maxDepartures,
    value => integer(value, '派遣时间', state.started, state.lastTick))
  if (state.expeditionDepartures.some((time, i, times) => i > 0 && times[i - 1] > time)) invalid('派遣登记顺序')
  state.expeditions = list(source.expeditions, '探索行程', EXPLORATION.maxConcurrent, value => readTrip(value, state))
  const occupied = new Set([...state.rooms, ...state.residents, ...state.items].map(entity => entity.id))
  for (const event of state.incidents)
    if (event.type === 'infestation') for (const enemy of event.enemies) occupied.add(enemy.id)
  if (state.raid) {
    occupied.add(state.raid.id)
    for (const enemy of state.raid.enemies) occupied.add(enemy.id)
  }
  for (const reward of state.raidRewards) occupied.add(reward.raidId)
  const travelers = new Set<string>()
  const departures = [...state.expeditionDepartures]
  for (const trip of state.expeditions) {
    if (occupied.has(trip.id) || travelers.has(trip.residentId)) invalid('重复行程或外勤居民')
    if (/^[xaeipr]\d+$/.test(trip.id) && Number(trip.id.slice(1)) >= state.nextId) invalid('下一个编号')
    occupied.add(trip.id)
    travelers.add(trip.residentId)
    if (state.lastTick - trip.startedAt < EXPLORATION.windowSeconds * 1000) {
      const index = departures.indexOf(trip.startedAt)
      if (index < 0) invalid('行程缺少派遣登记')
      departures.splice(index, 1)
    }
  }
  return state
}

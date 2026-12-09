import { ENTRANCE_LEVELS, RAID, ROOM_TYPES, RULES } from '../config/balance'
import type { Raid, Result, Room, State } from '../core/types'
import { resolveCombatRound, type CombatHit } from './combat'
import { receiveItem } from './equipment'
import { connected } from './layout'
import { capacity, staff } from './metrics'
import { canRescue } from './population'
import { allocateId, note, random } from './shared'

/** Reserve one queue entry for an unfinished encounter's possible victory. */
export function pendingRewardLimit(raid: Raid | null) {
  return RAID.maxPendingRewards - (raid && raid.phase !== 'resolved' ? 1 : 0)
}

/** Begin one external encounter. The foreground scheduler and QA use the same generator. */
export function startRaid(state: State, count: number): Result {
  if (state.raid || state.raidRewards.length >= RAID.maxPendingRewards)
    return { ok: false, message: '外袭未结束或待领战利品已满' }
  if (!Number.isInteger(count) || count < 1 || count > RAID.maxEnemies)
    return { ok: false, message: '掠夺者数量无效' }
  const entrance = state.rooms.find(room => room.kind === 'entrance')
  if (!entrance) return { ok: false, message: '未找到前哨入口' }
  const hp = ENTRANCE_LEVELS[entrance.level - 1].hp
  const raid: Raid = {
    id: allocateId(state, 'a'), phase: 'warning', remaining: RAID.warningSeconds,
    gateHp: hp, gateMaxHp: hp, roomId: entrance.id, targetId: null,
    moves: 0, visited: [entrance.id], enemies: [], deadIds: [], outcome: null,
  }
  state.raid = raid
  for (let index = 0; index < count; index++)
    raid.enemies.push({id: allocateId(state, 'e'), kind: 'raider', hp: RAID.enemy.maxHP})
  note(state, '前哨预警：发现掠夺者 ×' + count)
  return { ok: true, message: '外袭警报已发出', roomId: entrance.id }
}

function scheduleRaid(state: State) {
  if (state.raidCooldown > 0) {
    state.raidCooldown--
    return
  }
  if (state.peakPopulation < RAID.minPopulation || state.raidRewards.length >= RAID.maxPendingRewards) return
  // Use foreground time only. Background wall time never queues missed arrivals.
  state.raidCooldown = RAID.checkSeconds - 1
  if (random(state) < RAID.chance) startRaid(state, 1 + Math.floor(random(state) * RAID.maxEnemies))
}

function stepGate(state: State, raid: Raid) {
  if (raid.phase === 'warning') {
    if (--raid.remaining === 0) {
      raid.phase = 'breaching'
      note(state, '掠夺者开始攻击大门')
    }
    return
  }
  raid.gateHp = Math.max(0, raid.gateHp - raid.enemies.length * RAID.gateDamage)
  if (raid.gateHp === 0) {
    raid.phase = 'combat'
    raid.remaining = RAID.roomSeconds
    note(state, '大门已突破，入口守卫迎战')
  }
}

export function gateDefenseStatus(state: State) {
  const entrance = state.rooms.find(room => room.kind === 'entrance')!
  const raid = state.raid
  const active = raid && raid.phase !== 'resolved'
  const maxHp = active ? raid.gateMaxHp : ENTRANCE_LEVELS[entrance.level - 1].hp
  const hp = active ? raid.gateHp : maxHp
  const warningSecondsLeft = raid?.phase === 'warning' ? raid.remaining : 0
  const pressure = (raid?.enemies.length ?? 0) * RAID.gateDamage
  const approaching = raid?.phase === 'warning' || raid?.phase === 'breaching'
  const defenders = raid?.phase === 'combat'
    ? state.residents.filter(person => person.roomId === raid.roomId && canRescue(person))
    : []
  return {
    raidId: raid?.id ?? null, phase: raid?.phase ?? 'idle', hp, maxHp, warningSecondsLeft,
    estimatedBreachSeconds: approaching && pressure > 0 ? warningSecondsLeft + Math.ceil(hp / pressure) : null,
    remaining: raid?.remaining ?? 0, roomId: raid?.roomId ?? null, targetId: raid?.targetId ?? null,
    visited: [...(raid?.visited ?? [])], moves: raid?.moves ?? 0, enemies: raid?.enemies.map(e => ({...e})) ?? [],
    deadIds: [...(raid?.deadIds ?? [])], defenderIds: defenders.map(p => p.id), outcome: raid?.outcome ?? null,
    rewards: state.raidRewards.map(reward => ({...reward})), cooldownSeconds: state.raidCooldown,
  }
}

/** Shortest traversable route to an unexplored room. Re-evaluate adjacency at each hop. */
export function raidRoute(state: State): string[] {
  const raid = state.raid
  if (!raid || raid.phase === 'resolved' || raid.moves >= RAID.maxMoves || raid.visited.length >= RAID.maxRooms)
    return []
  const start = state.rooms.find(r => r.id === raid.roomId)
  if (!start) return []
  const blocked = new Set(state.incidents.map(i => i.roomId))
  const rooms = state.rooms.filter(room => !blocked.has(room.id)).sort((a,b) => a.y - b.y || a.x - b.x)
  const visited = new Set(raid.visited)
  const queue = [start]
  const parent = new Map<string, string | null>([[start.id, null]])
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]
    for (const room of rooms) {
      if (parent.has(room.id) || !connected(current, room)) continue
      parent.set(room.id, current.id)
      if (room.kind !== 'lift' && !visited.has(room.id)) {
        const path = [room.id]
        let id = current.id
        while (id !== start.id) {
          path.push(id)
          id = parent.get(id)!
        }
        return path.reverse()
      }
      queue.push(room)
    }
  }
  return []
}

function finishRaid(state: State, raid: Raid, outcome: 'repelled' | 'escaped') {
  raid.phase = 'resolved'
  raid.outcome = outcome
  raid.roomId = state.rooms.find(room => room.kind === 'entrance')!.id
  raid.targetId = null
  raid.remaining = 0
  if (outcome === 'repelled') {
    state.raidRewards.push({
      raidId: raid.id, credits: RAID.credits,
      item: random(state) < RAID.itemChance ? RAID.itemKind : null,
    })
  }
  state.raidCooldown = RAID.cooldownSeconds
  note(state, outcome === 'repelled' ? '前哨守卫击退外袭，大门已修复' : '掠夺者撤出前哨，大门已修复')
}

function planMovement(state: State, raid: Raid) {
  const [next] = raidRoute(state)
  if (!next) {
    finishRaid(state, raid, 'escaped')
    return
  }
  raid.phase = 'moving'
  raid.targetId = next
  raid.remaining = RAID.moveSeconds
}

function enterRoom(state: State, raid: Raid, room: Room) {
  raid.roomId = room.id
  raid.targetId = null
  raid.moves++
  if (room.kind === 'lift' || raid.visited.includes(room.id)) {
    planMovement(state, raid)
    return
  }
  raid.visited.push(room.id)
  raid.phase = 'combat'
  raid.remaining = RAID.roomSeconds
  note(state, '掠夺者进入' + ROOM_TYPES[room.kind].name)
}

function stepMovement(state: State, raid: Raid) {
  if (raid.moves >= RAID.maxMoves) return finishRaid(state, raid, 'escaped')
  const target = state.rooms.find(room => room.id === raid.targetId)
  const from = state.rooms.find(room => room.id === raid.roomId)
  if (!target || !from || !connected(from, target) || state.incidents.some(i => i.roomId === target.id)) {
    // A repeatedly interrupted leg consumes the same finite route budget as a completed leg.
    raid.moves++
    planMovement(state, raid)
    return
  }
  if (--raid.remaining === 0) enterRoom(state, raid, target)
}

function stepRoom(state: State, raid: Raid, hits?: CombatHit[]) {
  const room = state.rooms.find(r => r.id === raid.roomId)!
  const guards = staff(state, room).filter(canRescue)
  raid.remaining--
  // First give reinforcements a full round to arrive. Read holders and positions anew each round.
  if ((RAID.roomSeconds - raid.remaining) % RULES.combat.roundSeconds === 0) {
    resolveCombatRound(state, guards, raid.enemies, hits)
    for (const guard of guards) {
      if (guard.hp === 0 && !raid.deadIds.includes(guard.id)) raid.deadIds.push(guard.id)
    }
    if (!raid.enemies.length) {
      finishRaid(state, raid, 'repelled')
      return
    }
  }
  if (raid.remaining === 0) {
    if (!guards.some(person => person.hp > 0)) planMovement(state, raid)
    else raid.remaining = RAID.roomSeconds
  }
}

/** One foreground model second. The offline clock never calls this hook. */
export function stepRaid(state: State, hits?: CombatHit[]) {
  const raid = state.raid
  if (!raid) return scheduleRaid(state)
  switch (raid.phase) {
    case 'warning':
    case 'breaching':
      return stepGate(state, raid)
    case 'moving':
      return stepMovement(state, raid)
    case 'combat':
      return stepRoom(state, raid, hits)
    case 'resolved':
      state.raid = null
  }
}

/** Settle only what fits. Unclaimed components remain attached to the same raid across retries. */
export function claimRaidReward(state: State, raidId: string): Result {
  const reward = state.raidRewards.find(entry => entry.raidId === raidId)
  if (!reward) return { ok: false, message: '没有这笔待领战利品' }
  const freeCredits = Math.max(0, Math.floor(capacity(state).credits - state.resources.credits))
  const credits = Math.min(reward.credits, freeCredits)
  const item = reward.item ? receiveItem(state, reward.item) : null
  if (credits <= 0 && !item?.ok)
    return { ok: false, message: item?.message ?? '建设券已满' }
  state.resources.credits += credits
  reward.credits -= credits
  if (item?.ok) reward.item = null
  if (!reward.credits && !reward.item)
    state.raidRewards = state.raidRewards.filter(entry => entry !== reward)
  const message = [
    credits > 0 ? '战果建设券 +' + credits : '',
    item?.ok ? item.message : '',
    reward.credits || reward.item ? '剩余战利品已保留' : '',
  ].filter(Boolean).join(' · ')
  note(state, message)
  return { ok: true, message }
}

import { ENTRANCE_LEVELS, RAID } from '../config/balance'
import type { Raid, Result, State } from '../core/types'
import { canRescue } from './population'
import { allocateId, note, random } from './shared'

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

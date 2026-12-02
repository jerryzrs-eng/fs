import { ENTRANCE_LEVELS } from '../config/balance'
import type { State } from '../core/types'
import { staff, receptionCharisma, workerCap } from './metrics'
import { canRescue } from './population'

export function entranceStatus(state: State) {
  const door = state.rooms.find(r => r.kind === 'entrance')!
  const guards = staff(state, door)
  return {
    roomId: door.id, level: door.level, guardCapacity: workerCap(door),
    guardIds: guards.map(p => p.id), combatantIds: guards.filter(canRescue).map(p => p.id),
    waitingArrivalIds: state.residents.filter(p => p.awaitingAssignment).map(p => p.id),
    charisma: receptionCharisma(state, door),
  }
}

export function entranceUpgradeQuote(state: State) {
  const { level } = state.rooms.find(r => r.kind === 'entrance')!
  const current = ENTRANCE_LEVELS[level - 1]
  const next = ENTRANCE_LEVELS[level]
  const active = state.raid && state.raid.phase !== 'resolved'
  const reason = active ? '外袭期间无法升级入口' : !next ? '该设施已达最高等级'
    : state.resources.credits < next.cost ? '升级所需建设券不足' : null
  return {
    level, nextLevel: next ? level + 1 : null, cost: next?.cost ?? null,
    capacity: current.capacity, nextCapacity: next?.capacity ?? null,
    hp: current.hp, nextHp: next?.hp ?? null, reason, canUpgrade: !reason,
  }
}

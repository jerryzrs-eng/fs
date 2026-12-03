import { isAway } from './expedition-presence'
import { RULES } from '../config/balance'
import type { Resident, Result, Room, State } from '../core/types'
import { maxHP } from './metrics'
import { note } from './shared'

export function medicalStorage(state: Pick<State, 'medical' | 'rooms'>) {
  const capacity = state.rooms.reduce((sum, room) => sum + medicalCapacity(room), 0)
  return { kits: state.medical.kits, capacity }
}

export function medicalCollectReason(state: Pick<State, 'rooms' | 'medical'>) {
  const { kits, capacity } = medicalStorage(state)
  return kits >= capacity ? '医疗包库存已满' : null
}

export function medicalCapacity(room: Room) {
  return room.kind === 'medbay' ? room.size * room.level * RULES.medical.kitsPerLevel : 0
}

export function careStatus(state: State, residentId: string) {
  const resident = state.residents.find(p => p.id === residentId)
  if (!resident) return null
  const hp = resident.hp, maximum = maxHP(resident), { kits } = state.medical
  const { healHP, reviveCost, reviveFraction } = RULES.medical
  const awayReason = isAway(state,residentId) ? '居民尚未返回前哨' : null
  const healReason = awayReason ?? (hp === 0 ? '已故居民需要复活' : hp >= maximum ? '生命值已满' : kits < 1 ? '医疗包不足' : null)
  const reviveReason = awayReason ?? (hp > 0 ? '居民仍然存活' : state.resources.credits < reviveCost ? '复活所需建设券不足' : null)
  return { hp, maxHP: maximum, kits, healHP: Math.min(healHP, maximum - hp),
    reviveHP: Math.max(1, Math.floor(maximum * reviveFraction)), reviveCost, healReason, reviveReason }
}

export function care(state: State, action: { type: 'heal' | 'revive'; residentId: string; expectedHp?: number }): Result {
  const status = careStatus(state, action.residentId)
  if (!status) return { ok: false, message: '未找到该居民' }
  const reason = action.type === 'heal' ? status.healReason : status.reviveReason
  if (reason) return { ok: false, message: reason }
  const person = state.residents.find(p => p.id === action.residentId)!
  if (action.type === 'heal') {
    if (action.expectedHp !== undefined && status.hp !== action.expectedHp)
      return { ok: false, message: '生命值已变化，请重新确认治疗' }
    state.medical.kits--
    person.hp += status.healHP
  } else {
    restoreResident(state, person, status.reviveCost, status.reviveHP)
  }
  const message = action.type === 'heal' ? person.name + ' 已接受治疗' : person.name + ' 已复活'
  note(state, message)
  return { ok: true, message }
}

export function restoreResident(state: State, person: Resident, cost: number, hp: number) {
  state.resources.credits -= cost
  person.hp = hp
  if (person.adultAt !== null && person.adultAt <= state.lastTick) {
    person.adultAt = null
    note(state, person.name + ' 已成年，可分配岗位')
  }
}

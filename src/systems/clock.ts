import { isAway } from './expedition-presence'
import { advanceExpeditions, advanceReturnTransit } from './expedition-simulation'
import { EXPLORATION, ROOM_TYPES, RULES } from '../config/balance'
import type { State } from '../core/types'
import { effectiveStat, trainingDuration } from './attributes'
import { progressPairs, settleLifeDeadlines } from './population'
import type { CombatHit } from './combat'
import { stepRaid } from './raids'
import { stepIncidents } from './incidents'
import { consumption, isProductionRoom, reserves, maxHP, roomSeconds, staff, unpoweredRooms } from './metrics'

function occupiedRooms(state: State) {
  const ids = new Set(state.incidents.map(i => i.roomId))
  if (state.raid?.phase === 'combat') ids.add(state.raid.roomId)
  return ids
}

function progressWork(state: State, seconds: number, cut: Set<string>) {
  const burning = occupiedRooms(state)
  for (const room of state.rooms) {
    room.heat = Math.max(0, room.heat - RULES.rush.coolPerSecond * seconds)
    if (cut.has(room.id) || burning.has(room.id)) continue
    const stat = ROOM_TYPES[room.kind].trainingStat
    if (stat) {
      for (const person of staff(state, room)) {
        if (person.stats[stat] < RULES.people.statLimit)
          person.trainingSeconds = Math.min(trainingDuration(person, stat), person.trainingSeconds + seconds)
      }
    } else if (isProductionRoom(room) && room.progress < 1) {
      room.progress = Math.min(1, room.progress + seconds / roomSeconds(state, room))
    }
  }
}

function step(state: State, offline: boolean, hits?: CombatHit[]) {
  const use = consumption(state)
  const reserve = reserves(state, use)
  for (const resource of ['power', 'food', 'water'] as const)
    state.resources[resource] = Math.max(0, state.resources[resource] - use[resource])
  const cut = unpoweredRooms(state, use)
  progressWork(state, 1, cut)
  if (!offline) progressPairs(state, cut)
  const { minHP, minHappiness, dehydrationLoss, hungerLoss, moraleRecovery, hpRecovery, moraleTarget } =
    RULES.people
  const burning = occupiedRooms(state)
  const quarters = new Set(state.rooms.filter(r => r.kind === 'quarters').map(r => r.id))
  for (const p of state.residents) {
    if (p.hp <= 0 || isAway(state,p.id)) continue
    if (state.resources.food < reserve.food) p.happiness = Math.max(minHappiness, p.happiness - hungerLoss)
    else if (p.happiness < moraleTarget) p.happiness = Math.min(moraleTarget, p.happiness + moraleRecovery)
    if (state.resources.water < reserve.water) p.hp = Math.max(Math.min(minHP, p.hp), p.hp - dehydrationLoss)
    else if (p.hp >= Math.floor(maxHP(p) * RULES.medical.recoveryThreshold) && (!p.roomId || !burning.has(p.roomId))) {
      const recovery = hpRecovery * (1 + effectiveStat(state, p, 'I') * RULES.people.carePerIntelligence)
      p.hp = Math.min(maxHP(p), p.hp + recovery * (p.roomId && quarters.has(p.roomId) ? RULES.medical.quartersRecoveryMultiplier : 1))
    }
  }
  stepIncidents(state, offline, hits)
  if (!offline) stepRaid(state, hits)
}

/**
 * lastTick is the persistent settlement cursor. Retaining fractional milliseconds
 * between calls makes a sequence of animation frames equivalent to a single step.
 */
export function advance(state: State, now: number, offline = false, hits?: CombatHit[]): void {
  if (!Number.isFinite(now) || now <= state.lastTick) return
  const seconds = Math.floor((now - state.lastTick) / 1000)
  if (seconds === 0) return
  const end = state.lastTick + seconds * 1000
  const away = offline || seconds > RULES.clock.stalledSeconds
  const charged = away ? Math.min(seconds, RULES.clock.offlineDrainSeconds) : seconds
  for (let i = 0; i < charged; i++) {
    state.lastTick += 1000
    step(state, away, away ? undefined : hits)
    advanceExpeditions(state, 1, state.lastTick - 1000)
    settleLifeDeadlines(state, state.lastTick - 1000, state.lastTick)
  }
  if (away && seconds > charged) {
    const travel = Math.min(seconds, EXPLORATION.offlineSeconds) - charged
    if (travel > 0) advanceExpeditions(state, travel, state.lastTick)
    const transit = seconds - charged - travel
    if (transit > 0) advanceReturnTransit(state, transit, state.lastTick + travel * 1000)
    const rested = Math.min(seconds, RULES.clock.maxOfflineSeconds) - charged
    if (rested > 0) progressWork(state, rested, unpoweredRooms(state))
    settleLifeDeadlines(state, state.lastTick, end)
  }
  state.lastTick = end
}

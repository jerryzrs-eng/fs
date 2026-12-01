import { RULES } from '../config/balance'
import type { State } from '../core/types'

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

/** Seed travels in the save so replay and recovery continue the same random sequence. */
export function random(state: State): number {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  return state.seed / 0x100000000
}

export function note(state: State, text: string, time = state.lastTick) {
  state.log.unshift({ time, text })
  if (state.log.length > RULES.logLimit) state.log.pop()
}

/** One save cursor for rooms, people, items and active enemies, including imported custom IDs. */
export function allocateId(state: Pick<State, 'rooms' | 'residents' | 'items' | 'incidents' | 'nextId'>, prefix: 'r' | 'p' | 'i' | 'e') {
  const occupied = new Set([...state.rooms, ...state.residents, ...state.items].map(entry => entry.id))
  for (const incident of state.incidents) {
    if (incident.type === 'infestation')
      for (const enemy of incident.enemies) occupied.add(enemy.id)
  }
  let n = state.nextId
  while (n < Number.MAX_SAFE_INTEGER && occupied.has(prefix + n)) n++
  if (n === Number.MAX_SAFE_INTEGER) {
    // Keep the valid cursor as a sentinel and use a free number below it.
    state.nextId = n
    n = 1
    while (occupied.has(prefix + n)) n++
  } else {
    state.nextId = n + 1
  }
  return prefix + n
}

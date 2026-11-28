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

import type { Expedition } from '../core/types'

/** Arrived residents are home even if their cargo still awaits storage space. */
export function isAway(state: { expeditions?: readonly Expedition[] }, residentId: string) {
  return state.expeditions?.some(t => t.residentId === residentId && t.phase !== 'arrived') ?? false
}

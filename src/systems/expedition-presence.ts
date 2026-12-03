import type { Expedition, State } from '../core/types'

/** Arrived residents are home even if their cargo still awaits storage space. */
export function isAway(state: { expeditions?: readonly Expedition[] }, residentId: string) {
  return state.expeditions?.some(t => t.residentId === residentId && t.phase !== 'arrived') ?? false
}

/** The roster keeps every bed. An arrived traveler is home before the bag is claimed. */
export function shelterPresence(state: State) {
  const away = state.expeditions.filter(t => t.phase !== 'arrived')
  const absent = new Set(away.map(t => t.residentId))
  const living = state.residents.filter(p => p.hp > 0)
  const livingAway = living.filter(p => absent.has(p.id)).length
  return { total: state.residents.length, home: state.residents.length - absent.size, away: absent.size,
    living: living.length, livingAway, livingHome: living.length - livingAway }
}

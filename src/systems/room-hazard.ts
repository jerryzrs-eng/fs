import type { State } from '../core/types'

export function roomHazard(state: State, roomId: string | null) {
  if (state.raid?.phase === 'combat' && state.raid.roomId === roomId) return 'raid'
  return state.incidents.find(i => i.roomId === roomId)?.type ?? null
}

export function raidAt(state: State, roomId: string) {
  const raid = state.raid
  return raid?.roomId === roomId && (raid.phase === 'combat' || raid.phase === 'moving')
}

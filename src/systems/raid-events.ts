import type { Raid, State } from '../core/types'

/** A change between two published snapshots. Consumers can always rebuild the view from gateDefenseStatus. */
export interface RaidCommit {
  at: number
  raidId: string
  phase: Raid['phase'] | 'idle'
  previousPhase: Raid['phase'] | 'idle'
  roomId: string | null
  targetId: string | null
  gateHp: number | null
  enemyHits: { id: string; hp: number }[]
  residentHits: { id: string; hp: number }[]
  deadIds: string[]
}

export function raidCommit(previous: State, next: State): RaidCommit | null {
  const before = previous.raid
  const after = next.raid
  const raidId = after?.id ?? before?.id
  if (!raidId) return null
  const same = after?.id === before?.id
  const enemyHits = same && before && after ? before.enemies.flatMap(enemy => {
    const hp = after.enemies.find(e => e.id === enemy.id)?.hp ?? 0
    return hp < enemy.hp ? [{id: enemy.id, hp}] : []
  }) : []
  const residentHits = before?.phase === 'combat' ? previous.residents.flatMap(p => {
    if (p.roomId !== before.roomId) return []
    const survivor = next.residents.find(n => n.id === p.id)
    return survivor && survivor.hp < p.hp ? [{id: p.id, hp: survivor.hp}] : []
  }) : []
  const deadIds = (after?.deadIds ?? []).filter(id => !before?.deadIds.includes(id))
  if (same && before?.phase === after?.phase && before?.gateHp === after?.gateHp &&
      before?.roomId === after?.roomId && before?.targetId === after?.targetId &&
      !enemyHits.length && !residentHits.length && !deadIds.length) return null
  return {
    at: next.lastTick, raidId, previousPhase: before?.phase ?? 'idle', phase: after?.phase ?? 'idle',
    roomId: after?.roomId ?? null, targetId: after?.targetId ?? null,
    gateHp: after?.gateHp ?? null, enemyHits, residentHits, deadIds,
  }
}

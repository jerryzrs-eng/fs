import { RAID } from '../../config/balance'
import type { Action, State } from '../../core/types'
import type { CombatHit } from '../../systems/combat'
import type catalog from './catalog.json'

export type Sound = keyof typeof catalog
export type Feedback = { sound: Sound; roomId?: string | null }
const actions: Partial<Record<Action['type'], Sound>> = {
  build: 'room.build', upgrade: 'room.upgrade', demolish: 'room.remove', collect: 'room.collect',
  collectBatch: 'room.collect', emergencyRescue: 'resident.revive', claimRaidReward: 'voucher.gain',
  heal: 'resident.heal', revive: 'resident.revive', recruit: 'resident.recruit', giveBirth: 'resident.birth',
  claimTraining: 'training.complete', orderItem: 'voucher.spend', equip: 'equipment.equip', equipItem: 'equipment.equip',
  unequip: 'equipment.remove', unequipItem: 'equipment.remove', transferItem: 'equipment.transfer',
}

export function committedSounds(previous: State, next: State, hits: readonly CombatHit[], action?: Action): Feedback[] {
  const sounds: Feedback[] = []
  function add(sound: Sound, roomId?: string | null) { sounds.push({ sound, roomId }) }
  const incidentKey = (event: State['incidents'][number]) => event.type + '/' + event.roomId
  const oldIncidents = new Map(previous.incidents.map(e => [incidentKey(e), e]))
  for (const event of next.incidents) {
    const old = oldIncidents.get(incidentKey(event))
    oldIncidents.delete(incidentKey(event))
    if (!old) add(event.type === 'fire' ? 'room.fire.start' : 'alarm.invasion', event.roomId)
  }
  for (const event of oldIncidents.values()) add(event.type === 'fire' ? 'room.fire.end' : 'combat.win', event.roomId)

  const before = previous.raid, after = next.raid
  if (after && before?.id !== after.id && after.phase !== 'resolved') add('alarm.raid')
  if (before && before.phase !== 'resolved') {
    const same = after?.id === before.id ? after : null
    const approachingAt = Math.floor(RAID.warningSeconds / 2)
    if (before.phase === 'warning' && before.remaining > approachingAt &&
        (same?.phase !== 'warning' || same.remaining <= approachingAt)) add('raid.approach')
    if (same && before.gateHp > same.gateHp) {
      add(same.gateHp > 0 ? 'gate.impact' : 'gate.breach')
    }
    // A multi-second committed tick can contain both resolution and removal.
    if (!same || same.phase === 'resolved') {
      const won = same?.outcome === 'repelled' ||
        next.raidRewards.some(reward => reward.raidId === before.id) ||
        (action?.type === 'claimRaidReward' && action.raidId === before.id)
      add(won ? 'combat.win' : 'combat.lose')
      add('gate.repair')
    }
  }

  const residents = new Map(previous.residents.map(p => [p.id, p]))
  for (const hit of hits) {
    const roomId = residents.get(hit.attacker === 'resident' ? hit.attackerId : hit.targetId)?.roomId
    add(hit.attacker === 'resident' ? 'resident.attack' : 'enemy.attack', roomId)
    add(hit.attacker === 'resident' ? 'enemy.hit' : 'resident.hit', roomId)
  }
  for (const person of next.residents) {
    const old = residents.get(person.id)
    if (!old) continue
    if (old.hp > 0 && person.hp === 0) add('resident.death', old.roomId)
    if (old.adultAt !== null && person.adultAt === null) add('resident.adult', person.roomId)
  }
  if (action) {
    const sound = actions[action.type]
    if (sound) add(sound, 'roomId' in action ? action.roomId : undefined)
    if (action.type === 'rush' && !next.incidents.some(i => i.type === 'fire' && i.roomId === action.roomId))
      add('room.collect', action.roomId)
    if (action.type === 'assign') {
      const from = previous.rooms.find(r => r.id === residents.get(action.residentId)?.roomId)
      const to = next.rooms.find(r => r.id === action.roomId)
      add(from && to && from.y !== to.y ? 'lift.start' : 'resident.step', action.roomId)
      if (next.incidents.some(i => i.type === 'fire' && i.roomId === action.roomId)) add('fire.suppress', action.roomId)
    }
  }
  return sounds
}

import { isAway } from './expedition-presence'
import { roomHazard } from './room-hazard'
import { RAID, ENEMY_TYPES, ROOM_TYPES, RULES } from '../config/balance'
import type { DamageRange, Enemy, Raider, EnemyKind, InfestationIncident, Resident, Result, Room, State } from '../core/types'
import { weaponDamage } from './equipment'
import { staff, workerCap } from './metrics'
import { canRescue } from './population'
import { allocateId, note, random } from './shared'

export interface CombatHit {
  attacker: 'resident' | 'enemy'
  attackerId: string
  targetId: string
}

function rollDamage(state: { seed: number }, range: DamageRange) {
  return range.min + Math.floor(random(state) * (range.max - range.min + 1))
}

export function defeatResident(state: State, person: Resident, at = state.lastTick) {
  if (person.hp <= 0) return
  person.awaitingAssignment = false
  person.hp = 0
  person.roomId = null
  person.trainingSeconds = 0
  state.pairs = state.pairs.filter(pair => pair.motherId !== person.id && pair.fatherId !== person.id)
  note(state, person.name + (isAway(state,person.id) ? ' 在废土阵亡，等待接回' : ' 已阵亡，可在居民档案中复活'), at)
}

/** Run one round on the supplied combatants; the caller owns time and encounter location. */
export function resolveCombatRound(state: State, defenders: readonly Resident[], enemies: (Enemy | Raider)[], hits?: CombatHit[], rng: { seed: number } = state, at = state.lastTick) {
  const guards = defenders.filter(p => p.hp > 0 && canRescue(p))
  for (const guard of guards) {
    const enemy = enemies[0]
    if (!enemy) break
    const weapon = weaponDamage(state, guard.id)
    if (!weapon) continue
    enemy.hp = Math.max(0, enemy.hp - rollDamage(rng, weapon))
    hits?.push({ attacker: 'resident', attackerId: guard.id, targetId: enemy.id })
    if (enemy.hp === 0) enemies.shift()
  }
  for (const enemy of enemies) {
    if (!guards.length) break
    const index = Math.floor(random(rng) * guards.length)
    const target = guards[index]
    const damage = rollDamage(rng, enemy.kind === 'raider' ? RAID.enemy.damage : ENEMY_TYPES[enemy.kind].damage)
    hits?.push({ attacker: 'enemy', attackerId: enemy.id, targetId: target.id })
    if (damage >= target.hp) {
      defeatResident(state, target, at)
      guards.splice(index, 1)
    } else {
      target.hp -= damage
    }
  }
}

export function startInfestation(state: State, room: Room, kind: EnemyKind, count: number): Result {
  const target = state.rooms.find(r => r.id === room.id)
  if (!target || target.kind === 'entrance' || target.kind === 'lift') return { ok: false, message: '此房间不适合生物群栖居' }
  if (roomHazard(state, target.id)) return { ok: false, message: '房间已有事故' }
  if (!Object.hasOwn(ENEMY_TYPES, kind) || !Number.isSafeInteger(count) || count < 1 || count > RULES.combat.maxEnemies)
    return { ok: false, message: '生物类型或数量无效' }
  const event: InfestationIncident = { type: 'infestation', roomId: target.id, enemies: [], elapsedSeconds: 0 }
  state.incidents.push(event)
  for (let i = 0; i < count; i++)
    event.enemies.push({ id: allocateId(state, 'e'), kind, hp: ENEMY_TYPES[kind].maxHP })
  const message = ROOM_TYPES[target.kind].name + ' 发现' + ENEMY_TYPES[kind].name + ' ×' + count
  note(state, message)
  return { ok: true, message, roomId: target.id }
}

/** Called once per settled model second, including eligible offline seconds. */
export function stepCombat(state: State, event: InfestationIncident, hits?: CombatHit[]) {
  event.elapsedSeconds++
  if (event.elapsedSeconds % RULES.combat.roundSeconds !== 0) return
  const room = state.rooms.find(r => r.id === event.roomId)
  if (!room) return
  resolveCombatRound(state, staff(state, room), event.enemies, hits)
  if (event.enemies.length === 0) {
    state.incidents = state.incidents.filter(i => i !== event)
    note(state, ROOM_TYPES[room.kind].name + ' 生物入侵已解除')
  }
}

export function incidentStatus(state: State, roomId: string) {
  const event = state.incidents.find(i => i.roomId === roomId)
  const room = state.rooms.find(r => r.id === roomId)
  if (!event || !room) return null
  const crew = staff(state, room)
  const eligible = state.residents.filter(p => p.hp > 0 && canRescue(p) && !isAway(state,p.id))
  return {
    ...event,
    defenderIds: eligible.filter(p => p.roomId === roomId).map(p => p.id),
    supportIds: crew.length >= workerCap(room) ? [] : eligible.filter(p => p.roomId !== roomId).map(p => p.id),
  }
}

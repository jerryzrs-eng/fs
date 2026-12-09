import { roomHazard } from './room-hazard'
import { ROOM_TYPES, RULES } from '../config/balance'
import type { FireIncident, Room, State } from '../core/types'
import { effectiveStat } from './attributes'
import { startInfestation, stepCombat, type CombatHit } from './combat'
import { touchesFloor, touchesSide } from './layout'
import { staff } from './metrics'
import { canRescue } from './population'
import { earnXP } from './people'
import { note, random } from './shared'

function susceptible(state: State, room: Room) {
  return (
    room.kind !== 'lift' && room.kind !== 'entrance' && !roomHazard(state, room.id)
  )
}

export function ignite(state: State, room: Room) {
  if (!susceptible(state, room)) return
  const { baseStrength, levelStrength, sizeStrength } = RULES.fire
  const strength = baseStrength * (1 + levelStrength * (room.level - 1) + sizeStrength * (room.size - 1))
  state.incidents.push({ type: 'fire', roomId: room.id, strength, age: 0, spread: false })
  note(state, ROOM_TYPES[room.kind].name + ' 出现火情')
}

function fightFire(state: State, fire: FireIncident, offline: boolean) {
  const room = state.rooms.find((r) => r.id === fire.roomId)
  if (!room) return
  const rules = RULES.fire
  const team = staff(state, room).filter(canRescue)
  fire.age++
  fire.strength -= rules.fuelLoss
  for (const person of team) {
    person.hp = Math.max(Math.min(person.hp, RULES.people.minHP), person.hp - rules.damage)
    fire.strength -= rules.crewStrength + effectiveStat(state, person, 'E') * rules.enduranceStrength
  }
  if (fire.strength <= 0) {
    state.incidents = state.incidents.filter((i) => i !== fire)
    for (const person of team) earnXP(state, person, rules.xp)
    note(state, ROOM_TYPES[room.kind].name + ' 火情解除')
    return
  }
  if (
    team.length ||
    offline ||
    fire.spread ||
    fire.age < rules.spreadAge ||
    state.incidents.filter(i => i.type === 'fire').length >= rules.simultaneousLimit
  )
    return
  fire.spread = true
  const targets = state.rooms.filter(
    (other) => susceptible(state, other) && (touchesSide(room, other) || touchesFloor(room, other))
  )
  if (targets.length && random(state) < rules.spreadChance)
    ignite(state, targets[Math.floor(random(state) * targets.length)]!)
}

function scheduleFire(state: State, age: number) {
  const { grace, checkSeconds, chance, maxChance, extraRoomChance } = RULES.fire
  if (age < grace || age % checkSeconds !== 0 || state.incidents.some(i => i.type === 'fire')) return
  if (random(state) >= Math.min(maxChance, chance + state.rooms.length * extraRoomChance)) return
  const rooms = state.rooms.filter(r => susceptible(state, r))
  if (rooms.length) ignite(state, rooms[Math.floor(random(state) * rooms.length)]!)
}

function scheduleInfestation(state: State, age: number) {
  const rules = RULES.combat
  if (age < rules.grace || age % rules.checkSeconds !== 0 || state.peakPopulation < rules.minPopulation) return
  if (state.incidents.filter(i => i.type === 'infestation').length >= rules.simultaneousLimit) return
  const rooms = state.rooms.filter(r => susceptible(state, r))
  if (!rooms.length || random(state) >= rules.chance) return
  const room = rooms[Math.floor(random(state) * rooms.length)]!
  const advanced = state.peakPopulation >= rules.advancedPopulation
  const kind = advanced && random(state) < rules.advancedChance ? 'glowMoth' : 'shaleMite'
  const limit = advanced ? Math.min(rules.maxEnemies, room.level + room.size) : 1
  const count = limit > 1 ? 1 + Math.floor(random(state) * limit) : 1
  startInfestation(state, room, kind, count)
}

export function stepIncidents(state: State, offline: boolean, hits?: CombatHit[]) {
  for (const event of [...state.incidents]) {
    if (event.type === 'fire') fightFire(state, event, offline)
    else stepCombat(state, event, hits)
  }
  if (offline) return
  const age = Math.floor((state.lastTick - state.started) / 1000)
  scheduleFire(state, age)
  scheduleInfestation(state, age)
}

import { ROOM_TYPES, RULES } from '../config/balance'
import type { Incident, Room, State } from '../core/types'
import { effectiveStat } from './attributes'
import { touchesFloor, touchesSide } from './layout'
import { staff } from './metrics'
import { canRescue } from './population'
import { earnXP } from './people'
import { note, random } from './shared'

function susceptible(state: State, room: Room) {
  return (
    room.kind !== 'lift' && room.kind !== 'entrance' && !state.incidents.some((i) => i.roomId === room.id)
  )
}

export function ignite(state: State, room: Room) {
  if (!susceptible(state, room)) return
  const { baseStrength, levelStrength, sizeStrength } = RULES.fire
  const strength = baseStrength * (1 + levelStrength * (room.level - 1) + sizeStrength * (room.size - 1))
  state.incidents.push({ type: 'fire', roomId: room.id, strength, age: 0, spread: false })
  note(state, ROOM_TYPES[room.kind].name + ' 出现火情')
}

function fightFire(state: State, fire: Incident, offline: boolean) {
  const room = state.rooms.find((r) => r.id === fire.roomId)
  if (!room) return
  const rules = RULES.fire
  const team = staff(state, room).filter(canRescue)
  fire.age++
  fire.strength -= rules.fuelLoss
  for (const person of team) {
    person.hp = Math.max(RULES.people.minHP, person.hp - rules.damage)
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
    state.incidents.length >= rules.simultaneousLimit
  )
    return
  fire.spread = true
  const targets = state.rooms.filter(
    (other) => susceptible(state, other) && (touchesSide(room, other) || touchesFloor(room, other))
  )
  if (targets.length && random(state) < rules.spreadChance)
    ignite(state, targets[Math.floor(random(state) * targets.length)]!)
}

const handlers: Record<Incident['type'], (state: State, event: Incident, offline: boolean) => void> = {
  fire: fightFire,
}

export function stepIncidents(state: State, offline: boolean) {
  for (const event of [...state.incidents]) handlers[event.type](state, event, offline)
  const { grace, checkSeconds, chance, maxChance, extraRoomChance } = RULES.fire
  const age = Math.floor((state.lastTick - state.started) / 1000)
  if (offline || state.incidents.length || age < grace || age % checkSeconds !== 0) return
  if (random(state) >= Math.min(maxChance, chance + state.rooms.length * extraRoomChance)) return
  const rooms = state.rooms.filter((r) => susceptible(state, r))
  if (rooms.length) ignite(state, rooms[Math.floor(random(state) * rooms.length)]!)
}

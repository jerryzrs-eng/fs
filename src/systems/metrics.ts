import { isAway } from './expedition-presence'
import { roomHazard } from './room-hazard'
import { ENTRANCE_LEVELS, ROOM_TYPES, RULES, STAT_NAMES } from '../config/balance'
import type { Resident, Resource, Room, State, TrainingView } from '../core/types'
import { effectiveStat, trainingDuration } from './attributes'
import { roomWidth } from './layout'
import { clamp } from './shared'

export function capacity(state: State): Record<Resource, number> {
  const caps = { ...RULES.economy.baseStorage } as Record<Resource, number>
  for (const room of state.rooms) {
    const spec = ROOM_TYPES[room.kind]
    if (spec.resource)
      caps[spec.resource] += Math.round(
        spec.storage * room.size * (1 + RULES.economy.storagePerLevel * (room.level - 1))
      )
  }
  return caps
}

export function populationCap(state: State) {
  const { entryBeds, beds, extraLevelBeds, populationLimit } = RULES.people
  const housing = state.rooms.filter((r) => r.kind === 'quarters')
  return Math.min(
    populationLimit,
    housing.reduce<number>((n, r) => n + r.size * (beds + extraLevelBeds * (r.level - 1)), entryBeds)
  )
}

export function consumption(state: State): Record<Resource, number> {
  const { foodPerPerson, waterPerPerson, drawPerLevel } = RULES.economy
  const power = state.rooms.reduce(
    (sum, r) => sum + ROOM_TYPES[r.kind].draw * r.size * (1 + drawPerLevel * (r.level - 1)),
    0
  )
  const living = state.residents.filter(p => p.hp > 0 && !isAway(state,p.id)).length
  return {
    power,
    food: living * foodPerPerson,
    water: living * waterPerPerson,
    credits: 0,
  }
}

export function reserves(state: State, demand = consumption(state)): Record<Resource, number> {
  return {
    power: demand.power * RULES.economy.powerReserveSeconds,
    food: demand.food * RULES.economy.supplyReserveSeconds,
    water: demand.water * RULES.economy.supplyReserveSeconds,
    credits: 0,
  }
}

export function workerCap(room: Room) {
  if (room.kind === 'entrance') return ENTRANCE_LEVELS[room.level - 1].capacity
  return room.kind === 'lift' ? 0 : RULES.grid.staffPerUnit * room.size
}

export function staff(state: State, room: Room) {
  return state.residents.filter((p) => p.roomId === room.id && p.hp > 0)
}

export function roomSeconds(state: State, room: Room) {
  const spec = ROOM_TYPES[room.kind]
  if (!spec.stat) return Infinity
  const stat = spec.stat
  const rules = RULES.work
  const performance = staff(state, room).reduce(
    (sum, p) =>
      sum +
      (rules.baseSkill + effectiveStat(state, p, stat) * rules.skillScale) *
        (rules.baseMorale + p.happiness * rules.moraleScale),
    0
  )
  if (!performance) return Infinity
  return (spec.baseSeconds * room.size) / (performance * (1 + rules.levelSpeed * (room.level - 1)))
}

export function output(room: Room) {
  const { levelYield, mergeYield } = RULES.work
  return Math.round(
    ROOM_TYPES[room.kind].baseYield *
      room.size *
      (1 + levelYield * (room.level - 1)) *
      (1 + mergeYield * (room.size - 1))
  )
}

function nearestGenerator(room: Room, generators: Room[]) {
  const center = room.x + roomWidth(room) / 2
  return generators.reduce(
    (distance, g) =>
      Math.min(
        distance,
        Math.abs(center - g.x - roomWidth(g) / 2) + Math.abs(room.y - g.y) * RULES.grid.standardWidth
      ),
    Infinity
  )
}

/** Disconnect remote loads first. Generation and circulation have their own emergency bus. */
export function unpoweredRooms(state: State, use = consumption(state)): Set<string> {
  const reserve = reserves(state, use).power
  if (!reserve || state.resources.power >= reserve) return new Set()
  const generators = state.rooms.filter((r) => r.kind === 'power')
  const loads = state.rooms
    .filter((r) => ROOM_TYPES[r.kind].draw > 0)
    .map((room) => ({ room, distance: nearestGenerator(room, generators) }))
  loads.sort((a, b) => b.distance - a.distance || a.room.id.localeCompare(b.room.id))
  const cut = Math.ceil(loads.length * (1 - state.resources.power / reserve))
  return new Set(loads.slice(0, cut).map((item) => item.room.id))
}
export function isPowered(state: State, room: Room) {
  return !unpoweredRooms(state).has(room.id)
}

export function rushRisk(state: State, room: Room) {
  const { baseRisk, skillWeight, luckWeight, minimum, maximum } = RULES.rush
  const people = staff(state, room)
  const stat = ROOM_TYPES[room.kind].stat
  if (!people.length || !stat) return 1
  const reduction = people.reduce(
    (sum, p) => sum + effectiveStat(state, p, stat) * skillWeight + effectiveStat(state, p, 'L') * luckWeight,
    0
  ) / people.length
  return clamp(baseRisk - reduction + room.heat, minimum, maximum)
}

export function maxHP(p: Resident) {
  return RULES.people.baseHP + (p.level - 1) * (RULES.people.levelHP + p.stats.E)
}
export function xpNeeded(p: Resident) {
  return RULES.work.xpPerLevel * p.level
}
export function receptionCharisma(state: State, entry: Room) {
  return staff(state, entry).reduce((sum, p) => sum + effectiveStat(state, p, 'C'), 0)
}

export function recruitWait(state: State) {
  if (state.recruitedAt === 0) return 0
  const entry = state.rooms.find((r) => r.kind === 'entrance')
  const charisma = entry ? receptionCharisma(state, entry) : 0
  const interval = RULES.people.recruitInterval / (1 + charisma * RULES.people.welcomePerCharisma)
  return Math.max(0, Math.ceil((state.recruitedAt - state.lastTick) / 1000 + interval))
}

export function isProductionRoom(room: Pick<Room, 'kind'>) {
  return room.kind === 'medbay' || Boolean(ROOM_TYPES[room.kind].resource)
}

export function roomStatus(state: State, room: Room) {
  const incident = roomHazard(state, room.id)
  if (incident) return incident === 'fire' ? '火灾中' : '交战中'
  const stat = ROOM_TYPES[room.kind].trainingStat
  if (stat) {
    const people = staff(state, room)
    if (!people.length) return '待分配'
    const trainees = people.filter(p => p.stats[stat] < RULES.people.statLimit)
    if (!trainees.length) return STAT_NAMES[stat] + '已满'
    if (trainees.some(p => p.trainingSeconds >= trainingDuration(p, stat))) return '待领取'
    return isPowered(state, room) ? '训练中' : '停电'
  }
  if (isProductionRoom(room) && room.progress >= 1) return '待收取'
  if (!isPowered(state, room)) return '停电'
  if (!isProductionRoom(room))
    return { entrance: '守望中', lift: '运行中', quarters: '居住中', storageRoom: '保管中' }[
      room.kind as 'entrance' | 'lift' | 'quarters' | 'storageRoom'
    ]
  return staff(state, room).length ? '生产中' : '待分配'
}

export function trainingStatus(state: State, residentId: string): TrainingView | null {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return null
  const room = state.rooms.find(r => r.id === person.roomId)
  const stat = room && ROOM_TYPES[room.kind].trainingStat
  if (!room || !stat) return { stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
  if (person.stats[stat] >= RULES.people.statLimit)
    return { stat, status: 'max', elapsedSeconds: 0, requiredSeconds: 0 }
  const elapsedSeconds = person.trainingSeconds
  const requiredSeconds = trainingDuration(person, stat)
  let status: TrainingView['status'] = 'active'
  const incident = roomHazard(state, room.id)
  if (incident) status = incident
  else if (elapsedSeconds >= requiredSeconds) status = 'ready'
  else if (!isPowered(state, room)) status = 'noPower'
  return { stat, status, elapsedSeconds, requiredSeconds }
}

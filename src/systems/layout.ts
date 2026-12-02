import { raidAt } from './room-hazard'
import { ENTRANCE_LEVELS, ROOM_TYPES, RULES } from '../config/balance'
import type { Kind, Room, State } from '../core/types'

export function roomWidth(room: Pick<Room, 'kind' | 'size'>) {
  return room.kind === 'lift' ? 1 : RULES.grid.standardWidth * room.size
}

export function touchesSide(a: Room, b: Room) {
  return a.y === b.y && (a.x + roomWidth(a) === b.x || b.x + roomWidth(b) === a.x)
}

export function touchesFloor(a: Room, b: Room) {
  return Math.abs(a.y - b.y) === 1 && a.x < b.x + roomWidth(b) && b.x < a.x + roomWidth(a)
}

export function connected(a: Room, b: Room) {
  return (
    touchesSide(a, b) || (a.kind === 'lift' && b.kind === 'lift' && a.x === b.x && Math.abs(a.y - b.y) === 1)
  )
}

export function isConnected(rooms: Room[]) {
  const door = rooms.find((r) => r.kind === 'entrance')
  if (!door) return false
  const visited = new Set<Room>([door])
  const pending = [door]
  while (pending.length) {
    const room = pending.pop()!
    for (const n of rooms) {
      if (visited.has(n) || !connected(room, n)) continue
      pending.push(n)
      visited.add(n)
    }
  }
  return visited.size === rooms.length
}

export function buildCost(state: State, kind: Kind) {
  const existing = state.rooms.filter((r) => r.kind === kind).reduce((n, r) => n + r.size, 0)
  return Math.ceil(ROOM_TYPES[kind].cost * (1 + existing * RULES.economy.buildGrowth))
}

export function upgradeCost(room: Room) {
  if (room.kind === 'entrance') return ENTRANCE_LEVELS[room.level]?.cost ?? 0
  const { upgradeFactor, sharedUpgradeDiscount } = RULES.economy
  return Math.ceil(
    ROOM_TYPES[room.kind].cost *
      room.level *
      upgradeFactor *
      room.size *
      (1 - (room.size - 1) * sharedUpgradeDiscount)
  )
}

export function buildingUnlock(state: State, kind: Kind) {
  if (kind === 'entrance') return null
  const required = ROOM_TYPES[kind].unlockPopulation
  return { required, peak: state.peakPopulation, unlocked: state.peakPopulation >= required }
}

export function buildReason(state: State, kind: Kind, x: number, y: number): string | null {
  if (!Object.hasOwn(ROOM_TYPES, kind) || kind === 'entrance') return '前哨已有唯一入口'
  const unlock = buildingUnlock(state, kind)
  if (unlock && !unlock.unlocked) return '需要人口达到 ' + unlock.required + ' 人'
  const site: Room = { id: '', kind, x, y, level: 1, size: 1, progress: 0, heat: 0 }
  const { minX, endX, floors } = RULES.grid
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    y < 0 ||
    y >= floors ||
    x < minX ||
    x + roomWidth(site) > endX
  )
    return '超出开挖范围'
  if (state.rooms.some((r) => y === r.y && x < r.x + roomWidth(r) && r.x < x + roomWidth(site)))
    return '这块地已被占用'
  if (!state.rooms.some((r) => connected(r, site))) return '须紧邻同层房间，跨层请先延伸电梯'
  if (
    state.rooms.some(r => raidAt(state, r.id) && touchesSide(site, r)) ||
    state.incidents.some((i) => {
      const r = state.rooms.find((other) => other.id === i.roomId)
      return r && touchesSide(site, r)
    })
  )
    return '相邻房间有事故，请稍后施工'
  if (state.resources.credits < buildCost(state, kind)) return '建设券不足'
  return null
}

export function canBuild(state: State, kind: Kind, x: number, y: number) {
  return buildReason(state, kind, x, y) === null
}

/** Keep the leftmost ID; transfer job assignments and conserve accumulated batch work. */
export function merge(state: State, room: Room, batch: (r: Room) => number): Room {
  if (room.kind === 'lift' || room.kind === 'entrance') return room
  let current = room
  while (true) {
    const candidates = state.rooms.filter(
      (r) =>
        r !== current &&
        r.kind === current.kind &&
        r.level === current.level &&
        r.size + current.size <= RULES.grid.maxSize &&
        touchesSide(r, current) &&
        !raidAt(state, r.id) && !state.incidents.some((i) => i.roomId === r.id)
    )
    const adjacent = candidates.sort((a, b) => a.x - b.x)[0]
    if (!adjacent) return current
    const [left, right] = adjacent.x < current.x ? [adjacent, current] : [current, adjacent]
    const work = batch(left) * left.progress + batch(right) * right.progress
    left.size += right.size
    left.progress = Math.min(1, work / Math.max(1, batch(left)))
    left.heat = Math.max(left.heat, right.heat)
    for (const p of state.residents) if (p.roomId === right.id) p.roomId = left.id
    const raid = state.raid
    if (raid) {
      raid.visited = [...new Set(raid.visited.map(id => id === right.id ? left.id : id))]
      if (raid.roomId === right.id) raid.roomId = left.id
      if (raid.targetId === right.id) raid.targetId = left.id
      if (raid.targetId === raid.roomId) raid.targetId = null
    }
    state.rooms = state.rooms.filter((r) => r !== right)
    current = left
  }
}

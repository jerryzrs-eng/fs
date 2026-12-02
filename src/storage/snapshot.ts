// Historical wire formats share the same grid, economy bounds, and field order.
// Keep this module independent of the mutable simulation and balance tables.
import type { FireIncident, Incident, Kind, Resource, Room, Stat } from '../core/types'
import { SaveVersionError, id, integer, invalid, list, number, object, record, string } from './fields'

const MAX_ROOMS = 49 * 12
const RESOURCES: Resource[] = ['power', 'food', 'water', 'credits']
const STATS: Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']
const V1_LEVELS = { entrance: 1, lift: 1, quarters: 3, power: 3, water: 3, diner: 3 }
const V2_LEVELS = { ...V1_LEVELS, strengthRoom: 1 }
type LevelTable = Readonly<Record<string, number>>
type PersonV1 = ReturnType<typeof personV1>
export type PersonV2 = ReturnType<typeof personV2>

function room(value: unknown, levels: LevelTable): Room {
  const r = object(value, '房间')
  const kind = r.kind
  if (typeof kind !== 'string' || !Object.hasOwn(levels, kind)) invalid('房间类型')
  return {
    id: id(r.id),
    kind: kind as Kind,
    x: integer(r.x, '横坐标', -24, 24),
    y: integer(r.y, '楼层', 0, 11),
    size: integer(r.size, '房间规模', 1, kind === 'lift' || kind === 'entrance' ? 1 : 3),
    level: integer(r.level, '房间等级', 1, levels[kind]),
    progress: number(r.progress, '生产进度', 0, 1),
    heat: number(r.heat, '加速风险', 0, 0.65),
  }
}

export function readFire(value: unknown): FireIncident {
  const e = object(value, '事件')
  if (e.type !== 'fire' || typeof e.spread !== 'boolean') invalid('火灾状态')
  return {
    type: 'fire',
    roomId: id(e.roomId),
    strength: number(e.strength, '火势', Number.MIN_VALUE),
    age: number(e.age, '火灾时间'),
    spread: e.spread,
  }
}

function personV1(value: unknown, minimumHP = 1) {
  const p = object(value, '居民')
  const result = {
    id: id(p.id),
    name: string(p.name, '姓名'),
    roomId: p.roomId === null ? null : id(p.roomId),
    look: integer(p.look, '外观', 0, 31),
    hp: number(p.hp, '生命值', minimumHP),
    happiness: number(p.happiness, '幸福度', 1, 100),
    level: integer(p.level, '居民等级', 1, 50),
    xp: number(p.xp, '经验值'),
    stats: record(p.stats, STATS, (v, key) => integer(v, key, 1, 10)),
  }
  if (result.xp >= 32 * result.level) invalid('经验值上限')
  if (result.hp > 100 + (result.level - 1) * (3 + result.stats.E) + 1e-6) invalid('生命值上限')
  return result
}

export function personV2(value: unknown, minimumHP = 1) {
  const p = object(value, '居民')
  const { stats, ...base } = personV1(p, minimumHP)
  return { ...base, trainingSeconds: integer(p.trainingSeconds, '训练进度'), stats }
}

interface LegacyGear {
  kind: 'workGloves'
  holderId: string | null
}

export function gear(value: unknown): LegacyGear {
  const g = object(value, '装备')
  if (g.kind !== 'workGloves') invalid('装备类型')
  return { kind: g.kind, holderId: g.holderId === null ? null : id(g.holderId) }
}

export function baseFields<R extends PersonV1>(
  s: Record<string, unknown>, levels: LevelTable, person: (value: unknown) => R,
  readIncident: (value: unknown) => Incident = readFire,
  workerCapacity: (room: Room) => number = room => 2 * room.size,
) {
  const result = {
    name: string(s.name, '基地名'),
    started: integer(s.started, '建立时间'),
    lastTick: integer(s.lastTick, '结算时间'),
    seed: integer(s.seed, '种子', 0, 0xffffffff),
    nextId: integer(s.nextId, '下一个编号', 1),
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, v => room(v, levels)),
    residents: list(s.residents, '居民列表', 96, person),
    resources: record(s.resources, RESOURCES, (v, key) => number(v, key)),
    incidents: list(s.incidents, '事件列表', MAX_ROOMS, readIncident),
    log: list(s.log, '日志', 60, item => {
      const entry = object(item, '日志')
      return { time: integer(entry.time, '日志时间'), text: string(entry.text, '日志正文', 1024) }
    }),
    tutorial: integer(s.tutorial, '引导进度', 0, 99),
    recruitedAt: integer(s.recruitedAt, '招募时间'),
  }
  if (result.lastTick < result.started || result.recruitedAt > Math.max(1, result.lastTick))
    invalid('结算时间顺序')
  validateReferences(result, workerCapacity)
  return result
}

type Base = ReturnType<typeof baseFields<PersonV1>>

function validateReferences(state: Base, workerCapacity: (room: Room) => number) {
  const rooms = new Map(state.rooms.map(r => [r.id, r]))
  const ids = [...state.rooms.map(r => r.id), ...state.residents.map(p => p.id)]
  if (new Set(ids).size !== ids.length) invalid('编号重复')
  if (ids.some(key => /^[rp]\d+$/.test(key) && Number(key.slice(1)) >= state.nextId)) invalid('下一个编号')
  const entrances = state.rooms.filter(r => r.kind === 'entrance')
  if (entrances.length !== 1 || entrances[0].y !== 0) invalid('入口')

  // The cell index serves both historical overlap checks and reachability.
  const cells = new Map<string, Room>()
  const caps = { power: 55, food: 45, water: 45, credits: 999999 }
  let beds = 2
  const width = (r: Room) => r.kind === 'lift' ? 1 : 2 * r.size
  for (const r of state.rooms) {
    if (r.x + width(r) > 25) invalid('建筑边界')
    for (let x = r.x; x < r.x + width(r); x++) {
      const cell = x + ',' + r.y
      if (cells.has(cell)) invalid('建筑重叠')
      cells.set(cell, r)
    }
    if (r.kind === 'quarters') beds += r.size * (6 + 3 * (r.level - 1))
    if (r.kind === 'power' || r.kind === 'diner' || r.kind === 'water') {
      const resource = r.kind === 'diner' ? 'food' : r.kind
      const storage = resource === 'power' ? 65 : 55
      caps[resource] += Math.round(storage * r.size * (1 + 0.5 * (r.level - 1)))
    }
  }
  const visited = new Set(entrances)
  const pending = [...entrances]
  while (pending.length) {
    const r = pending.pop()!
    const neighbors = [cells.get((r.x - 1) + ',' + r.y), cells.get((r.x + width(r)) + ',' + r.y)]
    if (r.kind === 'lift') {
      for (const y of [r.y - 1, r.y + 1]) {
        const neighbor = cells.get(r.x + ',' + y)
        if (neighbor?.kind === 'lift') neighbors.push(neighbor)
      }
    }
    for (const neighbor of neighbors) {
      if (!neighbor || visited.has(neighbor)) continue
      visited.add(neighbor)
      pending.push(neighbor)
    }
  }
  if (visited.size !== rooms.size) invalid('建筑连通性')
  if (!state.residents.length || state.residents.length > beds) invalid('居住容量')
  const occupancy = new Map<string, number>()
  for (const p of state.residents) {
    if (p.roomId === null) continue
    const r = rooms.get(p.roomId)
    if (!r) invalid('工作房间')
    const count = (occupancy.get(r.id) ?? 0) + 1
    if (r.kind === 'lift' || count > workerCapacity(r)) invalid('工作人数')
    occupancy.set(r.id, count)
  }
  const burning = new Set<string>()
  for (const e of state.incidents) {
    const r = rooms.get(e.roomId)
    if (!r || r.kind === 'entrance' || r.kind === 'lift' || burning.has(r.id)) invalid('着火房间')
    if (e.type === 'fire' && e.strength > 38 * (1 + 0.3 * (r.level - 1) + 0.4 * (r.size - 1)) + 1e-6) invalid('火势上限')
    burning.add(r.id)
  }
  for (const key of RESOURCES) if (state.resources[key] > caps[key] + 1e-6) invalid('库存上限')
}

export function validateLegacyHolder(state: { gear: LegacyGear; residents: PersonV2[] }) {
  if (state.gear.holderId !== null && !state.residents.some(p => p.id === state.gear.holderId))
    invalid('装备持有人')
}

export function validateGrowth(
  state: ReturnType<typeof baseFields<PersonV2>>,
  targetOf: (kind: Kind) => Stat | undefined,
) {
  const targets = new Map<string, Stat>()
  for (const r of state.rooms) {
    const target = targetOf(r.kind)
    if (!target) continue
    if (r.heat !== 0 || r.progress !== 0) invalid('训练房状态')
    targets.set(r.id, target)
  }
  for (const p of state.residents) {
    if (p.trainingSeconds === 0) continue
    const target = p.roomId !== null ? targets.get(p.roomId) : undefined
    if (!target) invalid('训练岗位')
    if (p.stats[target] >= 10) invalid('训练满级进度')
    if (p.trainingSeconds > 60 * (p.stats[target] + 1)) invalid('训练进度上限')
  }
}

export function readV1(value: unknown) {
  const s = object(value, '基地')
  if (s.version !== 1) throw new SaveVersionError('此存档需要其他版本的游戏')
  return { version: 1 as const, ...baseFields(s, V1_LEVELS, value => personV1(value)) }
}

export function normalizeV0(s: Record<string, unknown>) {
  return readV1({
    ...s, version: 1, incidents: [], recruitedAt: 0,
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, v => ({ ...object(v, '房间'), heat: 0 })),
  })
}

export function readV2(value: unknown) {
  const s = object(value, '基地')
  if (s.version !== 2) throw new SaveVersionError('此存档需要其他版本的游戏')
  const result = { version: 2 as const, gear: gear(s.gear), ...baseFields(s, V2_LEVELS, value => personV2(value)) }
  validateLegacyHolder(result)
  validateGrowth(result, kind => kind === 'strengthRoom' ? 'S' : undefined)
  return result
}

export function migrateV1(s: ReturnType<typeof readV1>): ReturnType<typeof readV2> {
  return {
    ...s, version: 2, gear: { kind: 'workGloves', holderId: null },
    residents: s.residents.map(p => ({ ...p, trainingSeconds: 0 })),
  }
}

// Only this boundary accepts values originating outside the simulation.
import type { Gear, Incident, Kind, Resident, Resource, Room, State, Stat } from '../core/types'
import { GEAR_TYPES, ROOM_TYPES, RULES } from '../config/balance'
import { isConnected, roomWidth } from '../systems/layout'
import { capacity, maxHP, populationCap, workerCap, xpNeeded } from '../systems/metrics'
import { trainingDuration } from '../systems/attributes'

export const MAX_SAVE_BYTES = 4 * 1024 * 1024
const FORMAT = 'ridgepost.shelter'
const MAX_ROOMS = (RULES.grid.endX - RULES.grid.minX) * RULES.grid.floors
const RESOURCES: Resource[] = ['power', 'food', 'water', 'credits']
const STATS: Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']

// ─────────────────────────────────────────────────────────────────────────────
// Frozen schema 1 (v0/v1) domain. The growth room and gear/training fields did
// not exist in schema 1. This whitelist pins the v1 room set so that a schema-1
// envelope is decoded with exactly the rules in force before v0.2, regardless of
// later room additions.
// ─────────────────────────────────────────────────────────────────────────────
const V1_KINDS: Record<string, true> = {
  entrance: true,
  lift: true,
  power: true,
  diner: true,
  water: true,
  quarters: true,
}

/** Canonical pre-growth resident shape. Must not change. */
interface V1Resident {
  id: string
  name: string
  roomId: string | null
  look: number
  hp: number
  happiness: number
  level: number
  xp: number
  stats: Record<Stat, number>
}

/** Canonical schema-1 state shape. Must not change. */
interface V1State {
  version: 1
  name: string
  started: number
  lastTick: number
  seed: number
  nextId: number
  rooms: Room[]
  residents: V1Resident[]
  resources: Record<Resource, number>
  incidents: Incident[]
  log: { time: number; text: string }[]
  tutorial: number
  recruitedAt: number
}

export class SaveCorruptionError extends Error {
  override name = 'SaveCorruptionError'
}

export class SaveVersionError extends Error {
  override name = 'SaveVersionError'
}

function invalid(field: string): never {
  throw new SaveCorruptionError(`存档校验失败（${field}）`)
}

function object(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(field)
  return value as Record<string, unknown>
}

function number(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid(field)
  return value
}

function integer(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const result = number(value, field, min, max)
  if (!Number.isSafeInteger(result)) invalid(field)
  return result
}

function string(value: unknown, field: string, max = 120): string {
  if (typeof value !== 'string' || !value.length || value.length > max) invalid(field)
  return value
}

function id(value: unknown): string {
  const result = string(value, '编号', 48)
  if (!/^[a-zA-Z0-9_-]+$/.test(result)) invalid('编号')
  return result
}

function list<T>(value: unknown, field: string, max: number, parse: (entry: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > max) invalid(field)
  return value.map(parse)
}

function record<K extends string>(
  value: unknown,
  keys: K[],
  read: (value: unknown, key: K) => number
): Record<K, number> {
  const source = object(value, '数值表')
  return Object.fromEntries(keys.map((key) => [key, read(source[key], key)])) as Record<K, number>
}

/**
 * Room fields are shared between schema 1 and schema 2 — the growth room only
 * extends the allowed kind set, which the caller pins via `kindSet`.
 */
function room(value: unknown, kindSet: Record<string, unknown>): Room {
  const r = object(value, '房间')
  const kind = r.kind as Kind
  if (typeof kind !== 'string' || !Object.hasOwn(kindSet, kind)) invalid('房间类型')
  const infrastructure = kind === 'entrance' || kind === 'lift'
  return {
    id: id(r.id),
    kind,
    x: integer(r.x, '横坐标', RULES.grid.minX, RULES.grid.endX - 1),
    y: integer(r.y, '楼层', 0, RULES.grid.floors - 1),
    size: integer(r.size, '房间规模', 1, infrastructure ? 1 : RULES.grid.maxSize),
    level: integer(r.level, '房间等级', 1, ROOM_TYPES[kind].maxLevel),
    progress: number(r.progress, '生产进度', 0, 1),
    heat: number(r.heat, '加速风险', 0, RULES.rush.maxHeat),
  }
}

function incident(value: unknown): Incident {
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

// ─────────────────────────────────────────────────────────────────────────────
// Frozen schema-1 readers. These reproduce the exact field projection and
// validation rules from v0.1.0, so an old envelope keeps verifying against its
// original CRC before any growth migration is applied.
// ─────────────────────────────────────────────────────────────────────────────

function residentV1(value: unknown): V1Resident {
  const p = object(value, '居民')
  const result: V1Resident = {
    id: id(p.id),
    name: string(p.name, '姓名'),
    roomId: p.roomId === null ? null : id(p.roomId),
    look: integer(p.look, '外观', 0, RULES.people.appearanceCount - 1),
    hp: number(p.hp, '生命值', 1),
    happiness: number(p.happiness, '幸福度', 1, 100),
    level: integer(p.level, '居民等级', 1, RULES.work.maxLevel),
    xp: number(p.xp, '经验值'),
    stats: record(p.stats, STATS, (v, key) => integer(v, key, 1, RULES.people.statLimit)),
  }
  if (result.xp >= xpNeeded(result as unknown as Resident)) invalid('经验值上限')
  if (result.hp > maxHP(result as unknown as Resident) + 1e-6) invalid('生命值上限')
  return result
}

/** Frozen schema-1 reference validation. Operates on the growth-free State shape. */
function validateReferences(state: State): void {
  const rooms = new Map(state.rooms.map((r) => [r.id, r]))
  const ids = [...rooms.keys(), ...state.residents.map((p) => p.id)]
  if (rooms.size !== state.rooms.length || new Set(ids).size !== ids.length) invalid('编号重复')
  if (ids.some((key) => /^[rp]\d+$/.test(key) && Number(key.slice(1)) >= state.nextId)) invalid('下一个编号')

  const entrances = state.rooms.filter((r) => r.kind === 'entrance')
  if (entrances.length !== 1 || entrances[0].y !== 0) invalid('入口')
  const cells = new Set<string>()
  for (const r of state.rooms) {
    if (r.x + roomWidth(r) > RULES.grid.endX) invalid('建筑边界')
    for (let x = r.x; x < r.x + roomWidth(r); x++) {
      const cell = `${x},${r.y}`
      if (cells.has(cell)) invalid('建筑重叠')
      cells.add(cell)
    }
  }
  if (!isConnected(state.rooms)) invalid('建筑连通性')
  if (!state.residents.length || state.residents.length > populationCap(state)) invalid('居住容量')
  const occupancy = new Map<string, number>()
  for (const p of state.residents) {
    if (p.roomId === null) continue
    const assigned = rooms.get(p.roomId)
    if (!assigned) invalid('工作房间')
    const count = (occupancy.get(assigned.id) ?? 0) + 1
    if (count > workerCap(assigned)) invalid('工作人数')
    occupancy.set(assigned.id, count)
  }
  const burning = new Set<string>()
  for (const e of state.incidents) {
    const target = rooms.get(e.roomId)
    if (!target || target.kind === 'entrance' || target.kind === 'lift' || burning.has(e.roomId)) {
      invalid('着火房间')
    }
    const { baseStrength, levelStrength, sizeStrength } = RULES.fire
    const initial = baseStrength * (1 + levelStrength * (target.level - 1) + sizeStrength * (target.size - 1))
    if (e.strength > initial + 1e-6) invalid('火势上限')
    burning.add(e.roomId)
  }
  const caps = capacity(state)
  for (const key of RESOURCES) {
    if (state.resources[key] > caps[key] + 1e-6) invalid('库存上限')
  }
}

function readStateV1(value: unknown): V1State {
  const s = object(value, '基地')
  if (s.version !== 1) throw new SaveVersionError('此存档需要其他版本的游戏')
  const result: V1State = {
    version: 1,
    name: string(s.name, '基地名'),
    started: integer(s.started, '建立时间'),
    lastTick: integer(s.lastTick, '结算时间'),
    seed: integer(s.seed, '种子', 0, 0xffffffff),
    nextId: integer(s.nextId, '下一个编号', 1),
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, (value) => room(value, V1_KINDS)),
    residents: list(s.residents, '居民列表', RULES.people.populationLimit, residentV1),
    resources: record(s.resources, RESOURCES, (v, key) => number(v, key)),
    incidents: list(s.incidents, '事件列表', MAX_ROOMS, incident),
    log: list(s.log, '日志', RULES.logLimit, (item) => {
      const entry = object(item, '日志')
      return { time: integer(entry.time, '日志时间'), text: string(entry.text, '日志正文', 1024) }
    }),
    tutorial: integer(s.tutorial, '引导进度', 0, 99),
    recruitedAt: integer(s.recruitedAt, '招募时间'),
  }
  if (result.lastTick < result.started || result.recruitedAt > Math.max(1, result.lastTick))
    invalid('结算时间顺序')
  // V1 residents/states satisfy the same structural predicates the frozen
  // validator reads (rooms, resident ids/roomIds, incidents, resources, nextId).
  validateReferences(result as unknown as State)
  return result
}

function migrateV0toV1(s: Record<string, unknown>): V1State {
  return readStateV1({
    ...s,
    version: 1,
    incidents: [],
    recruitedAt: 0,
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, (value) => ({ ...object(value, '房间'), heat: 0 })),
  })
}

/** Schema 1 → 2: add one in-library glove and zero every trainee's progress. */
function migrateV1toV2(v1: V1State): State {
  return {
    version: 2,
    gear: { kind: 'workGloves', holderId: null },
    name: v1.name,
    started: v1.started,
    lastTick: v1.lastTick,
    seed: v1.seed,
    nextId: v1.nextId,
    rooms: v1.rooms,
    residents: v1.residents.map((p) => ({ ...p, trainingSeconds: 0 })),
    resources: v1.resources,
    incidents: v1.incidents,
    log: v1.log,
    tutorial: v1.tutorial,
    recruitedAt: v1.recruitedAt,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Schema 2 readers. Growth fields are validated with the rules from the model
// (GROWTH_V02.md §迁移和写入): a single glove, a valid holder, integer
// in-range training seconds that only accumulate while posted to a strength
// room below the stat cap, and training rooms without production work.
// ─────────────────────────────────────────────────────────────────────────────

function gear(value: unknown): Gear {
  const g = object(value, '装备')
  const kind = g.kind as Gear['kind']
  if (typeof kind !== 'string' || !Object.hasOwn(GEAR_TYPES, kind)) invalid('装备类型')
  return { kind, holderId: g.holderId === null ? null : id(g.holderId) }
}

function residentV2(value: unknown): Resident {
  const p = object(value, '居民')
  const result: Resident = {
    id: id(p.id),
    name: string(p.name, '姓名'),
    roomId: p.roomId === null ? null : id(p.roomId),
    look: integer(p.look, '外观', 0, RULES.people.appearanceCount - 1),
    hp: number(p.hp, '生命值', 1),
    happiness: number(p.happiness, '幸福度', 1, 100),
    level: integer(p.level, '居民等级', 1, RULES.work.maxLevel),
    xp: number(p.xp, '经验值'),
    trainingSeconds: integer(p.trainingSeconds, '训练进度'),
    stats: record(p.stats, STATS, (v, key) => integer(v, key, 1, RULES.people.statLimit)),
  }
  if (result.xp >= xpNeeded(result)) invalid('经验值上限')
  if (result.hp > maxHP(result) + 1e-6) invalid('生命值上限')
  return result
}

function validateReferencesV2(state: State): void {
  validateReferences(state)
  if (state.gear.holderId !== null && !state.residents.some((p) => p.id === state.gear.holderId))
    invalid('装备持有人')
  const trainingStat = RULES.growth.trainingStat
  for (const p of state.residents) {
    const inGym = state.rooms.find((r) => r.id === p.roomId)?.kind === 'strengthRoom'
    if (p.trainingSeconds > 0) {
      if (!inGym) invalid('训练岗位')
      if (p.stats[trainingStat] >= RULES.people.statLimit) invalid('训练满级进度')
    }
    if (p.trainingSeconds > trainingDuration(p) + 1e-6) invalid('训练进度上限')
  }
  for (const r of state.rooms) {
    if (r.kind === 'strengthRoom' && (r.progress !== 0 || r.heat !== 0)) invalid('训练房状态')
  }
}

function readStateV2(value: unknown): State {
  const s = object(value, '基地')
  if (s.version !== 2) throw new SaveVersionError('此存档需要其他版本的游戏')
  const result: State = {
    version: 2,
    gear: gear(s.gear),
    name: string(s.name, '基地名'),
    started: integer(s.started, '建立时间'),
    lastTick: integer(s.lastTick, '结算时间'),
    seed: integer(s.seed, '种子', 0, 0xffffffff),
    nextId: integer(s.nextId, '下一个编号', 1),
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, (value) => room(value, ROOM_TYPES)),
    residents: list(s.residents, '居民列表', RULES.people.populationLimit, residentV2),
    resources: record(s.resources, RESOURCES, (v, key) => number(v, key)),
    incidents: list(s.incidents, '事件列表', MAX_ROOMS, incident),
    log: list(s.log, '日志', RULES.logLimit, (item) => {
      const entry = object(item, '日志')
      return { time: integer(entry.time, '日志时间'), text: string(entry.text, '日志正文', 1024) }
    }),
    tutorial: integer(s.tutorial, '引导进度', 0, 99),
    recruitedAt: integer(s.recruitedAt, '招募时间'),
  }
  if (result.lastTick < result.started || result.recruitedAt > Math.max(1, result.lastTick))
    invalid('结算时间顺序')
  validateReferencesV2(result)
  return result
}

// ─────────────────────────────────────────────────────────────────────────────
// CRC-32 over the UTF-8 bytes of the canonical payload. Detects accidental
// corruption. The payload is always the reconstructed canonical object, so an
// old schema-1 envelope is checked against its original v1 serialization before
// migration, never against a v2-shaped object.
// ─────────────────────────────────────────────────────────────────────────────
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})

function checksum(value: unknown): string {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(JSON.stringify(value))) {
    crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

export function encodeSave(state: State): string {
  const payload = readStateV2(state)
  return JSON.stringify({ format: FORMAT, schema: 2, checksum: checksum(payload), state: payload })
}

export function decodeSave(json: string): State {
  if (
    typeof json !== 'string' ||
    !json.length ||
    json.length > MAX_SAVE_BYTES ||
    new TextEncoder().encode(json).byteLength > MAX_SAVE_BYTES
  )
    invalid('文件大小')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    invalid('JSON 格式')
  }
  const wrapper = object(parsed, '文件头')
  if (wrapper.version === 0 && !('format' in wrapper)) return migrateV1toV2(migrateV0toV1(wrapper))
  if (wrapper.format !== FORMAT) invalid('文件标识')
  if (wrapper.schema === 1) {
    const v1 = readStateV1(wrapper.state)
    if (checksum(v1) !== wrapper.checksum) invalid('校验和')
    return migrateV1toV2(v1)
  }
  if (wrapper.schema === 2) {
    const payload = readStateV2(wrapper.state)
    if (checksum(payload) !== wrapper.checksum) invalid('校验和')
    return payload
  }
  throw new SaveVersionError('存档格式版本不兼容，请使用对应版本打开')
}

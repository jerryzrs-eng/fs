// Only this boundary accepts values originating outside the simulation.
import type { Incident, Kind, Resident, Resource, Room, State, Stat } from '../core/types'
import { ROOM_TYPES, RULES } from '../config/balance'
import { isConnected, roomWidth } from '../systems/layout'
import { capacity, maxHP, populationCap, workerCap, xpNeeded } from '../systems/metrics'

export const MAX_SAVE_BYTES = 4 * 1024 * 1024
const FORMAT = 'ridgepost.shelter'
const MAX_ROOMS = (RULES.grid.endX - RULES.grid.minX) * RULES.grid.floors
const RESOURCES: Resource[] = ['power', 'food', 'water', 'credits']
const STATS: Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']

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

function room(value: unknown): Room {
  const r = object(value, '房间')
  const kind = r.kind as Kind
  if (typeof kind !== 'string' || !Object.hasOwn(ROOM_TYPES, kind)) invalid('房间类型')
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

function resident(value: unknown): Resident {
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
    stats: record(p.stats, STATS, (v, key) => integer(v, key, 1, RULES.people.statLimit)),
  }
  if (result.xp >= xpNeeded(result)) invalid('经验值上限')
  if (result.hp > maxHP(result) + 1e-6) invalid('生命值上限')
  return result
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

function readState(value: unknown): State {
  const s = object(value, '基地')
  if (s.version !== 1) throw new SaveVersionError('此存档需要其他版本的游戏')
  const result: State = {
    version: 1,
    name: string(s.name, '基地名'),
    started: integer(s.started, '建立时间'),
    lastTick: integer(s.lastTick, '结算时间'),
    seed: integer(s.seed, '种子', 0, 0xffffffff),
    nextId: integer(s.nextId, '下一个编号', 1),
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, room),
    residents: list(s.residents, '居民列表', RULES.people.populationLimit, resident),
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
  validateReferences(result)
  return result
}

// CRC-32 over the UTF-8 bytes of the canonical payload. Detects accidental corruption.
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})

function checksum(state: State): string {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(JSON.stringify(state))) {
    crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

export function encodeSave(state: State): string {
  const payload = readState(state)
  return JSON.stringify({ format: FORMAT, schema: 1, checksum: checksum(payload), state: payload })
}

function migrateV0(s: Record<string, unknown>): State {
  return readState({
    ...s,
    version: 1,
    incidents: [],
    recruitedAt: 0,
    rooms: list(s.rooms, '房间列表', MAX_ROOMS, (value) => ({ ...object(value, '房间'), heat: 0 })),
  })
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
  if (wrapper.version === 0 && !('format' in wrapper)) return migrateV0(wrapper)
  if (wrapper.format !== FORMAT) invalid('文件标识')
  if (wrapper.schema !== 1) throw new SaveVersionError('存档格式版本不兼容，请使用对应版本打开')
  const payload = readState(wrapper.state)
  if (checksum(payload) !== wrapper.checksum) invalid('校验和')
  return payload
}

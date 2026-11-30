// Only this boundary accepts exchange files. Always verify the canonical
// payload of the original schema before migrating any of its fields.
import { ITEM_TYPES, ROOM_TYPES } from '../config/balance'
import type { Item, ItemKind, State } from '../core/types'
import { allocateId } from '../systems/shared'
import { itemStorage } from '../systems/equipment'
import { SaveVersionError, id, invalid, list, object } from './fields'
import { migrateV1, normalizeV0, readV1, readV2 } from './snapshot'
import { migrateV2, populationFields, readV3, validateFamily } from './population-snapshot'

export { SaveCorruptionError, SaveVersionError } from './fields'
export const MAX_SAVE_BYTES = 4 * 1024 * 1024
const FORMAT = 'ridgepost.shelter'
const V4_LEVELS = Object.fromEntries(Object.entries(ROOM_TYPES).map(([kind, spec]) => [kind, spec.maxLevel]))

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

function readItem(value: unknown): Item {
  const entry = object(value, '装备实例')
  if (typeof entry.kind !== 'string' || !Object.hasOwn(ITEM_TYPES, entry.kind)) invalid('装备类型')
  return { id: id(entry.id), kind: entry.kind as ItemKind, holderId: entry.holderId === null ? null : id(entry.holderId) }
}

function readV4(value: unknown): State {
  const source = object(value, '基地')
  if (source.version !== 4) throw new SaveVersionError('此存档需要其他版本的游戏')
  const state: State = {
    version: 4, items: [], ...populationFields(source, V4_LEVELS, kind => ROOM_TYPES[kind].trainingStat),
  }
  validateFamily(state)
  for (const room of state.rooms) {
    if (room.kind === 'storageRoom' &&
        (state.peakPopulation < ROOM_TYPES.storageRoom.unlockPopulation || room.progress !== 0 || room.heat !== 0))
      invalid('仓库设施状态')
  }
  const capacity = itemStorage(state).capacity
  state.items = list(source.items, '装备列表', capacity + 2 * state.residents.length, readItem)
  const ids = new Set([...state.rooms.map(r => r.id), ...state.residents.map(p => p.id)])
  const adults = new Set(state.residents.filter(p => p.adultAt === null).map(p => p.id))
  const occupied = new Set<string>()
  for (const item of state.items) {
    if (ids.has(item.id)) invalid('编号重复')
    if (/^[irp]\d+$/.test(item.id) && Number(item.id.slice(1)) >= state.nextId) invalid('下一个编号')
    ids.add(item.id)
    if (item.holderId === null) continue
    if (!adults.has(item.holderId)) invalid('装备持有人')
    const slot = item.holderId + ':' + ITEM_TYPES[item.kind].slot
    if (occupied.has(slot)) invalid('重复装备槽')
    occupied.add(slot)
  }
  if (itemStorage(state).used > capacity) invalid('装备仓库容量')
  return state
}

function migrateV3(s: ReturnType<typeof readV3>): State {
  const { gear, ...fields } = s
  const state: State = { ...fields, version: 4, items: [] }
  const itemId = allocateId(state, 'i')
  state.items.push({ id: itemId, ...gear })
  return state
}

export function encodeSave(state: State): string {
  const payload = readV4(state)
  return JSON.stringify({ format: FORMAT, schema: 4, checksum: checksum(payload), state: payload })
}

export function decodeSave(json: string): State {
  if (typeof json !== 'string' || !json.length || json.length > MAX_SAVE_BYTES ||
      new TextEncoder().encode(json).byteLength > MAX_SAVE_BYTES) invalid('文件大小')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    invalid('JSON 格式')
  }
  const wrapper = object(parsed, '文件头')
  if (wrapper.version === 0 && !('format' in wrapper)) return migrateV3(migrateV2(migrateV1(normalizeV0(wrapper))))
  if (wrapper.format !== FORMAT) invalid('文件标识')
  const verify = <T>(payload: T): T => {
    if (checksum(payload) !== wrapper.checksum) invalid('校验和')
    return payload
  }
  switch (wrapper.schema) {
    case 1: return migrateV3(migrateV2(migrateV1(verify(readV1(wrapper.state)))))
    case 2: return migrateV3(migrateV2(verify(readV2(wrapper.state))))
    case 3: return migrateV3(verify(readV3(wrapper.state)))
    case 4: return verify(readV4(wrapper.state))
    default: throw new SaveVersionError('存档格式版本不兼容，请使用对应版本打开')
  }
}

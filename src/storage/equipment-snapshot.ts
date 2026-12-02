// The v4 room catalog, item slots, capacity and field order are part of its CRC contract.
import type { EquipmentSlot, Item, ItemKind } from '../core/types'
import { allocateId } from '../systems/shared'
import { id, invalid, list, object, SaveVersionError } from './fields'
import { populationFields, readV3, validateFamily, V3_LEVELS, V3_TRAINING } from './population-snapshot'

export const V4_LEVELS = { ...V3_LEVELS, storageRoom: 3 }
export const V4_SLOTS: Record<ItemKind, EquipmentSlot> = {
  workGloves: 'outfit', surveyCoat: 'outfit', valleyMantle: 'outfit',
  signalPistol: 'weapon', arcCarbine: 'weapon', beaconCaster: 'weapon',
}

export function readEquipment(source: Record<string, unknown>, state: ReturnType<typeof populationFields>) {
  let capacity = 1
  for (const room of state.rooms) {
    if (room.kind !== 'storageRoom') continue
    if (state.peakPopulation < 8 || room.progress !== 0 || room.heat !== 0) invalid('仓库设施状态')
    capacity += 4 * room.level * room.size
  }
  const items = list(source.items, '装备列表', capacity + 2 * state.residents.length, (value): Item => {
    const entry = object(value, '装备实例')
    if (typeof entry.kind !== 'string' || !Object.hasOwn(V4_SLOTS, entry.kind)) invalid('装备类型')
    return { id: id(entry.id), kind: entry.kind as ItemKind, holderId: entry.holderId === null ? null : id(entry.holderId) }
  })
  const ids = new Set([...state.rooms.map(r => r.id), ...state.residents.map(p => p.id)])
  const adults = new Set(state.residents.filter(p => p.adultAt === null).map(p => p.id))
  const occupied = new Set<string>()
  let used = 0
  for (const item of items) {
    if (ids.has(item.id)) invalid('编号重复')
    if (/^[irp]\d+$/.test(item.id) && Number(item.id.slice(1)) >= state.nextId) invalid('下一个编号')
    ids.add(item.id)
    if (item.holderId === null) {
      used++
      continue
    }
    if (!adults.has(item.holderId)) invalid('装备持有人')
    const slot = item.holderId + ':' + V4_SLOTS[item.kind]
    if (occupied.has(slot)) invalid('重复装备槽')
    occupied.add(slot)
  }
  if (used > capacity) invalid('装备仓库容量')
  return items
}

export function readV4(value: unknown) {
  const source = object(value, '基地')
  if (source.version !== 4) throw new SaveVersionError('此存档需要其他版本的游戏')
  const fields = populationFields(source, V4_LEVELS, kind => V3_TRAINING[kind])
  validateFamily(fields)
  return { version: 4 as const, items: readEquipment(source, fields), ...fields }
}

export function migrateV3(s: ReturnType<typeof readV3>): ReturnType<typeof readV4> {
  const { gear, ...fields } = s
  const state = { ...fields, version: 4 as const, items: [] as Item[] }
  state.items.push({ id: allocateId(state, 'i'), ...gear })
  return state
}

export function migrateV4(s: ReturnType<typeof readV4>) {
  return { ...s, version: 5 as const, medical: { kits: 0 } }
}

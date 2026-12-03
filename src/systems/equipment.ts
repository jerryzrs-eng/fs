import { isAway } from './expedition-presence'
import { ITEM_TYPES, ROOM_TYPES, RULES } from '../config/balance'
import type { Equipment, EquipmentAction, EquipmentSlot, ItemKind, Result, Room, State } from '../core/types'
import { allocateId, note } from './shared'

export function equipmentOf(state: State, residentId: string): Equipment | null {
  if (!state.residents.some(person => person.id === residentId)) return null
  const slots: Equipment = { outfit: null, weapon: null }
  for (const item of state.items) {
    if (item.holderId === residentId) slots[ITEM_TYPES[item.kind].slot] = item
  }
  return slots
}

export function weaponDamage(state: State, residentId: string) {
  const slots = equipmentOf(state, residentId)
  if (!slots) return null
  const damage = slots.weapon ? ITEM_TYPES[slots.weapon.kind].damage : undefined
  return { ...(damage ?? RULES.equipment.unarmedDamage) }
}

export function storageContribution(room: Pick<Room, 'kind' | 'size' | 'level'>) {
  return room.kind === 'storageRoom' ? room.size * room.level * RULES.equipment.slotsPerLevel : 0
}

export function itemStorage(state: Pick<State, 'rooms' | 'items'>) {
  const capacity = state.rooms.reduce<number>((sum, room) => sum + storageContribution(room), RULES.equipment.baseCapacity)
  return { used: state.items.filter(item => item.holderId === null).length, capacity }
}

function intakeReason(state: State, kind: ItemKind) {
  if (!Object.hasOwn(ITEM_TYPES, kind)) return '未知装备'
  const { used, capacity } = itemStorage(state)
  return used >= capacity ? '装备仓库已满' : null
}

export function orderItemReason(state: State, kind: ItemKind) {
  if (state.peakPopulation < ROOM_TYPES.storageRoom.unlockPopulation) return '历史人口达到 ' + ROOM_TYPES.storageRoom.unlockPopulation + ' 人后开放装备仓库'
  if (!state.rooms.some(room => room.kind === 'storageRoom')) return '请先建造装备仓库'
  const reason = intakeReason(state, kind)
  if (reason) return reason
  return state.resources.credits < ITEM_TYPES[kind].price ? '订购所需建设券不足' : null
}

function placeReason(state: State, residentId: string, slot: EquipmentSlot) {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return '未找到该居民'
  if (isAway(state,residentId)) return '居民外出期间装备已锁定'
  if (person.hp <= 0) return '请先复活该居民'
  if (person.adultAt !== null) return '儿童成年后可穿戴装备'
  const worn = state.items.find(item => item.holderId === residentId && ITEM_TYPES[item.kind].slot === slot)
  return worn ? person.name + ' 已穿戴' + ITEM_TYPES[worn.kind].name + '，请先腾出此槽位' : null
}

export function equipItemReason(state: State, residentId: string, itemId: string) {
  const item = state.items.find(i => i.id === itemId)
  if (!item) return '未找到该装备'
  if (item.holderId !== null) return '此装备已由居民穿戴，请从持有人处移交'
  return placeReason(state, residentId, ITEM_TYPES[item.kind].slot)
}

export function transferItemReason(state: State, itemId: string, fromId: string, toId: string) {
  const item = state.items.find(i => i.id === itemId)
  if (!item || item.holderId === null || item.holderId !== fromId) return '装备持有人已改变，请重新选择'
  if (isAway(state,fromId)) return '居民外出期间装备已锁定'
  if (state.residents.find(p => p.id === fromId)?.hp === 0) return '请先复活持有人'
  if (fromId === toId) return '请选择另一名成年居民'
  return placeReason(state, toId, ITEM_TYPES[item.kind].slot)
}

export function unequipItemReason(state: State, residentId: string, slot: EquipmentSlot, itemId?: string) {
  const item = equipmentOf(state, residentId)?.[slot]
  if (!item || (itemId !== undefined && item.id !== itemId)) return '该槽位的装备已改变'
  if (isAway(state,residentId)) return '居民外出期间装备已锁定'
  if (state.residents.find(p => p.id === residentId)?.hp === 0) return '请先复活持有人'
  return intakeReason(state, item.kind)
}

function addItem(state: State, kind: ItemKind) {
  state.items.push({ id: allocateId(state, 'i'), kind, holderId: null })
}

function success(state: State, message: string): Result {
  note(state, message)
  return { ok: true, message }
}

/** Domain intake for items awarded by a caller. Allocate only after validating space. */
export function receiveItem(state: State, kind: ItemKind): Result {
  const reason = intakeReason(state, kind)
  if (reason) return { ok: false, message: reason }
  addItem(state, kind)
  return success(state, ITEM_TYPES[kind].name + ' 已入库')
}

export function manageEquipment(state: State, action: EquipmentAction): Result {
  if (action.type === 'orderItem') {
    const reason = orderItemReason(state, action.kind)
    if (reason) return { ok: false, message: reason }
    addItem(state, action.kind)
    const spec = ITEM_TYPES[action.kind]
    state.resources.credits -= spec.price
    return success(state, '已订购' + spec.name + ' · 建设券 −' + spec.price)
  }
  if (action.type === 'unequipItem') {
    const reason = unequipItemReason(state, action.residentId, action.slot, action.itemId)
    if (reason) return { ok: false, message: reason }
    const item = equipmentOf(state, action.residentId)![action.slot]!
    item.holderId = null
    const person = state.residents.find(p => p.id === action.residentId)!
    return success(state, person.name + ' 已卸下' + ITEM_TYPES[item.kind].name)
  }
  const moving = action.type === 'transferItem'
  const reason = moving
    ? transferItemReason(state, action.itemId, action.fromId, action.toId)
    : equipItemReason(state, action.residentId, action.itemId)
  if (reason) return { ok: false, message: reason }
  const item = state.items.find(i => i.id === action.itemId)!
  const target = state.residents.find(p => p.id === (moving ? action.toId : action.residentId))!
  const from = moving ? state.residents.find(p => p.id === action.fromId)! : null
  item.holderId = target.id
  const label = ITEM_TYPES[item.kind].name
  return success(state, from ? from.name + ' 已将' + label + '移交给' + target.name : target.name + ' 已佩戴' + label)
}

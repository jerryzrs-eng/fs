import { describe, expect, it } from 'vitest'
import { ITEM_TYPES, RULES } from '../src/config/balance'
import type { Action, ItemKind, State } from '../src/core/types'
import {
  buildingUnlock, createGame, equipmentOf, itemStorage, perform, receiveItem, residentRadar,
  statBreakdown, trainingStatus, weaponDamage,
} from '../src/systems/game'
import { allocateId } from '../src/systems/shared'

function doAction(state: State, action: Action) {
  const result = perform(state, action)
  expect(result.ok, result.message).toBe(true)
  return result
}

function rejectUnchanged(state: State, action: Action) {
  const before = structuredClone(state)
  expect(perform(state, action).ok).toBe(false)
  expect(state).toEqual(before)
}

function warehouse() {
  const s = createGame(1_800_000_000_000)
  s.peakPopulation = 8
  s.resources.credits = 2000
  doAction(s, { type: 'build', kind: 'storageRoom', x: 3, y: 0 })
  return s
}

function order(s: State, kind: ItemKind) {
  const cost = ITEM_TYPES[kind].price
  const before = s.resources.credits
  doAction(s, { type: 'orderItem', kind })
  expect(s.resources.credits).toBe(before - cost)
  return s.items.at(-1)!
}

describe('装备所有权与独立物品', () => {
  it('各类别三种品质；初始手套保留旧命令与唯一实例', () => {
    const s = createGame(1000)
    const p = s.residents[0]
    expect(equipmentOf(s, 'missing')).toBeNull()
    expect(weaponDamage(s, 'missing')).toBeNull()
    expect(weaponDamage(s, p.id)).toEqual(RULES.equipment.unarmedDamage)
    expect(s.items).toEqual([{ id: 'i14', kind: 'workGloves', holderId: null }])
    for (const slot of ['weapon', 'outfit']) {
      expect(new Set(Object.values(ITEM_TYPES).filter(x => x.slot === slot).map(x => x.rarity)))
        .toEqual(new Set(['common', 'rare', 'legendary']))
    }
    doAction(s, { type: 'equip', residentId: p.id })
    expect(equipmentOf(s, p.id)?.outfit).toBe(s.items[0])
    expect(statBreakdown(s, p.id, 'S')?.bonus).toBe(2)
    rejectUnchanged(s, { type: 'equip', residentId: p.id })
    doAction(s, { type: 'unequip', residentId: p.id })
    expect(s.items[0].holderId).toBeNull()
  })

  it('双槽独立，拒绝覆盖、重复穿戴、儿童、过期来源与过期卸下命令', () => {
    const s = warehouse(), [a, b, child] = s.residents
    child.adultAt = s.lastTick + 1000
    const first = order(s, 'signalPistol'), second = order(s, 'signalPistol')
    expect(first.id).not.toBe(second.id)
    const equip: Action = { type: 'equipItem', itemId: first.id, residentId: a.id }
    const move: Action = { type: 'transferItem', itemId: first.id, fromId: a.id, toId: b.id }
    rejectUnchanged(s, { ...equip, residentId: child.id })
    doAction(s, equip)
    rejectUnchanged(s, equip)
    rejectUnchanged(s, { ...equip, residentId: b.id })
    rejectUnchanged(s, { ...equip, itemId: second.id })
    rejectUnchanged(s, { ...move, toId: child.id })
    doAction(s, { type: 'equip', residentId: a.id })
    expect(equipmentOf(s, a.id)).toEqual({ weapon: first, outfit: s.items[0] })
    expect(weaponDamage(s, a.id)).toEqual(ITEM_TYPES.signalPistol.damage)
    doAction(s, { ...equip, itemId: second.id, residentId: b.id })
    rejectUnchanged(s, move)
    doAction(s, { type: 'unequipItem', residentId: b.id, slot: 'weapon', itemId: second.id })
    doAction(s, move)
    rejectUnchanged(s, move)
    rejectUnchanged(s, { type: 'unequipItem', residentId: b.id, slot: 'weapon', itemId: second.id })
    expect(weaponDamage(s, a.id)).toEqual(RULES.equipment.unarmedDamage)
    expect(s.log[0].text).toContain(a.name)
    expect(s.log[0].text).toContain(b.name)
  })

  it('训练基于基础值；多属性加成立即反映在雷达与查询，封顶 12', () => {
    const s = warehouse(), p = s.residents[0]
    s.peakPopulation = 14
    doAction(s, { type: 'build', kind: 'enduranceRoom', x: 5, y: 0 })
    doAction(s, { type: 'assign', residentId: p.id, roomId: s.rooms.at(-1)!.id })
    p.stats.E = 9
    const needed = trainingStatus(s, p.id)!.requiredSeconds
    const item = order(s, 'valleyMantle')
    doAction(s, { type: 'equipItem', residentId: p.id, itemId: item.id })
    expect(trainingStatus(s, p.id)!.requiredSeconds).toBe(needed)
    p.trainingSeconds = needed
    doAction(s, { type: 'claimTraining', residentId: p.id })
    const value = { base: 10, bonus: 3, effective: 12 }
    expect(statBreakdown(s, p.id, 'E')).toEqual(value)
    expect(residentRadar(s, p.id)!.axes.find(a => a.stat === 'E')).toMatchObject(value)
    expect(statBreakdown(s, p.id, 'L')?.bonus).toBe(1)
    doAction(s, { type: 'unequipItem', residentId: p.id, slot: 'outfit' })
    expect(statBreakdown(s, p.id, 'E')).toEqual({ base: 10, bonus: 0, effective: 10 })
  })

  it('人口门槛及独立库容；合并、升级与拆仓守恒；满仓能直接移交', () => {
    const fresh = createGame(1000)
    expect(buildingUnlock(fresh, 'storageRoom')).toMatchObject({ required: 8, unlocked: false })
    rejectUnchanged(fresh, { type: 'build', kind: 'storageRoom', x: 3, y: 0 })
    rejectUnchanged(fresh, { type: 'orderItem', kind: 'signalPistol' })
    const s = warehouse()
    const id = s.rooms.at(-1)!.id
    expect(itemStorage(s)).toEqual({ used: 1, capacity: 5 })
    doAction(s, { type: 'build', kind: 'storageRoom', x: 5, y: 0 })
    expect(itemStorage(s).capacity).toBe(9)
    doAction(s, { type: 'upgrade', roomId: id })
    expect(itemStorage(s).capacity).toBe(17)
    const [a,b] = s.residents
    const glove = s.items[0]
    doAction(s, { type: 'equipItem', itemId: glove.id, residentId: a.id })
    for (let i = 0; i < 17; i++) expect(receiveItem(s, 'arcCarbine').ok).toBe(true)
    const before = structuredClone(s)
    expect(receiveItem(s, 'signalPistol').ok).toBe(false)
    expect(s).toEqual(before)
    rejectUnchanged(s, { type: 'orderItem', kind: 'arcCarbine' })
    rejectUnchanged(s, { type: 'unequipItem', residentId: a.id, slot: 'outfit' })
    rejectUnchanged(s, { type: 'demolish', roomId: id })
    doAction(s, { type: 'transferItem', itemId: glove.id, fromId: a.id, toId: b.id })
    expect(itemStorage(s).used).toBe(17)
    expect(new Set(s.items.map(i => i.id)).size).toBe(18)
    const empty = warehouse()
    doAction(empty, { type: 'demolish', roomId: empty.rooms.at(-1)!.id })
    expect(itemStorage(empty)).toEqual({ used: 1, capacity: 1 })
    rejectUnchanged(empty, {type:'orderItem', kind:'signalPistol'})
  })

  it('拒绝券额不足和无效模板；共享游标避开房间、居民和物品的自定义 ID', () => {
    const s = warehouse()
    s.resources.credits = 0
    rejectUnchanged(s, { type: 'orderItem', kind: 'beaconCaster' })
    rejectUnchanged(s, { type: 'orderItem', kind: 'constructor' as ItemKind })
    const n = s.nextId
    s.rooms[1].id = 'i' + n
    s.residents[0].id = 'i' + (n + 1)
    s.items[0].id = 'i' + (n + 2)
    expect(receiveItem(s, 'signalPistol').ok).toBe(true)
    expect(s.items[1].id).toBe('i' + (n + 3))
    expect(s.nextId).toBe(n + 4)
    s.nextId = Number.MAX_SAFE_INTEGER
    expect(allocateId(s, 'p')).toBe('p1')
    expect(Number.isSafeInteger(s.nextId)).toBe(true)
  })
})

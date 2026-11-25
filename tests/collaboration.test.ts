import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { roomStatus, staff } from '../src/systems/game'
import { createMockController } from './fixtures/controller'

function load(name: string) {
  return decodeSave(readFileSync(new URL('./fixtures/saves/' + name + '.json', import.meta.url), 'utf8'))
}

describe('协作基准存档', () => {
  it('旧版导入与带校验和的开局快照具有相同的经营状态', () => {
    const starter = load('starter-v1')
    expect(load('legacy-v0')).toEqual(starter)
    expect(starter.residents).toHaveLength(6)
    expect(starter.lastTick).toBe(1700000000000)
  })

  it('事故档保留三楼合并房、支援岗位和起火位置', () => {
    const state = load('incident-v1')
    const room = state.rooms.find(r => r.id === 'r15')!
    expect([room.y, room.size, roomStatus(state, room)]).toEqual([2, 2, '火灾中'])
    expect(staff(state, room).map(r => r.id)).toEqual(['p12'])
    expect(decodeSave(encodeSave(state))).toEqual(state)
  })

  it('面板可以读取成功后的状态和失败结果，各 harness 相互独立', async () => {
    const initial = load('starter-v1')
    const c = createMockController(initial)
    const other = createMockController(initial)
    const room = initial.rooms.find(r => r.kind === 'power')!
    const collect = { type: 'collect' as const, roomId: room.id }
    expect((await c.act(collect)).ok).toBe(true)
    const committed = c.state()
    expect((await c.act(collect)).ok).toBe(false)
    expect(c.state()).toBe(committed)
    expect(c.state().resources.credits).toBeGreaterThan(initial.resources.credits)
    expect(other.state()).toEqual(initial)
    c.open('room', room.id)
    expect(c.open).toHaveBeenCalledWith('room', room.id)
  })
})

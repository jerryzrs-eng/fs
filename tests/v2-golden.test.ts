import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'
import { advance, statBreakdown, trainingStatus } from '../src/systems/game'

const json = readFileSync(new URL('./fixtures/saves/training-v2.json', import.meta.url), 'utf8')

it('冻结 v2 信封可恢复佩戴者和半轮训练，刷新后只补足剩余一轮', () => {
  const state = decodeSave(json)
  expect(JSON.parse(json).checksum).toBe('6b9218cf')
  expect(state.items).toEqual([{ id: 'i15', kind: 'workGloves', holderId: 'p12' }])
  expect(state.residents.find(p => p.id === 'p12')?.roomId).toBe('r14')
  expect(statBreakdown(state, 'p12', 'S')).toEqual({ base: 3, bonus: 2, effective: 5 })
  expect(trainingStatus(state, 'p12')).toMatchObject({
    status: 'active', elapsedSeconds: 120, requiredSeconds: 240,
  })
  expect(state.lastTick).toBe(1700000120000)
  expect(state.nextId).toBe(16)
  const end = state.lastTick + 120_000
  advance(state, end, true)
  const resumed = decodeSave(encodeSave(state))
  advance(resumed, end, true)
  expect(resumed).toEqual(state)
  expect(trainingStatus(resumed, 'p12')).toMatchObject({ status: 'ready', elapsedSeconds: 240 })
})

it('原 CRC 能检出持有人被改为另一有效居民', () => {
  const envelope = JSON.parse(json)
  envelope.state.gear.holderId = 'p13'
  expect(() => decodeSave(JSON.stringify(envelope))).toThrow(SaveCorruptionError)
})

import { RAID } from '../src/config/balance'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import type { State } from '../src/core/types'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'

const load = (name: string) => readFileSync(new URL('./fixtures/saves/' + name + '.json', import.meta.url), 'utf8')
type PopulationSave = Omit<State, 'items' | 'version' | 'medical'> & { version: 3; gear: { kind: 'workGloves'; holderId: string | null } }
const family = load('family-v3')
const v2 = load('training-v2')

// Use Node's independent CRC implementation and the original encoder's key
// order. These invalid-but-checksummed files exercise validation beyond CRC.
function reseal(source: string, mutate: (s: PopulationSave) => void) {
  const envelope = JSON.parse(source)
  mutate(envelope.state)
  envelope.checksum = crc32(JSON.stringify(envelope.state)).toString(16).padStart(8, '0')
  return JSON.stringify(envelope)
}

it('migrates every historical v2 field, extends residents in saved order and reimports idempotently', () => {
  const { gear, ...old } = JSON.parse(v2).state
  const migrated = decodeSave(v2)
  expect(migrated).toEqual({
    ...old, version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds, medical: { kits: 0 }, items: [{ id: 'i' + old.nextId, ...gear }], nextId: old.nextId + 1, pairs: [], peakPopulation: 6,
    residents: old.residents.map((p: object, i: number) => ({
      ...p, awaitingAssignment: false, sex: i % 2 ? 'male' : 'female', adultAt: null, parents: null, pregnancy: null,
    })),
  })
  expect(decodeSave(encodeSave(migrated))).toEqual(migrated)
  const reordered = reseal(v2, s => s.residents.reverse())
  expect(decodeSave(reordered).residents[0]).toMatchObject({ id: 'p13', sex: 'female' })
})

it('freezes the schema 2 room catalogue and S progress rule despite matching CRCs', () => {
  expect(() => decodeSave(reseal(v2, s => { s.rooms.at(-1)!.kind = 'perceptionRoom' }))).toThrow('房间类型')
  expect(() => decodeSave(reseal(v2, s => { s.residents[4].trainingSeconds = 241 }))).toThrow('训练进度上限')
})

it('round trips the overdue pregnancy, child and fire-paused pair of the v3 golden file', () => {
  const s = decodeSave(family)
  expect(JSON.parse(family).checksum).toBe('8663739f')
  expect(s.pairs).toEqual([{ motherId: 'p12', fatherId: 'p13', elapsedSeconds: 59 }])
  expect(s.residents[0].pregnancy).toEqual({ fatherId: 'p9', dueAt: s.lastTick - 1000 })
  expect(s.residents.at(-1)).toMatchObject({ parents: ['p10','p11'], adultAt: s.lastTick + 60_000 })
  const { gear, ...old } = JSON.parse(family).state
  expect(s).toEqual({ ...old, residents: old.residents.map((p: object) => ({ ...p, awaitingAssignment: false })), version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds, medical: { kits: 0 }, nextId: old.nextId + 1, items: [{ id: 'i' + old.nextId, ...gear }] })
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

it.each<[string, (s: PopulationSave) => void]>([
  ['cycle', s => { s.residents[0].parents = ['p10', 'p9']; s.residents[2].parents = ['p8', 'p9'] }],
  ['missing parent', s => { s.residents.at(-1)!.parents = ['p10', 'absent'] }],
  ['child at work', s => { s.residents.at(-1)!.roomId = 'r1' }],
  ['child wearing gloves', s => { s.gear.holderId = 'p14' }],
  ['expired child', s => { s.residents.at(-1)!.adultAt = s.lastTick }],
  ['excessive future due date', s => { s.residents[0].pregnancy!.dueAt = s.lastTick + 10_800_001 }],
  ['close kin pregnancy', s => { s.residents[0].parents = ['p10', 'p9'] }],
  ['duplicate participant', s => { s.pairs.push(s.pairs[0]) }],
  ['incompatible jobs', s => { s.residents[5].roomId = 'r1' }],
  ['completed courtship', s => { s.pairs[0].elapsedSeconds = 60 }],
  ['low peak', s => { s.peakPopulation = 6 }],
])('rejects %s with a valid payload checksum', (_, mutate) => {
  expect(() => decodeSave(reseal(family, mutate))).toThrow(SaveCorruptionError)
})

it('validates training duration against the target stat of the saved room', () => {
  const state = decodeSave(v2)
  state.rooms.at(-1)!.kind = 'perceptionRoom'
  state.peakPopulation = 8
  const p = state.residents[4]
  p.trainingSeconds = (p.stats.P + 1) * 60
  expect(decodeSave(encodeSave(state))).toEqual(state)
  p.trainingSeconds++
  expect(() => encodeSave(state)).toThrow('训练进度上限')
})

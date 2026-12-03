import { RAID } from '../src/config/balance'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import type { State } from '../src/core/types'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'
import { itemStorage } from '../src/systems/equipment'

const read = (name: string) => readFileSync(new URL('./fixtures/saves/' + name + '.json', import.meta.url), 'utf8')
const family = read('family-v3')
const equipment = read('equipment-v4')

function seal(canonical: { state: unknown; checksum: string }) {
  canonical.checksum = crc32(JSON.stringify(canonical.state)).toString(16).padStart(8, '0')
  return JSON.stringify(canonical)
}

it('preserves independent item ids, the double-equipped adult and all existing v4 fields', () => {
  const s = decodeSave(equipment)
  expect(JSON.parse(equipment).checksum).toBe('e7edc6b7')
  expect(s.items.filter(i => i.holderId === 'p8').map(i => i.id)).toEqual(['i15', 'i17'])
  expect(itemStorage(s)).toEqual({ used: 3, capacity: 5 })
  const old = JSON.parse(equipment).state
  expect(s).toEqual({
    ...old, version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds, medical: { kits: 0 },
    residents: old.residents.map((p: object) => ({ ...p, awaitingAssignment: false })),
  })
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

it('skips custom ids in both entity tables during glove migration and preserves the historical holder', () => {
  const old = JSON.parse(family)
  // v3 permits arbitrary ids including i-prefixed names in either table.
  const aliases: Record<string, string> = { p8: 'i15', r3: 'i16', r4: 'i999' }
  old.state = JSON.parse(JSON.stringify(old.state, (_key, value) =>
    typeof value === 'string' && Object.hasOwn(aliases, value) ? aliases[value] : value))
  old.state.gear.holderId = 'i15'
  const state = decodeSave(seal(old))
  expect(state.items).toEqual([{ id: 'i17', kind: 'workGloves', holderId: 'i15' }])
  expect(state.nextId).toBe(18)
  expect(decodeSave(encodeSave(state))).toEqual(state)
})

it('handles the largest valid legacy cursor without overflowing or losing its glove', () => {
  const old = JSON.parse(family)
  old.state.nextId = Number.MAX_SAFE_INTEGER
  const state = decodeSave(seal(old))
  expect(state.nextId).toBe(Number.MAX_SAFE_INTEGER)
  expect(state.items).toHaveLength(1)
  expect(decodeSave(encodeSave(state))).toEqual(state)
})

it('rejects an altered v3 holder with its original CRC and an unknown v3 room with a matching CRC', () => {
  const old = JSON.parse(family)
  old.state.gear.holderId = 'p9'
  expect(() => decodeSave(JSON.stringify(old))).toThrow('校验和')
  old.state.rooms[4].kind = 'storageRoom'
  expect(() => decodeSave(seal(old))).toThrow('房间类型')
})

it.each<[string, (s: State) => void]>([
  ['duplicate item id', s => { s.items[1].id = s.items[0].id }],
  ['room id reused', s => { s.items[1].id = s.rooms[0].id }],
  ['resident id reused', s => { s.items[1].id = s.residents[0].id }],
  ['future item id', s => { s.items[1].id = 'i' + s.nextId }],
  ['unknown template', s => { s.items[0].kind = 'constructor' as 'workGloves' }],
  ['missing holder', s => { s.items[1].holderId = 'absent' }],
  ['child as holder', s => { s.items[1].holderId = 'p14' }],
  ['two weapons on one adult', s => { s.items[2].holderId = 'p8' }],
  ['storage overflow after removing warehouse', s => { s.rooms.pop() }],
  ['warehouse below unlock peak', s => { s.peakPopulation = 7 }],
])('rejects a checksummed v4 file with %s', (_reason, corrupt) => {
  const envelope = JSON.parse(equipment)
  corrupt(envelope.state)
  expect(() => decodeSave(seal(envelope))).toThrow(SaveCorruptionError)
})

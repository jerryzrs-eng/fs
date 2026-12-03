import { RAID } from '../src/config/balance'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import { advance } from '../src/systems/game'
import { allocateId } from '../src/systems/shared'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'
import type { InfestationIncident, State } from '../src/core/types'

const fixture = (name: string) => readFileSync(new URL('./fixtures/saves/' + name + '.json', import.meta.url), 'utf8')
const golden = fixture('survival-v5')
const old = fixture('equipment-v4')
const event = (s: State) => s.incidents.find((i): i is InfestationIncident => i.type === 'infestation')!

function seal(envelope: { state: unknown; checksum: string }) {
  envelope.checksum = crc32(JSON.stringify(envelope.state)).toString(16).padStart(8, '0')
  return JSON.stringify(envelope)
}

it('freezes the v4 pre-combat HP, room and incident domains even under a matching original CRC', () => {
  for (const mutate of [
    (s: State) => { s.residents[0].hp = 0 },
    (s: State) => { s.rooms[3].kind = 'medbay'; s.peakPopulation = 10 },
    (s: State) => { s.incidents = [event(decodeSave(golden))] },
  ]) {
    const envelope = JSON.parse(old)
    mutate(envelope.state)
    expect(() => decodeSave(seal(envelope))).toThrow(SaveCorruptionError)
  }
  const tampered = JSON.parse(old)
  tampered.state.seed++
  expect(() => decodeSave(JSON.stringify(tampered))).toThrow('校验和')
})

it('preserves every gameplay field from a checksummed v5 state and checkpoints mid-round without redrawing RNG', () => {
  const state = decodeSave(golden)
  expect(JSON.parse(golden).checksum).toBe('abe56c8a')
  const old = JSON.parse(golden).state
  expect(state).toEqual({
    ...old, version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds,
    residents: old.residents.map((p: object) => ({ ...p, awaitingAssignment: false })),
  })
  expect(decodeSave(encodeSave(state))).toEqual(state)
  const end = state.lastTick + 7000
  const direct = structuredClone(state)
  advance(direct, end)
  advance(state, end - 3000)
  const resumed = decodeSave(encodeSave(state))
  advance(resumed, end)
  expect(resumed).toEqual(direct)
  expect(resumed.residents.find(p => p.id === 'p10')?.hp).toBe(0)
  expect(resumed.items.find(i => i.id === 'i19')?.holderId).toBe('p10')
})

it('retains v4 custom e-prefixed IDs and the allocator skips them across migration', () => {
  const envelope = JSON.parse(old)
  envelope.state.items[3].id = 'e' + envelope.state.nextId
  const state = decodeSave(seal(envelope))
  expect(state.nextId).toBe(envelope.state.nextId)
  expect(decodeSave(encodeSave(state))).toEqual(state)
  expect(allocateId(state, 'e')).toBe('e' + (envelope.state.nextId + 1))
})

it.each<[string, (s: State) => void]>([
  ['duplicate combat room', s => { event(s).roomId = s.incidents[0].roomId }],
  ['missing combat room', s => { event(s).roomId = 'missing' }],
  ['lift as combat room', s => { event(s).roomId = 'r2' }],
  ['unknown enemy', s => { event(s).enemies[0].kind = 'constructor' as 'shaleMite' }],
  ['enemy ID collides with item', s => { event(s).enemies[0].id = s.items[0].id }],
  ['enemy ID collides with resident', s => { event(s).enemies[0].id = s.residents[0].id }],
  ['duplicate enemy ID', s => { event(s).enemies[0].id = event(s).enemies[1].id }],
  ['enemy past cursor', s => { event(s).enemies[0].id = 'e' + s.nextId }],
  ['defeated enemy still present', s => { event(s).enemies[0].hp = 0 }],
  ['enemy health overflow', s => { event(s).enemies[0].hp = 900 }],
  ['empty encounter', s => { event(s).enemies = [] }],
  ['excessive enemy count', s => { event(s).enemies = Array(5).fill(event(s).enemies[0]) }],
  ['fractional elapsed', s => { event(s).elapsedSeconds = 0.5 }],
  ['negative medical inventory', s => { s.medical.kits = -1 }],
  ['medical inventory over capacity', s => { s.medical.kits = 5 }],
  ['medical room below unlock peak', s => { s.peakPopulation = 8 }],
  ['dead worker', s => { s.residents.find(p => p.hp === 0)!.roomId = 'r5' }],
  ['dead partner', s => { s.residents.find(p => p.id === s.pairs[0].fatherId)!.hp = 0 }],
])('rejects checksummed schema 5 with %s', (_case, mutate) => {
  const envelope = JSON.parse(golden)
  mutate(envelope.state)
  expect(() => decodeSave(seal(envelope))).toThrow(SaveCorruptionError)
})

it('freezes the enemy group after 180 offline seconds, persists the cursor, then resumes online', () => {
  const state = decodeSave(golden)
  const battle = event(state)
  const beginning = state.lastTick
  for (const p of state.residents.filter(p => p.roomId === battle.roomId)) p.roomId = null
  const enemies = structuredClone(battle.enemies)
  const end = beginning + 3 * 86400_000
  advance(state, end, true)
  expect(event(state)).toMatchObject({ enemies, elapsedSeconds: 181 })
  expect(state.incidents.filter(i => i.type === 'infestation')).toHaveLength(1)
  const resumed = decodeSave(encodeSave(state))
  advance(resumed, end, true)
  expect(resumed).toEqual(state)
  advance(resumed, end + 1000)
  expect(event(resumed)).toMatchObject({ enemies, elapsedSeconds: 182 })
})

it('keeps a dead child and family records loadable after their original adulthood deadline', () => {
  const state = decodeSave(golden)
  const child = state.residents.find(p => p.adultAt !== null)!
  child.hp = 0
  advance(state, child.adultAt! + 1000, true)
  expect(decodeSave(encodeSave(state))).toEqual(state)
  expect(child.adultAt).toBeLessThan(state.lastTick)
})

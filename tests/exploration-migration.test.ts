import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import { EXPLORATION } from '../src/config/balance'
import type { State } from '../src/core/types'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'
import { createGame, perform, advance } from '../src/systems/game'

const golden = readFileSync(new URL('./fixtures/saves/raid-v6.json', import.meta.url), 'utf8')

function seal(envelope: {checksum: string; state: unknown}) {
  envelope.checksum = crc32(JSON.stringify(envelope.state)).toString(16).padStart(8, '0')
  return JSON.stringify(envelope)
}
function dispatched() {
  const state = createGame(1700000000000)
  expect(perform(state, {type: 'dispatchExpedition', residentId: state.residents[0].id, durationSeconds: 3600, kits: 0}).ok).toBe(true)
  state.expeditions[0].seed = 1
  return state
}

it('preserves the original schema 6 CRC and every field of an inhabited shelter under attack', () => {
  const original = JSON.parse(golden)
  expect(original.checksum).toBe('6ac4a4db')
  const state = decodeSave(golden)
  expect(state).toEqual({...original.state, version: 7, expeditions: [], expeditionDepartures: []})
  expect(state.raid).toMatchObject({phase:'breaching', gateHp:170, gateMaxHp:200})
  expect(decodeSave(encodeSave(state))).toEqual(state)
  original.state.seed++
  expect(() => decodeSave(JSON.stringify(original))).toThrow('校验和')
  original.state.raid.gateHp = 999
  expect(() => decodeSave(seal(original))).toThrow(SaveCorruptionError)
})

it('validates the original v6 projection before migration, ignoring unknown trip-shaped extensions', () => {
  const original = JSON.parse(golden)
  original.state.expeditions = [{phase:'arrived', credits:900}]
  expect(decodeSave(JSON.stringify(original)).expeditions).toEqual([])
  expect(() => decodeSave(seal(original))).toThrow('校验和')
})

it('resumes at encounter and combat boundaries with the same enemy, supplies, local RNG and next result', () => {
  const state = dispatched()
  let resumed = decodeSave(encodeSave(state))
  const start = state.lastTick
  for (const offset of [899, 900, 901, 902, 903, 904, 930, 3600, 5400, 6200]) {
    advance(state, start + offset * 1000, true)
    advance(resumed, start + offset * 1000, true)
    if (offset === 900) expect(state.expeditions[0].phase).toBe('encounter')
    if (offset === 902) expect(state.expeditions[0]).toMatchObject({phase:'combat',enemy:{id:'enemy'}})
    resumed = decodeSave(encodeSave(resumed))
    expect(resumed).toEqual(state)
  }
  expect(state.expeditions[0].phase).toBe('arrived')
})

it('retains the corpse and gear through recovery and allows work or revival with an arrived bag', () => {
  const state = dispatched()
  const trip = state.expeditions[0]
  const person = state.residents[0]
  state.items[0].holderId = person.id
  trip.phase = 'dead'
  trip.remainingSeconds = 0
  person.hp = 0
  expect(decodeSave(encodeSave(state))).toEqual(state)
  expect(perform(state, {type:'recoverExpedition',tripId:trip.id}).ok).toBe(true)
  const returning = decodeSave(encodeSave(state))
  advance(returning, returning.lastTick + EXPLORATION.recoverySeconds * 1000, true)
  expect(returning.expeditions[0].phase).toBe('arrived')
  expect(perform(returning, {type:'revive', residentId:person.id}).ok).toBe(true)
  expect(perform(returning, {type:'assign', residentId:person.id, roomId:returning.rooms[0].id}).ok).toBe(true)
  expect(decodeSave(encodeSave(returning))).toEqual(returning)
})

it.each<[string, (s: State) => void]>([
  ['future start', s => { s.expeditions[0].startedAt++ }],
  ['unknown resident', s => { s.expeditions[0].residentId = 'missing' }],
  ['duplicate resident', s => { s.expeditions.push({...s.expeditions[0],id:'other'}) }],
  ['ID collides with item', s => { s.expeditions[0].id = s.items[0].id }],
  ['ID past cursor', s => { s.expeditions[0].id = 'x' + s.nextId }],
  ['event budget exhausted on outbound leg', s => { s.expeditions[0].events = 4 }],
  ['illegal expedition duration', s => { s.expeditions[0].durationSeconds = 1 }],
  ['no time left in active phase', s => { s.expeditions[0].remainingSeconds = 0 }],
  ['bad seed', s => { s.expeditions[0].seed = 2**32 }],
  ['elapsed beyond duration', s => { s.expeditions[0].elapsedSeconds = 7200 }],
  ['missing combat enemy', s => { s.expeditions[0].phase = 'combat'; s.expeditions[0].remainingSeconds = 1 }],
  ['enemy during exploration', s => { s.expeditions[0].enemy = {id:'enemy',kind:'glowMoth',hp:1} }],
  ['unknown enemy', s => { Object.assign(s.expeditions[0], {phase:'combat',remainingSeconds:1,enemy:{id:'enemy',kind:'other',hp:5}}) }],
  ['dead traveler with a job', s => { s.residents[0].hp = 0; s.residents[0].roomId = s.rooms[0].id }],
  ['away employee', s => { s.residents[0].roomId = s.rooms[0].id }],
  ['waiting arrival marked away', s => { s.residents[0].awaitingAssignment = true }],
  ['alive traveler marked dead', s => { Object.assign(s.expeditions[0], {phase:'dead',remainingSeconds:0}) }],
  ['dead traveler still exploring', s => { s.residents[0].hp = 0 }],
  ['illegal loot template', s => { s.expeditions[0].loot = ['constructor' as 'workGloves'] }],
  ['bag overflow', s => { s.expeditions[0].loot = Array(8).fill('workGloves') }],
  ['wallet overflow', s => { s.expeditions[0].credits = EXPLORATION.maxCredits + 1 }],
  ['kit overflow', s => { s.expeditions[0].kits = EXPLORATION.maxKits + 1 }],
  ['future log entry', s => { s.expeditions[0].log[0].time++ }],
  ['quota overflow', s => { s.expeditionDepartures = Array(5).fill(s.started) }],
  ['quota bypass', s => { s.expeditionDepartures = [] }],
  ['unsorted departures', s => { s.lastTick++; s.expeditionDepartures.unshift(s.lastTick) }],
])('rejects a checksummed schema 7 file with %s', (_, corrupt) => {
  const envelope = JSON.parse(encodeSave(dispatched()))
  corrupt(envelope.state)
  expect(() => decodeSave(seal(envelope))).toThrow(SaveCorruptionError)
})

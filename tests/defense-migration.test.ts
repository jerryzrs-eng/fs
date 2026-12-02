import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import { ENTRANCE_LEVELS, RAID } from '../src/config/balance'
import type { State } from '../src/core/types'
import { decodeSave, encodeSave, SaveCorruptionError } from '../src/storage/codec'
import { applyTestCommand } from '../src/systems/test-console'
import { createGame } from '../src/systems/game'
import { readV6 } from '../src/storage/defense-snapshot'
import { startRaid, stepRaid } from '../src/systems/raids'

const golden = readFileSync(new URL('./fixtures/saves/entrance-v5.json', import.meta.url), 'utf8')

function reseal(file: string, change: (state: State) => void) {
  const envelope = JSON.parse(file)
  change(envelope.state)
  envelope.checksum = crc32(JSON.stringify(envelope.state)).toString(16).padStart(8, '0')
  return JSON.stringify(envelope)
}

it('restores both formal posts plus unassigned adults from the visually overcrowded v5 entrance', () => {
  const envelope = JSON.parse(golden)
  expect(envelope.checksum).toBe('8f90ae12')
  const decoded = decodeSave(golden)
  expect(decoded.residents.filter(p => p.roomId === 'r1').map(p => p.id)).toEqual(['p8', 'p9'])
  expect(decoded.residents.find(p => p.id === 'p11')).toMatchObject({ roomId: null, awaitingAssignment: false })
  expect(decoded).toEqual({
    ...envelope.state, version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds,
    residents: envelope.state.residents.map((p: object) => ({ ...p, awaitingAssignment: false })),
  })
  expect(decodeSave(encodeSave(decoded))).toEqual(decoded)
})

it.each<[string, (s: State) => void]>([
  ['third explicit resident', s => { s.residents.find(p => p.id === 'p11')!.roomId = 'r1' }],
  ['upgraded entrance', s => { s.rooms[0].level = 2 }],
  ['raider in an infestation', s => {
    const event = s.incidents.find(i => i.type === 'infestation')!
    Object.assign(event.enemies[0], { kind: 'raider' })
  }],
])('keeps the v5 accepted domain frozen for %s even with a valid CRC', (_, change) => {
  expect(() => decodeSave(reseal(golden, change))).toThrow(SaveCorruptionError)
})

it.each([1, 2, 3])('applies the saved entrance level %i only to formal occupants', level => {
  const state = createGame(1000)
  const gate = state.rooms.find(r => r.kind === 'entrance')!
  gate.level = level
  const cap = ENTRANCE_LEVELS[level - 1].capacity
  for (const [index, person] of state.residents.entries()) {
    person.roomId = index < cap ? gate.id : null
    person.awaitingAssignment = index >= cap
  }
  expect(decodeSave(encodeSave(state))).toEqual(state)
  const overflow = structuredClone(state.residents[0])
  overflow.id = 'p' + state.nextId++
  state.residents.push(overflow)
  state.peakPopulation++
  expect(() => encodeSave(state)).toThrow('工作人数')
})

function active() {
  const state = createGame(1000)
  startRaid(state, 2)
  return state
}

it('can persist every committed phase including intermediate lifts, enemy HP and unclaimed rewards', () => {
  const original = active()
  const phases = new Set<string>()
  let resumed = decodeSave(encodeSave(original))
  for (let i = 0; i < 1000 && original.raid; i++) {
    phases.add(original.raid.phase)
    stepRaid(original)
    stepRaid(resumed)
    resumed = decodeSave(encodeSave(resumed))
    expect(resumed).toEqual(original)
  }
  expect([...phases]).toEqual(['warning', 'breaching', 'combat', 'moving', 'resolved'])
  original.raidRewards = [{ raidId: 'past', credits: 0, item: 'signalPistol' }]
  expect(decodeSave(encodeSave(original))).toEqual(original)
})

it.each<[string, (s: State) => void]>([
  ['awaiting employee', s => { s.residents[0].awaitingAssignment = true }],
  ['duplicate entrance', s => { s.rooms[1].kind = 'entrance' }],
  ['missing entrance', s => { s.rooms[0].kind = 'quarters' }],
  ['negative door HP', s => { s.raid!.gateHp = -1 }],
  ['overflow door HP', s => { s.raid!.gateHp++ }],
  ['zero during warning', s => { s.raid!.gateHp = 0 }],
  ['zero warning timer', s => { s.raid!.remaining = 0 }],
  ['combat with intact door', s => { s.raid!.phase = 'combat' }],
  ['next enemy ID collision', s => { s.raid!.enemies[0].id = 'e' + s.nextId }],
  ['duplicate enemy', s => { s.raid!.enemies[0].id = s.raid!.enemies[1].id }],
  ['missing path reference', s => { s.raid!.visited.push('missing') }],
  ['duplicate path reference', s => { s.raid!.visited.push(s.raid!.roomId) }],
  ['duplicate casualty', s => { s.raid!.deadIds = [s.residents[0].id, s.residents[0].id] }],
  ['impossible advance on warning', s => { s.raid!.targetId = s.rooms[1].id }],
  ['premature victory reward', s => { s.raidRewards = [{raidId: s.raid!.id, credits: RAID.credits, item: null}] }],
  ['duplicate reward', s => { s.raidRewards = Array(2).fill({raidId: 'past', credits: 1, item: null}) }],
  ['empty reward', s => { s.raidRewards = [{raidId: 'past', credits: 0, item: null}] }],
  ['reward ID collides with equipment', s => { s.raidRewards = [{raidId: s.items[0].id, credits: 1, item: null}] }],
])('refuses a checksummed v6 save with %s', (_, change) => {
  const historical = JSON.stringify({format: 'ridgepost.shelter', schema: 6, state: readV6({...active(), version: 6})})
  expect(() => decodeSave(reseal(historical, change))).toThrow(SaveCorruptionError)
  expect(() => decodeSave(reseal(encodeSave(active()), change))).toThrow(SaveCorruptionError)
})

it('reserves a pending reward slot until the current raid resolves, including QA and imports', () => {
  const s = active()
  for (let i = 0; i < RAID.maxPendingRewards - 1; i++)
    expect(applyTestCommand(s,{type:'prepareRaidReward',fullStorage:false}).ok).toBe(true)
  const saved = encodeSave(s)
  expect(applyTestCommand(s,{type:'prepareRaidReward',fullStorage:true}).ok).toBe(false)
  expect(encodeSave(s)).toBe(saved)
  expect(() => decodeSave(reseal(saved, state => {
    state.raidRewards.push({ raidId:'extra', credits:1, item:null })
  }))).toThrow(SaveCorruptionError)
})

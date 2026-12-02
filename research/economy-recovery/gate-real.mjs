import assert from 'node:assert/strict'
import * as g from './.cache/34/engine.mjs'
import { encodeSave } from './.cache/D/research/economy/engine.mjs'
import { fixture, give } from './.cache/research/survival-balance/stress.mjs'
export const provenance = {
  kind: 'real-raid-subsystem-schema6',
  combat: 'ffc1d2bd7ee9ff70a372786ce1942dd8080e4c5c',
  wave: 3,
}
export const supports = ({ slots, durability }) =>
  g.ENTRANCE_LEVELS.some((l) => l.capacity === slots && l.hp === durability)
const templates = new Map()
function assign(s, p, room) {
  assert.ok(
    g.perform(s, { type: 'assign', residentId: p.id, roomId: room.id }).ok,
  )
}
function setup(n, slots, weapon, medical) {
  const key = [n, slots, weapon, medical].join('/')
  if (!templates.has(key)) {
    const source = fixture(n, medical !== 'none')
    give(source, source.residents.at(-1), 'workGloves')
    for (const p of source.residents.slice(0, slots)) give(source, p, weapon)
    const s = g.decodeSave(encodeSave(source))
    assert.equal(s.version, 6)
    s.resources.credits = 1470 // fixed endowment for controlled level comparisons
    const door = s.rooms.find((r) => r.kind === 'entrance')
    while (g.entranceStatus(s).guardCapacity < slots)
      assert.ok(
        g.perform(s, {
          type: 'upgrade',
          roomId: door.id,
          expectedLevel: door.level,
        }).ok,
      )
    for (let i = 0; i < 6; i++)
      assign(
        s,
        s.residents[i],
        s.rooms.find((r) => r.kind === ['power', 'diner', 'water'][i % 3]),
      )
    const bay = s.rooms.find((r) => r.kind === 'medbay')
    if (bay) {
      s.medical.kits = medical === 'stocked' ? 4 : 0
      assign(s, s.residents.at(-1), bay)
    }
    for (const p of s.residents.slice(0, 2)) assign(s, p, door)
    templates.set(key, s)
  }
  return structuredClone(templates.get(key))
}
// Isolate one forced maximum-size wave, advancing the original raid hook once
// per second. Background depletion and simultaneous unrelated incidents are
// excluded during the fight; recovery uses the original offline clock.
export function run({ population, slots, weapon, medical, reaction, seed }) {
  const s = setup(population, slots, weapon, medical),
    door = s.rooms.find((r) => r.kind === 'entrance')
  s.seed = seed
  assert.ok(g.startRaid(s, provenance.wave).ok)
  let elapsed = 0,
    breach = null
  while (s.raid.phase !== 'resolved' && elapsed < 480) {
    if (elapsed === reaction)
      for (const p of s.residents.slice(2, slots)) assign(s, p, door)
    elapsed++
    g.stepRaid(s)
    if (s.raid.phase === 'combat' && breach === null) breach = elapsed
  }
  assert.equal(s.raid.phase, 'resolved')
  const cleared = s.raid.outcome === 'repelled',
    roomsVisited = s.raid.visited.length,
    deaths = s.raid.deadIds.length
  const loss = s.residents.reduce((v, p) => v + g.maxHP(p) - p.hp, 0)
  const wallet = s.resources.credits
  for (const p of s.residents.filter((p) => p.hp === 0))
    g.perform(s, { type: 'revive', residentId: p.id })
  const reviveCost = wallet - s.resources.credits
  let kits = 0,
    recovery = null
  const bay = s.rooms.find((r) => r.kind === 'medbay')
  for (let t = 0; t <= 180; t += 15) {
    if (bay && bay.progress >= 1)
      g.perform(s, { type: 'collect', roomId: bay.id })
    for (const p of s.residents)
      if (
        p.hp > 0 &&
        p.hp < 0.8 * g.maxHP(p) &&
        g.perform(s, { type: 'heal', residentId: p.id, expectedHp: p.hp }).ok
      )
        kits++
    if (s.residents.every((p) => p.hp >= 0.8 * g.maxHP(p))) {
      recovery = t
      break
    }
    if (t < 180) g.advance(s, s.lastTick + 15000, true)
  }
  return {
    breach,
    fight: elapsed - breach,
    through: roomsVisited > 1,
    roomsVisited,
    cleared,
    deaths,
    loss,
    kits,
    reviveCost,
    recovery,
  }
}

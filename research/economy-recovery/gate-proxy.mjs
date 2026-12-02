import * as g from './.cache/D/research/economy/engine.mjs'
import { fixture, give } from './.cache/research/survival-balance/stress.mjs'
import assert from 'node:assert/strict'
export const provenance = {
  kind: 'temporary-gate-and-routing',
  combat: '60ed82edb45bb600bcc0ef98036732adc8019e34',
  contract: 'cdaa2df2bf8b00faad272a4be81c3f4908392cd7',
}
const baseStates = new Map()
function workload(s) {
  const rates = { food: 0, power: 0, water: 0 }
  for (const r of s.rooms) {
    const k = g.ROOM_TYPES[r.kind].resource
    if (k) rates[k] += (60 * g.output(r)) / g.roomSeconds(s, r)
  }
  return rates
}
function setup(n, slots, weapon, medical) {
  const key = [n, slots, weapon, medical].join('/')
  if (!baseStates.has(key)) {
    const s = fixture(n, medical !== 'none')
    give(s, s.residents.at(-1), 'workGloves')
    const producers = s.rooms.filter((r) => g.ROOM_TYPES[r.kind].resource)
    // First six workers fill the standard two jobs in each starting producer.
    for (let i = 0; i < 6; i++) {
      const kind = ['power', 'diner', 'water'][i % 3],
        room = producers.find((r) => r.kind === kind)
      assert.ok(
        g.perform(s, {
          type: 'assign',
          roomId: room.id,
          residentId: s.residents[i].id,
        }).ok,
      )
    }
    const before = workload(s)
    for (const p of s.residents.slice(0, slots)) {
      give(s, p, weapon)
      assert.ok(
        g.perform(s, { type: 'assign', roomId: null, residentId: p.id }).ok,
      )
    }
    const after = workload(s)
    const cost = Object.fromEntries(
      Object.keys(after).map((k) => [k, before[k] - after[k]]),
    )
    const bay = s.rooms.find((r) => r.kind === 'medbay')
    if (bay) {
      s.medical.kits = medical === 'stocked' ? 4 : 0
      assert.ok(
        g.perform(s, {
          type: 'assign',
          residentId: s.residents.at(-1).id,
          roomId: bay.id,
        }).ok,
      )
    }
    g.decodeSave(g.encodeSave(s))
    baseStates.set(key, { s, cost })
  }
  return baseStates.get(key)
}
export function run({
  population: n,
  slots,
  durability,
  weapon,
  medical,
  reaction,
  seed,
}) {
  const base = setup(n, slots, weapon, medical),
    s = structuredClone(base.s)
  const guards = s.residents.slice(0, slots),
    reserve = s.residents.slice(slots, slots + 2)
  s.seed = seed
  const enemies = Array.from({ length: 4 }, (_, i) => ({
    id: 'proxy' + i,
    kind: 'glowMoth',
    hp: 24,
  }))
  const breach = 30 + Math.ceil(durability / 10) * 2
  let fight = 0,
    through = false
  while (enemies.length && fight < 120) {
    const posted = breach + fight >= reaction ? guards : guards.slice(0, 2)
    const defenders = through
      ? [...reserve, ...posted.filter((p) => p.hp > 0).slice(0, 1)]
      : posted
    g.resolveCombatRound(s, defenders, enemies)
    fight += 2
    if (fight === 8 && enemies.length) through = true
  }
  const deaths = s.residents.filter((p) => p.hp === 0).length
  const loss = s.residents.reduce((sum, p) => sum + g.maxHP(p) - p.hp, 0)
  const before = s.resources.credits
  for (const p of s.residents)
    if (p.hp === 0) g.perform(s, { type: 'revive', residentId: p.id })
  const reviveCost = before - s.resources.credits
  let kits = 0,
    recovery = null
  const bay = s.rooms.find((r) => r.kind === 'medbay')
  for (let t = 0; t <= 180; t += 15) {
    if (bay && bay.progress >= 1)
      g.perform(s, { type: 'collect', roomId: bay.id })
    for (const p of s.residents)
      if (
        p.hp > 0 &&
        p.hp < Math.floor(0.8 * g.maxHP(p)) &&
        g.perform(s, { type: 'heal', residentId: p.id, expectedHp: p.hp }).ok
      )
        kits++
    if (s.residents.every((p) => p.hp >= Math.floor(0.8 * g.maxHP(p)))) {
      recovery = t
      break
    }
    if (t < 180) g.advance(s, s.lastTick + 15000, true)
  }
  return {
    breach,
    fight,
    through,
    cleared: !enemies.length,
    deaths,
    loss,
    kits,
    reviveCost,
    recovery,
    workPerMinute: base.cost,
  }
}

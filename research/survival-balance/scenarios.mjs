import * as g from './.cache/32/research/economy/engine.mjs'
import * as old from './.cache/31/research/economy/engine.mjs'
import { fixture, give, build } from './stress.mjs'
import { Audit, award } from './audit.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const pass = (r) => {
  assert.ok(r.ok, r.message)
  return r
}
const act = (s, a) => pass(g.perform(s, a))
const room = (s, k) => s.rooms.find((r) => r.kind === k)
function full(g) {
  const s = g.createGame(2 ** 40 + 731),
    trace = []
  const first = room(s, 'power')
  const second = pass(
    g.perform(s, { type: 'build', kind: 'power', x: 3, y: 1 }),
  ).roomId
  pass(
    g.perform(s, {
      type: 'assign',
      residentId: s.residents.at(-1).id,
      roomId: second,
    }),
  )
  for (let i = 0; i < 30 && trace.filter((x) => x.zero).length < 3; i++) {
    g.advance(s, s.lastTick + 120000, true)
    for (const id of [first.id, second]) {
      const r = s.rooms.find((r) => r.id === id)
      const stock = s.resources.power,
        wallet = s.resources.credits,
        result = g.perform(s, { type: 'collect', roomId: id })
      if (!result.ok) continue
      const duplicate = g.perform(s, { type: 'collect', roomId: id })
      assert.ok(!duplicate.ok)
      trace.push({
        elapsed: (s.lastTick - s.started) / 1000,
        id,
        stock,
        after: s.resources.power,
        cap: g.capacity(s).power,
        credits: s.resources.credits - wallet,
        zero: s.resources.power === stock,
        message: result.message,
      })
    }
  }
  assert.ok(
    trace.filter((x) => x.zero && x.credits > 0 && x.stock === x.cap).length >=
      3,
  )
  return trace
}
const full31 = full(old),
  full32 = full(g)
const migrated = g.decodeSave(old.encodeSave(old.createGame(731)))
assert.equal(migrated.version, 5)
assert.equal(migrated.medical.kits, 0)
assert.deepEqual(migrated.items, old.createGame(731).items)
function escape() {
  const s = fixture(8)
  s.resources.credits = 0
  for (const p of s.residents) g.defeatResident(s, p)
  const reasons = {}
  for (const a of [
    { type: 'recruit' },
    { type: 'revive', residentId: s.residents[0].id },
    ...s.rooms.flatMap((r) =>
      ['rush', 'collect', 'demolish'].map((type) => ({ type, roomId: r.id })),
    ),
  ]) {
    const trial = structuredClone(s),
      result = g.perform(trial, a)
    reasons[JSON.stringify(a)] = result.message
    assert.ok(!result.ok)
  }
  g.advance(s, s.lastTick + 7 * 864e5, true)
  assert.equal(s.resources.credits, 0)
  assert.equal(s.residents.filter((p) => p.hp > 0).length, 0)
  g.decodeSave(g.encodeSave(s))
  return reasons
}
function snap(s) {
  return {
    alive: s.residents.filter((p) => p.hp > 0).length,
    crew: s.residents.filter((p) => p.roomId && p.hp > 0).length,
    kits: s.medical.kits,
    credits: s.resources.credits,
    food: +s.resources.food.toFixed(2),
    water: +s.resources.water.toFixed(2),
    power: +s.resources.power.toFixed(2),
    infected: s.incidents.filter((i) => i.type === 'infestation').length,
    fires: s.incidents.filter((i) => i.type === 'fire').length,
    weak: s.residents.filter(
      (p) => p.hp > 0 && p.hp < Math.floor(0.8 * g.maxHP(p)),
    ).length,
  }
}
function crisis(label, seed) {
  const n = label === 'multiOffline' ? 18 : 10,
    s = fixture(n, true),
    target = room(s, 'power'),
    crew = s.residents.slice(0, 2)
  give(s, s.residents[2], 'workGloves')
  const mis = label === 'misplaced'
  give(s, mis ? s.residents[3] : crew[0], 'arcCarbine')
  for (const p of crew)
    act(s, { type: 'assign', residentId: p.id, roomId: target.id })
  act(s, {
    type: 'assign',
    residentId: s.residents[2].id,
    roomId: room(s, 'medbay').id,
  })
  s.seed = seed
  if (label === 'principalDead' || label === 'insolvent') {
    g.defeatResident(s, crew[0])
    s.resources.credits = label === 'insolvent' ? 0 : 270
  }
  if (label === 'dry') {
    for (const k of ['food', 'power', 'water']) s.resources[k] = 0
    s.medical.kits = 0
    crew.forEach((p) => (p.hp = 20))
  }
  if (label === 'concurrent') {
    g.ignite(s, room(s, 'water'))
    g.ignite(s, room(s, 'diner'))
  }
  if (label === 'multiOffline') {
    for (const p of crew)
      act(s, { type: 'assign', residentId: p.id, roomId: null })
  }
  pass(g.startInfestation(s, target, 'glowMoth', 2))
  g.decodeSave(g.encodeSave(s))
  const audit = new Audit(g)
  globalThis.audit = audit
  const points = [['fault', snap(s)]]
  if (label === 'multiOffline') {
    g.advance(s, s.lastTick + 5 * 864e5, true)
    points.push(['return', snap(s)])
  }
  const counts = {}
  const play = (a) => {
    const ok = g.perform(s, a).ok
    if (ok) counts[a.type] = (counts[a.type] ?? 0) + 1
    return ok
  }
  for (let day = 1; day <= 7; day++) {
    for (let t = 0; t <= 120; t += 30) {
      for (const r of s.rooms)
        if (r.progress >= 1) play({ type: 'collect', roomId: r.id })
      for (const p of s.residents)
        if (!p.hp) play({ type: 'revive', residentId: p.id })
        else if (p.hp < 0.8 * g.maxHP(p))
          play({ type: 'heal', residentId: p.id, expectedHp: p.hp })
      for (const r of s.rooms.filter((r) =>
        s.incidents.some((i) => i.type === 'infestation' && i.roomId === r.id),
      )) {
        const reserves = s.residents
          .filter((p) => p.hp > 0 && !p.roomId)
          .sort(
            (a, b) => g.weaponDamage(s, b.id).max - g.weaponDamage(s, a.id).max,
          )
        for (const p of reserves.slice(
          0,
          Math.max(0, g.workerCap(r) - g.staff(s, r).length),
        ))
          play({ type: 'assign', residentId: p.id, roomId: r.id })
      }
      for (const r of s.rooms.filter(
        (r) => g.ROOM_TYPES[r.kind].stat && !g.staff(s, r).length,
      )) {
        const p = s.residents.find((p) => p.hp > 0 && !p.roomId)
        if (p) play({ type: 'assign', residentId: p.id, roomId: r.id })
      }
      if (t < 120) g.advance(s, s.lastTick + 30000)
    }
    g.advance(s, s.lastTick + (86400 - 120) * 1000, true)
    points.push(['day' + day, snap(s)])
  }
  delete globalThis.audit
  return { label, seed, points, counts, deaths: audit.stats.deaths }
}
function threshold() {
  const rows = []
  for (const n of [6, 8, 10])
    for (const hp of [79, 80])
      for (const quarters of [false, true]) {
        const s = fixture(n),
          p = s.residents[0]
        p.hp = hp
        if (quarters)
          act(s, {
            type: 'assign',
            residentId: p.id,
            roomId: room(s, 'quarters').id,
          })
        g.advance(s, s.lastTick + 120000, true)
        rows.push({ n, hp, quarters, after: p.hp })
      }
  return rows
}
const recovery = threshold()
assert.ok(recovery.every((r) => (r.hp === 79 ? r.after === 79 : r.after > 80)))
const lock = escape(),
  faults = []
for (const seed of [731, 7331, 41819, 6073, 91909, 10657])
  for (const k of [
    'control',
    'principalDead',
    'insolvent',
    'dry',
    'concurrent',
    'misplaced',
    'multiOffline',
  ])
    faults.push(crisis(k, seed))
for (const mode of ['A', 'B', 'C', 'D', 'E', 'F']) {
  for (const amount of [0, 0.25, 10, 20])
    assert.ok(award(mode, { resources: { credits: 100 } }, amount, 20, 9) >= 0)
}
writeFileSync(
  'results/scenarios.json',
  JSON.stringify({ full31, full32, lock, recovery, faults }, null, 1),
)

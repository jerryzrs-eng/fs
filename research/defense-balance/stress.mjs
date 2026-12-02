import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/model.mjs'
import { fixture, give } from './.cache/fixture.mjs'
import { weapons } from './design.mjs'
const base = {
  n: 18,
  level: 1,
  guards: 2,
  hp: 20,
  kits: 0,
  weapon: weapons[0],
  delay: 75,
  rest: 0,
  overlap: false,
  count: 3,
  clinic: true,
}
const cases = []
function add(o) {
  const x = { ...base, ...o }
  if (!cases.some((y) => JSON.stringify(y) === JSON.stringify(x))) cases.push(x)
}
for (const n of [10, 18, 32, 60, 96]) add({ n })
for (const level of [1, 2, 3])
  for (const guards of [0, 2, level * 2])
    for (const delay of [15, 75, Infinity])
      add({ level, guards, delay: Number.isFinite(delay) ? delay : 10000 })
for (const hp of [10, 50, 100]) add({ hp })
for (const kits of [1, 4]) add({ kits })
for (const weapon of weapons) add({ weapon })
for (const rest of [120, 600]) add({ rest })
add({ overlap: true })
add({ guards: 0, delay: 10000, overlap: true })
for (const level of [1, 2, 3]) add({ level, count: 2 })
add({ clinic: false })
add({ n: 10, clinic: false, weapon: 'none' })
add({ n: 10, clinic: false, weapon: 'none', hp: 100 })
function run(c, seed) {
  const s = fixture(c.n, c.clinic),
    door = s.rooms.find((r) => r.kind === 'entrance'),
    bay = s.rooms.find((r) => r.kind === 'medbay')
  const power = s.rooms.find((r) => r.kind === 'power')
  const post = (p, r) =>
    g.perform(s, { type: 'assign', residentId: p.id, roomId: r.id })
  s.resources.credits = 1470
  s.medical.kits = c.kits
  s.seed = seed
  while (door.level < c.level)
    assert.ok(
      g.perform(s, {
        type: 'upgrade',
        roomId: door.id,
        expectedLevel: door.level,
      }).ok,
    )
  give(s, s.residents.at(-1), 'workGloves')
  // Same six armed residents across tier comparisons. Only initial position varies.
  for (const [i, p] of s.residents.slice(0, 6).entries()) {
    give(s, p, c.weapon)
    p.hp = c.hp
    if (i < c.guards) assert.ok(post(p, door).ok)
  }
  for (const p of s.residents.slice(6, 8)) assert.ok(post(p, power).ok)
  if (bay) assert.ok(post(s.residents.at(-1), bay).ok)
  if (c.overlap) assert.ok(g.startInfestation(s, power, 'shaleMite', 2).ok)
  g.decodeSave(g.encodeSave(s))
  const waves = []
  for (let wave = 1; wave <= 3; wave++) {
    assert.ok(g.startRaid(s, c.count).ok)
    let age = 0,
      breach = null,
      used = 0
    const posted = g.staff(s, door),
      startingGuards = posted.length
    const care = () => {
      if (bay && bay.progress >= 1)
        g.perform(s, { type: 'collect', roomId: bay.id })
      for (const p of s.residents)
        if (
          p.hp > 0 &&
          p.hp < 0.8 * g.maxHP(p) &&
          g.perform(s, { type: 'heal', residentId: p.id, expectedHp: p.hp }).ok
        )
          used++
    }
    while (s.raid.phase !== 'resolved' && age < 600) {
      if (age >= c.delay && (age - c.delay) % 15 === 0) {
        care()
        const room =
          s.raid.phase === 'combat'
            ? s.rooms.find((r) => r.id === s.raid.roomId)
            : door
        for (const p of s.residents.slice(0, 6))
          if (
            p.hp > 0 &&
            p.roomId !== room.id &&
            g.staff(s, room).length < g.workerCap(room)
          )
            post(p, room)
      }
      g.advance(s, s.lastTick + 1000)
      age++
      if (s.raid.phase === 'combat' && breach === null) breach = age
    }
    assert.equal(s.raid.phase, 'resolved')
    const r = s.raid
    waves.push({
      wave,
      startingGuards,
      breach,
      age,
      route: r.visited.map((id) => s.rooms.find((x) => x.id === id).kind),
      outcome: r.outcome,
      deaths: r.deadIds.length,
      allPostedLost: startingGuards > 0 && posted.every((p) => p.hp === 0),
      used,
      postHp: s.residents.slice(0, 6).map((p) => p.hp),
      kits: s.medical.kits,
    })
    if (r.outcome === 'repelled')
      g.perform(s, { type: 'claimRaidReward', raidId: r.id })
    g.advance(s, s.lastTick + 1000)
    if (wave < 3)
      for (let t = 0; t < c.rest; t += 15) {
        g.advance(s, s.lastTick + 15000)
        care()
      }
    waves.at(-1).recoveryKits = used - waves.at(-1).used
  }
  return { c, seed, waves }
}
const rows = cases.flatMap((c) =>
  Array.from({ length: 16 }, (_, k) =>
    run(c, (Math.imul(k + 1, 2654435761) + 731) >>> 0),
  ),
)
writeFileSync('results/stress.json.gz', gzipSync(JSON.stringify(rows)))
console.log(rows.length, 'three-wave sequences')

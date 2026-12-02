import * as reference from './.cache/reference/model.mjs'
import * as g from './.cache/model.mjs'
import { fixture } from './.cache/fixture.mjs'
import { campaign } from './campaign.mjs'
import { seeds, scenarios } from './design.mjs'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const runs = JSON.parse(gunzipSync(readFileSync('results/campaigns.json.gz')))
assert.equal(
  new Set(runs.map((r) => JSON.stringify([r.c, r.seed]))).size,
  scenarios().length * seeds.length,
)
for (const r of runs) {
  for (const p of r.points) {
    const startCash = r.c.n === 6 ? 460 : 1470
    assert.equal(p.stock.credits, startCash + p.income - p.spent)
    assert.equal(p.income, p.awards + p.productionPay)
    assert.ok(p.wins + p.escaped <= p.starts)
    if (r.c.peace) assert.equal(p.starts, 0)
  }
}
for (const index of [0, 14, scenarios().findIndex((c) => c.n === 6)]) {
  const c = scenarios()[index]
  assert.deepEqual(campaign(c, 731, 7), campaign(c, 731, 7, false))
  const archived = runs.find(
    (r) => r.seed === 731 && JSON.stringify(r.c) === JSON.stringify(c),
  )
  assert.deepEqual(
    campaign(c, 731, 7).points,
    archived.points.filter((p) => p.day <= 7),
  )
}
for (const seed of seeds) {
  const s = fixture(18, true)
  s.seed = seed
  const twin = reference.decodeSave(g.encodeSave(s))
  for (const [engine, v] of [
    [g, s],
    [reference, twin],
  ])
    assert.ok(engine.startRaid(v, 3).ok)
  for (let i = 0; i < 1800; i++) {
    const dt = i === 60 ? 3 * 864e5 : 1000
    g.advance(s, s.lastTick + dt, i === 60)
    reference.advance(twin, twin.lastTick + dt, i === 60)
    if (i % 30 === 0) assert.deepEqual(s, twin)
  }
  assert.deepEqual(s, twin)
}
globalThis.tier = true
const tier = fixture(32)
g.startRaid(tier, 2)
assert.throws(() => reference.decodeSave(g.encodeSave(tier)), /掠夺者生命值/)
console.log(
  'All ledgers, paired seeds, memoization and the unmodified #34 reference agree; existing reader rejects the HP-tier candidate as expected.',
)

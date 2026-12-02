import { readFileSync, writeFileSync } from 'node:fs'
import * as g from './.cache/model.mjs'
import { fixture } from './.cache/fixture.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
// An adapter supplies observed expedition outcomes, never mutates the shelter.
function historical() {
  const [header, ...lines] = readFileSync('.cache/trip-summary.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
  const keys = header.split(',')
  return {
    source: 'prototype PR25 07fa0f2e74d9586942de81ca32fce2ff26070f74',
    rows: lines.map((line) =>
      Object.fromEntries(line.split(',').map((v, i) => [keys[i], Number(v)])),
    ),
  }
}
const adapter = process.argv[2]
  ? await import(pathToFileURL(resolve(process.argv[2])))
  : null
const field = adapter ? await adapter.outcomes() : historical()
assert.ok(field.source && field.rows.length)
for (const r of field.rows)
  for (const key of [
    'stat',
    'weapon',
    'kits',
    'limit',
    'success',
    'kitsPerStart',
    'cashPerStart',
    'itemValuePerStart',
  ])
    assert.ok(Number.isFinite(r[key]), key)
function home(n, minutes, interval, role, away) {
  const s = fixture(n, true)
  const generator = s.rooms.find((r) => r.kind === 'power')
  const worker = s.residents[0]
  assert.ok(
    g.perform(s, {
      type: 'assign',
      roomId: generator.id,
      residentId: worker.id,
    }).ok,
  )
  if (away && role === 'worker')
    assert.ok(
      g.perform(s, { type: 'assign', roomId: null, residentId: worker.id }).ok,
    )
  const start = s.started
  let credits = 0,
    actualPower = 0
  // Equal opening stock and first collection: remove opening full-store advantage.
  const end = minutes * 1.5
  for (let t = Math.min(interval, end); ; t = Math.min(t + interval, end)) {
    g.advance(s, start + t * 60000, true)
    const b = g.perform(s, { type: 'collectBatch', products: ['power'] }).batch
    credits += b.credits
    actualPower += b.received.power
    if (t === end) break
  }
  return { credits, power: actualPower }
}
const exposure = []
for (const n of [10, 96])
  for (const minutes of [60, 120, 240, 480])
    for (const interval of [30, 240, 720])
      for (const role of ['worker', 'idle']) {
        const h = home(n, minutes, interval, role, false),
          away = home(n, minutes, interval, role, true)
        exposure.push({
          n,
          minutes,
          interval,
          role,
          lostCredits: h.credits - away.credits,
          lostPower: h.power - away.power,
        })
      }
writeFileSync(
  process.argv[3] ?? 'results/exploration.json',
  JSON.stringify({ source: field.source, exposure, field: field.rows }) + '\n',
)

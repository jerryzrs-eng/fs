import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/D/research/economy/engine.mjs'
function replay(delay) {
  const s = g.createGame(2 ** 40 + 731)
  const first = s.rooms.find((r) => r.kind === 'power')
  const second = g.perform(s, {
    type: 'build',
    kind: 'power',
    x: 3,
    y: 1,
  }).roomId
  assert.ok(
    g.perform(s, {
      type: 'assign',
      residentId: s.residents.at(-1).id,
      roomId: second,
    }).ok,
  )
  const rows = []
  for (let i = 0; i < 60; i++) {
    const at = s.started + (i + 1) * 120000
    g.advance(s, at, true)
    assert.ok(g.perform(s, { type: 'collect', roomId: first.id }).ok)
    if (delay) g.advance(s, at + 1000, false)
    const prev = { ...s.resources }
    assert.ok(g.perform(s, { type: 'collect', roomId: second }).ok)
    rows.push({
      i,
      power: s.resources.power - prev.power,
      credits: s.resources.credits - prev.credits,
    })
  }
  return rows
}
const immediate = replay(false),
  staggered = replay(true)
assert.ok(staggered.some((r) => r.power > 0 && r.power < 1 && r.credits > 0))
writeFileSync(
  'results/edge.json',
  JSON.stringify({ immediate, staggered }) + '\n',
)

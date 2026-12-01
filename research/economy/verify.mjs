import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { simulate, example, visits } from './engine.mjs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
// Independent, uninstrumented build of the checked-out production model and codec.
const raw = await build({
  stdin: {
    contents: "export * from './src/systems/game';export * from './src/storage/codec'",
    resolveDir: fileURLToPath(new URL('../../', import.meta.url)),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const game = await import(
  'data:text/javascript;base64,' + Buffer.from(raw.outputFiles[0].contents).toString('base64')
)
function replay(c) {
  let final
  const result = simulate(c, undefined, true, (s) => {
    final = structuredClone(s)
  })
  const s = game.createGame(2 ** 40 + c.seed),
    start = s.started
  let index = 0
  for (let day = 1; day <= c.days; day++) {
    const base = start + (day - 1) * 86400000,
      v = visits(c, day)
    for (let i = 0; i < v; i++) {
      const at = base + (v === 1 ? 0 : Math.floor((50400 * i) / (v - 1)) * 1000)
      game.advance(s, at, true)
      for (let sec = 0; sec <= c.minutes * 60; sec += 30) {
        game.advance(s, at + sec * 1000)
        while (
          index < result.actions.length &&
          result.actions[index][0] === (s.lastTick - start) / 1000
        ) {
          const [, action, ok, note] = result.actions[index++],
            answer = game.perform(s, action)
          assert.equal(answer.ok, ok)
          if (!ok) assert.equal(answer.message, note)
        }
      }
    }
    game.advance(s, base + 86400000, true)
  }
  assert.equal(index, result.actions.length)
  assert.deepEqual(s, final)
  assert.deepEqual(game.decodeSave(game.encodeSave(s)), s)
  assert.deepEqual(simulate(c, undefined, false), result)
  for (const p of result.daily) {
    assert.equal(p.ledger.online + p.ledger.offlineWall, p.day * 86400)
    for (const [k, initial] of Object.entries(game.createGame(start).resources)) {
      assert(
        Math.abs(
          p.stock[k] - (initial + p.ledger.cashIn[k] - p.ledger.spend[k] - p.ledger.drained[k]),
        ) < 1e-5,
      )
    }
  }
  return result
}
for (const c of [
  { ...example, days: 1 },
  { ...example, days: 7 },
  { ...example, days: 14, goal: 'training', rhythm: 'low' },
  { ...example, days: 7, goal: 'equipment', future: true },
]) {
  replay(c)
}
const before = simulate(example)
simulate({ ...example, factors: { consumption: 2, offline: 0.5, training: 1.25 } })
assert.deepEqual(simulate(example), before)
assert.throws(() => simulate({ ...example, seed: -1 }))
assert.throws(() => simulate({ ...example, factors: { foo: 2 } }))
for (const id of [
  'base_normal_731',
  'stress_fast-hands_7331',
  'future_field-team_41819',
  'sensitivity_offline-1.25_6073',
  'candidate_combined_731',
]) {
  const { group, name, ...expected } = JSON.parse(
    gunzipSync(readFileSync('results/runs/' + id + '.json.gz')),
  )
  assert.deepEqual(JSON.parse(JSON.stringify(simulate(expected.c))), expected)
}
console.log(
  'PASS · production action replay, full state, schema 4 round-trip, memo parity, time & resource conservation, isolated factors, five stored runs',
)

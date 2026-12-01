import * as clean from './.cache/checks/original/index.mjs'
import * as fix from './.cache/checks/full/index.mjs'
import * as rescue from './.cache/checks/rescue/index.mjs'
import * as bundled from './.cache/32/research/economy/engine.mjs'
import { Audit } from './audit.mjs'
import { fixture } from './stress.mjs'
import assert from 'node:assert/strict'
const doAction = (g, s, a) => {
  const r = g.perform(s, a)
  assert.ok(r.ok, r.message)
  return r
}
for (const seed of [731, 7331, 41819, 6073, 91909, 10657]) {
  const states = []
  for (const g of [clean, bundled]) {
    const s = g.createGame(2 ** 40 + seed),
      r = s.rooms.find((r) => r.kind === 'power')
    if (g === bundled) globalThis.audit = new Audit(g)
    doAction(g, s, { type: 'collect', roomId: r.id })
    g.startInfestation(s, r, 'glowMoth', 2)
    for (const seconds of [29, 97, 3600, 1, 180, 2, 259200])
      g.advance(s, s.lastTick + seconds * 1000, seconds > 180)
    states.push(g.encodeSave(s))
    delete globalThis.audit
  }
  assert.equal(states[0], states[1])
}
for (const space of [0, 0.5, 2, 22]) {
  const original = clean.createGame(731),
    power = original.rooms.find((r) => r.kind === 'power')
  original.resources.power = clean.capacity(original).power - space
  const a = structuredClone(original),
    b = structuredClone(original)
  const r = doAction(fix, a, { type: 'collect', roomId: power.id })
  globalThis.audit = new Audit(bundled, { mode: 'C' })
  doAction(bundled, b, { type: 'collect', roomId: power.id })
  delete globalThis.audit
  assert.deepEqual(a.resources, b.resources)
  assert.deepEqual(a.residents, b.residents)
  assert.equal(r.message.includes('仓库已满'), space === 0)
  assert.equal(a.resources.credits === original.resources.credits, space === 0)
  assert.ok(!fix.perform(a, { type: 'collect', roomId: power.id }).ok)
}
for (const amount of [0, 47, 89, 90, 500]) {
  const s = fixture(8)
  s.resources.credits = amount
  for (const p of s.residents) rescue.defeatResident(s, p)
  const action = (i) => ({ type: 'revive', residentId: s.residents[i].id })
  assert.equal(
    rescue.careStatus(s, s.residents[0].id).reviveCost,
    Math.min(amount, 90),
  )
  doAction(rescue, s, action(0))
  assert.equal(s.resources.credits, Math.max(0, amount - 90))
  assert.ok(!rescue.perform(s, action(0)).ok)
  assert.equal(rescue.perform(s, action(1)).ok, amount >= 180)
  rescue.decodeSave(rescue.encodeSave(s))
}
const spare = fixture(6)
spare.resources.credits = 0
spare.residents.forEach((p) => rescue.defeatResident(spare, p))
assert.ok(
  !rescue.perform(spare, { type: 'revive', residentId: spare.residents[0].id })
    .ok,
)
assert.ok(rescue.perform(spare, { type: 'recruit' }).ok)
console.log(
  'PASS · clean versus instrumented replay, C payout edges, rescue quote/commit, schema 5',
)

// Replay the observer's complete action trace on untouched candidate code.
// Reconstruct the login clock, including windows that did not emit commands.
for (const [rhythm, seed, days] of [
  ['low', 731, 90],
  ['normal', 7331, 90],
  ['high', 41819, 7],
]) {
  const c = {
    rhythm,
    seed,
    days,
    minutes: 2,
    logins: 0,
    clicks: 10,
    goal: 'balanced',
    factors: {},
  }
  let expected
  globalThis.audit = new Audit(bundled, { care: 'armed' })
  const trace = bundled.simulate(
    c,
    undefined,
    true,
    (s) => (expected = bundled.encodeSave(s)),
  )
  delete globalThis.audit
  const s = clean.createGame(2 ** 40 + seed)
  let cursor = 0,
    previousVisits = 0
  for (const d of trace.daily) {
    const visits = d.ledger.visits - previousVisits,
      begin = s.started + (d.day - 1) * 864e5
    previousVisits = d.ledger.visits
    for (let i = 0; i < visits; i++) {
      const at =
        begin +
        (visits === 1 ? 0 : Math.floor((i * 14 * 3600) / (visits - 1)) * 1000)
      clean.advance(s, at, true)
      for (let second = 0; second <= 120; second += 30) {
        if (second) clean.advance(s, at + second * 1000, false)
        while (
          cursor < trace.actions.length &&
          trace.actions[cursor][0] === (s.lastTick - s.started) / 1000
        ) {
          const [, action, ok] = trace.actions[cursor++]
          assert.equal(clean.perform(s, action).ok, ok)
        }
      }
    }
    clean.advance(s, begin + 864e5, true)
  }
  assert.equal(cursor, trace.actions.length)
  assert.equal(clean.encodeSave(s), expected)
}
console.log(
  'PASS · unmodified candidate replayed all player actions and reproduced the checksum of three full runs',
)

const both = await import('./.cache/checks/combined/index.mjs')
const stranded = fixture(8)
stranded.resources.credits = 0
for (const p of stranded.residents) both.defeatResident(stranded, p)
const helper = stranded.residents[0],
  generator = stranded.rooms.find((r) => r.kind === 'power')
doAction(both, stranded, { type: 'revive', residentId: helper.id })
doAction(both, stranded, {
  type: 'assign',
  residentId: helper.id,
  roomId: generator.id,
})
let batches = 0
while (stranded.resources.credits < 90 && batches < 20) {
  both.advance(stranded, stranded.lastTick + 180000, true)
  doAction(both, stranded, { type: 'collect', roomId: generator.id })
  batches++
}
doAction(both, stranded, {
  type: 'revive',
  residentId: stranded.residents[1].id,
})
assert.equal(stranded.residents.filter((p) => p.hp > 0).length, 2)
console.log(
  'PASS · combined fixes restarted production and funded the second revival in',
  batches,
  'batches',
)

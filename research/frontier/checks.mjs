import assert from 'node:assert/strict'
import { F, R } from './model.mjs'
function trip(seed = 17, p = {}, rules = {}) {
  return new F.Trip({ ...F.recruit(), ...p }, { ...F.defaults, ...rules }, seed, 0)
}
const snapshots = (t) => JSON.stringify(t)
for (let seed = 0; seed < 100; seed++) {
  const a = trip(seed),
    b = trip(seed)
  a.advance(10000)
  for (let t = 0; t < 1000; t++) b.advance(1)
  assert.equal(snapshots(a), snapshots(b))
  const c = trip(seed)
  c.advance(37)
  c.recall()
  const bag = snapshots(c.items),
    hp = c.hp
  c.advance(18)
  assert.equal(c.phase, 'back')
  c.advance(1)
  assert.equal(c.phase, 'gate')
  assert.equal(c.hp, hp)
  assert.equal(snapshots(c.items), bag)
  assert(c.claim())
  assert(!c.claim())
}
const d = trip(1, { hp: 1, limit: 480 }, { danger: 1 })
d.advance(480)
assert.equal(d.phase, 'dead')
d.rescue()
d.rescue()
d.advance(60)
assert(d.claim())
assert.equal(d.hp, 1)
assert.equal(d.credits, 0)
const e = trip(1, { limit: 480 }, { danger: 0, bag: 1, find: 1 })
e.advance(480)
assert.equal(e.items.length, 1)
assert(e.outward < 480)
assert(F.dispatchBlock(0, [], [], 3))
assert.equal(F.dispatchBlock(0, [], [], 4), '')
assert(F.dispatchBlock(1439, [0, 1, 2, 3], []))
assert.equal(F.dispatchBlock(1440, [0, 1, 2, 3], []), '')
assert(F.dispatchBlock(0, [], ['out', 'dead', 'gate']))
for (const bridge of [true, false]) {
  const edges = R.graph(bridge)
  for (let i = 0; i < edges.length; i++)
    for (let j = 0; j < edges.length; j++) {
      const p = R.path(edges, i, j)
      assert.equal(p[0], i)
      assert.equal(p.at(-1), j)
      assert(p.slice(1).every((n, k) => edges[p[k]].includes(n)))
    }
  const r = new R.Raid(60, 10, 0, bridge, 0)
  r.support(0)
  r.tick()
  r.tick()
  assert.equal(r.reserve, 6)
  r.tick()
  assert.notEqual(r.reserve, 6)
  r.retreat()
  const at = r.reserve
  for (let t = 3; t < 29; t++) r.tick()
  assert.equal(r.at, 0)
  assert.equal(r.stay, 0)
  for (let t = 0; t < 200; t++) r.tick()
  assert.equal(r.reserve, at)
  assert(r.done)
  assert(r.visited.size > 1)
  assert(r.log.some((s) => s.includes('上层电梯')))
  assert(r.log.some((s) => s.includes('下层电梯') || s.includes('侧梯')))
}
assert(!R.eligible(6, 6, true, true, false))
assert(!R.eligible(20, 3, true, true, false))
assert(!R.eligible(20, 6, true, false, false))
assert(!R.eligible(20, 6, false, true, false))
assert(!R.eligible(20, 6, true, true, true))
assert(R.cooldown(0, true) >= 5400)
console.log(
  'Deterministic clock, payout, rescue, capacity, gates, graph, movement and recovery checks passed.',
)

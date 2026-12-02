import assert from 'node:assert/strict'
import * as g from './.cache/D/research/economy/engine.mjs'
const s = g.createGame(1800000000731)
const roomId = g.perform(s, {
  type: 'build',
  kind: 'strengthRoom',
  x: 3,
  y: 0,
}).roomId
const p = s.residents[0],
  room = s.rooms.find((r) => r.id === roomId)
p.stats.S = 10
assert.ok(g.perform(s, { type: 'assign', residentId: p.id, roomId }).ok)
assert.ok(g.startInfestation(s, room, 'shaleMite', 1).ok)
globalThis.observer = { batchReady: () => false }
const held = new Set(
  s.residents
    .filter((p) =>
      s.incidents.some(
        (i) => i.type === 'infestation' && i.roomId === p.roomId,
      ),
    )
    .map((p) => p.id),
)
g.decide(
  s,
  { goal: 'balanced' },
  (a) => g.perform(s, a).ok,
  false,
  () => {},
  held,
)
assert.equal(p.roomId, roomId)
g.advance(s, s.lastTick + 2000, true)
assert.ok(g.perform(s, { type: 'assign', residentId: p.id, roomId: null }).ok)
assert.equal(p.roomId, null)
console.log('交战训练岗没有被民用轮换调走；正式撤退动作仍合法。')

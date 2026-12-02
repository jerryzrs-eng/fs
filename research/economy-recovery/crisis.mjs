import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const rows = []
for (const mode of 'ABCDE')
  for (const seed of [731, 7331, 41819, 6073, 91909, 10657]) {
    const g = await import(
      './.cache/' + (mode === 'E' ? 'D' : mode) + '/research/economy/engine.mjs'
    )
    const s = g.createGame(1800000000000 + seed)
    // Inject the failure only into the labelled initial fixture; round-trip before play.
    while (s.residents.length < 8) s.residents.push(g.makeResident(s))
    s.peakPopulation = 8
    s.resources.credits = 0
    for (const p of s.residents) g.defeatResident(s, p)
    for (const r of s.rooms) r.progress = 0
    const state = g.decodeSave(g.encodeSave(s))
    const [worker, second] = state.residents
    const room = state.rooms.find((r) => r.kind === 'power')
    g.advance(state, state.lastTick + 7 * 86400000, true)
    assert.equal(g.perform(state, { type: 'recruit' }).ok, false)
    assert.equal(
      g.perform(state, { type: 'revive', residentId: worker.id }).ok,
      false,
    )
    let batches = 0,
      cost = 0
    if (mode === 'E') {
      assert.ok(
        g.perform(state, { type: 'emergencyRescue', residentId: worker.id }).ok,
      )
      assert.equal(
        g.perform(state, { type: 'emergencyRescue', residentId: second.id }).ok,
        false,
      )
      assert.ok(
        g.perform(state, {
          type: 'assign',
          residentId: worker.id,
          roomId: room.id,
        }).ok,
      )
      while (state.resources.credits < 90 && batches < 25) {
        g.advance(state, state.lastTick + 180000, true)
        assert.ok(
          g.perform(state, { type: 'collectBatch', products: ['power'] }).ok,
        )
        batches++
      }
      const prior = state.resources.credits
      assert.ok(g.perform(state, { type: 'revive', residentId: second.id }).ok)
      cost = prior - state.resources.credits
    }
    rows.push({
      mode,
      seed,
      living: state.residents.filter((p) => p.hp > 0).length,
      batches,
      regularCost: cost,
      wallet: state.resources.credits,
    })
  }
writeFileSync('results/crisis.json', JSON.stringify(rows, null, 2) + '\n')

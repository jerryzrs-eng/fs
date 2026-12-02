import * as g from './.cache/model.mjs'
import { reward, seeds } from './design.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const rows = []
for (const mode of 'ABCDE')
  for (const seed of seeds)
    for (const delay of [0, 1]) {
      globalThis.payRule = (a, o, p) => reward(mode, a, o, p)
      const s = g.createGame(2 ** 40 + seed),
        first = s.rooms.find((r) => r.kind === 'power')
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
      for (let i = 0; i < 60; i++) {
        const at = s.started + (i + 1) * 120000
        g.advance(s, at, true)
        assert.ok(g.perform(s, { type: 'collect', roomId: first.id }).ok)
        if (delay) g.advance(s, at + 1000)
        const before = { ...s.resources }
        assert.ok(g.perform(s, { type: 'collect', roomId: second }).ok)
        rows.push({
          mode,
          seed,
          delay,
          i,
          amount: s.resources.power - before.power,
          credits: s.resources.credits - before.credits,
        })
      }
    }
writeFileSync('results/edge.json', JSON.stringify(rows) + '\n')

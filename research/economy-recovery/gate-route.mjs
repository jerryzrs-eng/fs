import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/34/engine.mjs'
import { encodeSave } from './.cache/D/research/economy/engine.mjs'
import { fixture, give } from './.cache/research/survival-balance/stress.mjs'
import { provenance } from './gate-real.mjs'
const rows = []
for (const support of [false, true])
  for (const population of [6, 18, 96])
    for (let i = 1; i <= 16; i++) {
      const source = fixture(population)
      give(source, source.residents.at(-1), 'workGloves')
      give(source, source.residents[0], 'arcCarbine')
      const s = g.decodeSave(encodeSave(source)),
        seed = (Math.imul(i, 2654435761) + 731) >>> 0
      s.seed = seed
      assert.ok(g.startRaid(s, 3).ok)
      let seconds = 0,
        arrived = false
      while (s.raid.phase !== 'resolved' && seconds < 480) {
        if (
          support &&
          !arrived &&
          s.raid.phase === 'combat' &&
          s.raid.visited.length >= 2
        ) {
          assert.ok(
            g.perform(s, {
              type: 'assign',
              residentId: s.residents[0].id,
              roomId: s.raid.roomId,
            }).ok,
          )
          arrived = true
        }
        g.stepRaid(s)
        seconds++
      }
      assert.equal(s.raid.phase, 'resolved')
      rows.push({
        population,
        seed,
        support,
        seconds,
        outcome: s.raid.outcome,
        moves: s.raid.moves,
        route: s.raid.visited.map(
          (id) => s.rooms.find((r) => r.id === id).kind,
        ),
        deaths: s.raid.deadIds.length,
      })
    }
writeFileSync(
  'results/gate-route.json',
  JSON.stringify({ provenance, rows }) + '\n',
)

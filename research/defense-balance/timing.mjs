import * as g from './.cache/model.mjs'
import { fixture, give } from './.cache/fixture.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
// Keep exactly two armed guards and limit intervention to a single treatment window.
const rows = []
for (const level of [1, 2, 3])
  for (const react of [0, 45, 55, 10000])
    for (let k = 1; k <= 32; k++) {
      const s = fixture(18, true),
        door = s.rooms.find((r) => r.kind === 'entrance')
      s.resources.credits = 1470
      s.medical.kits = 2
      while (door.level < level)
        assert.ok(
          g.perform(s, {
            type: 'upgrade',
            roomId: door.id,
            expectedLevel: door.level,
          }).ok,
        )
      give(s, s.residents.at(-1), 'workGloves')
      const guards = s.residents.slice(0, 2)
      for (const p of guards) {
        p.hp = 10
        give(s, p, 'signalPistol')
        assert.ok(
          g.perform(s, { type: 'assign', residentId: p.id, roomId: door.id })
            .ok,
        )
      }
      const seed = (Math.imul(k, 2654435761) + 731) >>> 0
      s.seed = seed
      assert.ok(g.startRaid(s, 2).ok)
      let age = 0,
        breach = null,
        kits = 0
      while (s.raid.phase !== 'resolved' && age < 480) {
        if (age === react)
          for (const p of guards)
            if (
              g.perform(s, { type: 'heal', residentId: p.id, expectedHp: p.hp })
                .ok
            )
              kits++
        g.advance(s, s.lastTick + 1000)
        age++
        if (breach === null && s.raid.phase === 'combat') breach = age
      }
      assert.equal(s.raid.phase, 'resolved')
      rows.push({
        level,
        react,
        seed,
        kits,
        breach,
        age,
        loss: guards.filter((p) => p.hp === 0).length,
        win: s.raid.outcome === 'repelled',
      })
    }
writeFileSync('results/timing.json', JSON.stringify(rows) + '\n')

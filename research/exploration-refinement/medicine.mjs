import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/candidate.mjs'
import { fixture } from './.cache/candidate-fixtures.mjs'
// One otherwise identical worker, one installed clinic, equal stocks and login times.
const rows = []
for (const cadence of [30, 240, 720])
  for (const intelligence of [2, 8]) {
    function run(kind) {
      const s = fixture(10, true),
        p = s.residents[0]
      p.stats.I = intelligence
      p.stats.S = 2
      p.stats.L = 2
      const room = s.rooms.find((r) => r.kind === kind)
      assert.ok(g.perform(s, { type: 'assign', residentId: p.id, roomId: room.id }).ok)
      const origin = s.lastTick,
        wallet = s.resources.credits
      let power = 0,
        kits = 0
      for (let t = Math.min(180, cadence); ; t = Math.min(180, t + cadence)) {
        g.advance(s, origin + t * 60000, true)
        if (
          room.progress >= 1 &&
          (kind === 'medbay'
            ? s.medical.kits < g.medicalStorage(s).capacity
            : s.resources.power < g.capacity(s).power)
        ) {
          const prior = s.resources.power,
            stock = s.medical.kits
          assert.ok(g.perform(s, { type: 'collect', roomId: room.id }).ok)
          kits += s.medical.kits - stock
          power += s.resources.power - prior
        }
        if (t === 180) break
      }
      return { cash: s.resources.credits - wallet, power, kits }
    }
    const generator = run('power'),
      clinic = run('medbay')
    rows.push({
      cadence,
      intelligence,
      generator,
      clinic,
      marginalCashPerKit: clinic.kits ? (generator.cash - clinic.cash) / clinic.kits : null,
      marginalPowerPerKit: clinic.kits ? (generator.power - clinic.power) / clinic.kits : null,
    })
  }
writeFileSync(new URL('results/medicine.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
console.log(rows)

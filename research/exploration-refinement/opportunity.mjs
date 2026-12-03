import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import * as g from './.cache/candidate.mjs'
import { fixture, give, build } from './.cache/candidate-fixtures.mjs'
const reference = JSON.parse(readFileSync(new URL('.cache/home36.json', import.meta.url)))
const rows = []
for (const n of [10, 96])
  for (const hours of [1, 2, 3, 4, 8])
    for (const interval of [30, 240, 720])
      for (const role of ['worker', 'idle'])
        for (const seed of [731, 7331, 41819, 6073]) {
          const initial = fixture(n, true)
          build(initial, 'storageRoom')
          const power = initial.rooms.find((r) => r.kind === 'power')
          const person = initial.residents[0]
          const worker = role === 'worker' ? person : initial.residents[1]
          worker.stats = { ...person.stats }
          worker.level = person.level
          worker.hp = person.hp
          assert.ok(g.perform(initial, { type: 'assign', residentId: worker.id, roomId: power.id }).ok)
          give(initial, person, 'signalPistol')
          initial.medical.kits = 2
          initial.seed = seed
          function collect(s) {
            const stock = s.resources.power,
              cash = s.resources.credits
            if (power && s.rooms.find((r) => r.id === power.id).progress >= 1 && stock < g.capacity(s).power)
              assert.ok(g.perform(s, { type: 'collect', roomId: power.id }).ok)
            return [s.resources.credits - cash, s.resources.power - stock]
          }
          function trial(away) {
            let s = g.decodeSave(g.encodeSave(initial))
            if (away)
              assert.ok(
                g.perform(s, {
                  type: 'dispatchExpedition',
                  residentId: person.id,
                  kits: 2,
                  durationSeconds: (hours === 3 ? 4 : hours) * 3600,
                }).ok
              )
            let credits = 0,
              energy = 0
            const end = hours * 90
            for (let t = Math.min(interval, end); ; t = Math.min(t + interval, end)) {
              const recallAt = s.started + 3 * 3600_000
              if (hours === 3 && s.lastTick < recallAt && s.started + t * 60000 >= recallAt) {
                g.advance(s, recallAt, true)
                if (away) g.perform(s, { type: 'recallExpedition', tripId: s.expeditions[0].id })
              }
              g.advance(s, s.started + t * 60000, true)
              const [cash, elec] = collect(s)
              credits += cash
              energy += elec
              if (t === end) break
            }
            if (away) {
              const before = s.resources.credits
              g.advance(s, s.lastTick + 86400_000, true)
              const trip = s.expeditions[0],
                remainingKits = trip.kits
              const lost = trip.phase === 'dead'
              if (lost) {
                assert.ok(g.perform(s, { type: 'recoverExpedition', tripId: trip.id }).ok)
                g.advance(s, s.lastTick + g.EXPLORATION.recoverySeconds * 1000, true)
              }
              const count = s.items.length
              g.perform(s, { type: 'claimExpedition', tripId: trip.id })
              const catalog = s.items.slice(count).reduce((sum, i) => sum + g.ITEM_TYPES[i.kind].price, 0)
              const gross = s.resources.credits - before
              let revive = 0
              if (lost) {
                assert.ok(g.perform(s, { type: 'revive', residentId: person.id }).ok)
                revive = before + gross - s.resources.credits
              }
              return { credits, energy, gross, revive, kits: 2 - remainingKits, catalog }
            }
            return { credits, energy }
          }
          const home = trial(false),
            field = trial(true),
            lostCredits = home.credits - field.credits
          const previous = reference.find(
            (r) => r.n === n && r.minutes === hours * 60 && r.interval === interval && r.role === role
          )
          rows.push({
            n,
            hours,
            interval,
            role,
            seed,
            lostCredits,
            lostPower: home.energy - field.energy,
            referenceCash: previous?.lostCredits ?? null,
            referencePower: previous?.lostPower ?? null,
            gross: field.gross,
            fees: g.EXPLORATION.cost,
            kits: field.kits,
            revive: field.revive,
            catalog: field.catalog,
            netCash: field.gross - g.EXPLORATION.cost - field.revive - lostCredits,
          })
        }
writeFileSync(new URL('results/opportunity.json', import.meta.url), JSON.stringify(rows) + '\n')
console.log(rows.length, 'paired power trials')

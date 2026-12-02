import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Audit } from './.cache/research/survival-balance/audit.mjs'

const records = []
for (const mode of ['A', 'B', 'C', 'D', 'E']) {
  const g = await import(
    './.cache/' + (mode === 'E' ? 'D' : mode) + '/research/economy/engine.mjs'
  )
  const guard = new Audit(g, { care: 'armed' })
  for (const rhythm of ['low', 'normal', 'high'])
    for (const seed of [731, 7331, 41819, 6073, 91909, 10657]) {
      const stats = {
        batches: 0,
        zero: 0,
        partial: 0,
        tiny: 0,
        tinyPay: 0,
        zeroPay: 0,
        productivePay: 0,
        kitsUsed: 0,
        deaths: 0,
        revives: 0,
        rescues: 0,
        strandedWindows: 0,
        actions: 0,
      }
      const quotes = {},
        days = {},
        attempts = {}
      const observed = {
        held: (s) =>
          new Set(
            s.residents
              .filter((p) =>
                s.incidents.some(
                  (i) => i.type === 'infestation' && i.roomId === p.roomId,
                ),
              )
              .map((p) => p.id),
          ),
        batchReady: (s) => g.previewBatch(s).rooms.length > 0,
        window(s, act, second) {
          const living = s.residents.some((p) => p.hp > 0)
          if (
            !living &&
            s.residents.length >= g.populationCap(s) &&
            s.resources.credits < g.RULES.medical.reviveCost
          ) {
            stats.strandedWindows++
            if (mode === 'E') {
              const p = s.residents.find(
                (p) => g.emergencyRescueStatus(s, p.id).eligible,
              )
              if (p)
                act(
                  { type: 'emergencyRescue', residentId: p.id },
                  '首人紧急救援',
                )
            }
          }
          for (const n of [390, 990, 1290])
            if (s.resources.credits >= n && quotes[n] === undefined)
              quotes[n] = (s.lastTick - s.started) / 864e5
          guard.defend(s, act, second)
        },
        action(s, a, r, before, oldKits) {
          stats.actions++
          attempts[a.type] = (attempts[a.type] ?? 0) + 1
          if (!r.ok) return
          if (a.type === 'revive') stats.revives++
          if (a.type === 'emergencyRescue') stats.rescues++
          if (a.type === 'heal') stats.kitsUsed++
          const record = (roomId, amount, credits) => {
            stats.batches++
            if (amount === 0) {
              stats.zero++
              stats.zeroPay += credits
            } else {
              stats.productivePay += credits
              if (amount < g.output(s.rooms.find((x) => x.id === roomId)))
                stats.partial++
              if (amount < 1) {
                stats.tiny++
                stats.tinyPay += credits
              }
            }
          }
          if (r.batch)
            for (const row of r.batch.rooms)
              record(row.roomId, row.amount, row.credits)
          else if (a.type === 'collect') {
            const room = s.rooms.find((x) => x.id === a.roomId),
              res = g.ROOM_TYPES[room.kind].resource
            record(
              room.id,
              res ? s.resources[res] - before[res] : s.medical.kits - oldKits,
              s.resources.credits - before.credits,
            )
          }
        },
        day(s, d) {
          if (![1, 7, 30, 90].includes(d)) return
          const dead = s.residents.filter((p) => p.hp === 0).length
          days[d] = {
            ...stats,
            deaths: dead + stats.revives + stats.rescues,
            living: s.residents.length - dead,
            dead,
            kits: s.medical.kits,
            attempts: { ...attempts },
          }
        },
      }
      globalThis.observer = observed
      const c = {
        rhythm,
        goal: 'balanced',
        logins: 0,
        minutes: 2,
        days: 90,
        clicks: 10,
        seed,
        factors: {},
      }
      const run = g.simulate(c, undefined, true, (s) =>
        assert.equal(g.decodeSave(g.encodeSave(s)).version, 5),
      )
      for (const p of run.checkpoints.filter((p) => days[p.day])) {
        const row = {
          mode,
          rhythm,
          seed,
          day: p.day,
          ...days[p.day],
          pop: p.pop,
          credits: p.stock.credits,
          income: p.ledger.cashIn.credits,
          spent: p.ledger.spend.credits,
          short: p.ledger.shortSeconds,
          training: p.counts.claimTraining ?? 0,
          gear: p.gear,
          owned: p.owned,
          reviveCost: p.costs.revive ?? 0,
          rescueCost: p.costs.emergencyRescue ?? 0,
          unlock32: run.milestones[32] ?? null,
          quotes,
        }
        assert.equal(row.credits, 460 + row.income - row.spent)
        assert.equal(row.income, row.zeroPay + row.productivePay)
        records.push(row)
      }
    }
  console.log(mode, 'finished')
}
writeFileSync('results/paired.json.gz', gzipSync(JSON.stringify(records)))

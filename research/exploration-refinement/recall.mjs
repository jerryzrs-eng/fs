// Same four-hour operating window, residents, clocks, and seeds for stay/recall/auto.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as g from './.cache/candidate.mjs'
import { fixture, give, build } from './.cache/candidate-fixtures.mjs'

const rows = []
for (const role of ['idle', 'power', 'diner', 'water'])
  for (const interval of [30, 180]) {
    const state = fixture(10, true)
    build(state, 'storageRoom')
    const scout = state.residents[0]
    for (const stat of 'SPECIAL') scout.stats[stat] = 2
    const rooms = ['power', 'diner', 'water'].map((kind) => state.rooms.find((r) => r.kind === kind))
    for (const [i, r] of rooms.entries()) {
      const worker = r.kind === role ? scout : state.residents[i + 1]
      worker.stats = { ...scout.stats }
      worker.happiness = scout.happiness
      assert.ok(g.perform(state, { type: 'assign', residentId: worker.id, roomId: r.id }).ok)
    }
    const post = state.rooms.find((r) => r.id === scout.roomId)
    for (const profile of ['armed-full', 'unarmed-wounded']) {
      const base = g.decodeSave(g.encodeSave(state)),
        p = base.residents[0]
      if (profile === 'armed-full') give(base, p, 'signalPistol')
      else p.hp = 45
      base.medical.kits = 2
      function run(seed, mode) {
        let s = g.decodeSave(g.encodeSave(base))
        s.seed = seed
        const data = {
          seed,
          role,
          interval,
          profile,
          mode,
          production: 0,
          power: 0,
          food: 0,
          water: 0,
          gross: 0,
          fees: 0,
          kits: 0,
          revive: 0,
          died: 0,
          banked: 0,
          catalog: 0,
          offPostMinutes: 0,
          bagPending: 0,
        }
        const hours = mode === 'auto1' ? 1 : 2
        const id = p.id
        if (mode !== 'home') {
          assert.ok(
            g.perform(s, {
              type: 'dispatchExpedition',
              residentId: id,
              durationSeconds: hours * 3600,
              kits: 2,
            }).ok
          )
          data.fees = g.EXPLORATION.cost
        }
        const recall = mode === 'recall45' ? 45 : mode === 'recall90' ? 90 : 0
        // The radio contact at 45/90 minutes is present in every arm. Collections
        // and manual return-to-post orders are available only at normal visits.
        const checks = new Set([45, 90, 240])
        for (let m = interval; m < 240; m += interval) checks.add(m)
        let eligibleAt = 0,
          wasOut = mode !== 'home'
        for (const minute of [...checks].sort((a, b) => a - b)) {
          g.advance(s, s.started + minute * 60000, true)
          const trip = s.expeditions[0],
            person = s.residents[0]
          if (trip && minute === recall) g.perform(s, { type: 'recallExpedition', tripId: trip.id })
          if (minute % interval !== 0 && minute !== 240) continue
          if (trip?.phase === 'dead') {
            data.died = 1
            assert.ok(g.perform(s, { type: 'recoverExpedition', tripId: trip.id }).ok)
          }
          if (trip?.phase === 'arrived') {
            const before = s.resources.credits,
              n = s.items.length
            data.kits = 2 - trip.kits
            g.perform(s, { type: 'claimExpedition', tripId: trip.id })
            data.gross += s.resources.credits - before
            for (const item of s.items.slice(n)) {
              data.banked++
              data.catalog += g.ITEM_TYPES[item.kind].price
            }
            if (person.hp === 0) {
              const cash = s.resources.credits
              assert.ok(g.perform(s, { type: 'revive', residentId: id }).ok)
              data.revive += cash - s.resources.credits
            }
            if (post) assert.ok(g.perform(s, { type: 'assign', residentId: id, roomId: post.id }).ok)
            if (wasOut) {
              eligibleAt = minute
              wasOut = false
            }
          }
          for (const r of rooms) {
            const room = s.rooms.find((x) => x.id === r.id),
              res = g.ROOM_TYPES[r.kind].resource
            if (room.progress < 1 || s.resources[res] >= g.capacity(s)[res]) continue
            const stock = s.resources[res],
              wallet = s.resources.credits
            assert.ok(g.perform(s, { type: 'collect', roomId: r.id }).ok)
            data.production += s.resources.credits - wallet
            data[res] += s.resources[res] - stock
          }
        }
        data.offPostMinutes = wasOut ? 240 : eligibleAt
        const pending = s.expeditions[0]
        if (pending) {
          data.kits = 2 - pending.kits
          data.bagPending = pending.loot.length
          data.died = Number(!s.residents[0].hp)
        }
        data.cashNet = data.gross - data.fees - data.revive
        // Separately reserve the configured future cost for a body still being transported.
        data.revivalLiability = data.died && !data.revive ? g.RULES.medical.reviveCost : 0
        assert.equal(g.decodeSave(g.encodeSave(s)).version, 7)
        return data
      }
      for (let i = 1; i <= 64; i++) {
        const seed = (Math.imul(i, 2654435761) + 731) >>> 0
        const home = run(seed, 'home')
        for (const mode of ['auto1', 'auto2', 'recall45', 'recall90']) {
          const d = run(seed, mode)
          for (const key of ['production', 'power', 'food', 'water']) d['lost_' + key] = home[key] - d[key]
          d.net = d.cashNet - d.lost_production - d.revivalLiability
          rows.push(d)
        }
      }
    }
  }
writeFileSync(
  new URL('results/recall.jsonl.gz', import.meta.url),
  gzipSync(rows.map((r) => JSON.stringify(r)).join('\n') + '\n', { level: 9 })
)
console.log(rows.length, 'paired job and recall observations')

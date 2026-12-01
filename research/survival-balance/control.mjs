// Isolate same-window reassignment by the inherited civilian workforce policy.
import * as g from './.cache/32/research/economy/engine.mjs'
import { Audit } from './audit.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
class GuardReservation extends Audit {
  held(s) {
    const occupied = new Set(
      s.incidents.filter((i) => i.type === 'infestation').map((i) => i.roomId),
    )
    return new Set(
      s.residents
        .filter((p) => p.hp > 0 && occupied.has(p.roomId))
        .map((p) => p.id),
    )
  }
}
const rows = []
for (const rhythm of ['low', 'normal', 'high'])
  for (const seed of [731, 7331, 41819, 6073, 91909, 10657]) {
    const filename = '32_C_select_armed_' + rhythm + '_' + seed + '.json.gz'
    const ref = JSON.parse(
      gunzipSync(readFileSync('results/campaign/' + filename)),
    )
    const observer = new GuardReservation(g, {
      mode: 'C',
      ux: 'select',
      care: 'armed',
    })
    globalThis.audit = observer
    const r = g.simulate(ref.config, undefined, true, (s) =>
      assert.equal(g.decodeSave(g.encodeSave(s)).version, 5),
    )
    for (const [policy, obs, dec, point] of [
      ['armed', ref.days['90'], ref.decisions, ref.checkpoints.at(-1)],
      ['reserved', observer.days['90'], r.decisions, r.checkpoints.at(-1)],
    ]) {
      rows.push({
        policy,
        rhythm,
        seed,
        gestures: obs.gestures,
        support: dec['支援入侵'] ?? 0,
        assign: obs.byAction.assign ?? 0,
        invasions: obs.starts,
        pending: obs.pending,
        alive: obs.alive,
        deaths: obs.deaths,
        cash: point.stock.credits,
        kits: obs.kitUse,
      })
    }
  }
writeFileSync('results/reservation.json', JSON.stringify(rows, null, 1) + '\n')

// 28-day operating policies. The settlement ledger is an experiment, not a production controller.
import { F, R } from './model.mjs'
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const rows = [
  'policy,seed,days,trips,losses,used,cash,equipValue,missedWorkHours,raids,escapes,injuries,unableMinutes,minFit,endingKits,fees,netExpeditionCash,endingWallet',
]
for (const [policy, stat, w, limit, kits, pop, guards] of [
  ['new', 2, 1, 120, 2, 12, 1],
  ['risky', 2, 1, 480, 5, 12, 0],
  ['trained', 8, 3, 240, 5, 60, 2],
]) {
  for (let seed = 1; seed <= 512; seed++) {
    let starts = 0,
      loss = 0,
      used = 0,
      cash = 0,
      value = 0,
      minutes = 0,
      raids = 0,
      escapes = 0,
      hurt = 0,
      unable = 0,
      minFit = pop
    let wallet = 460,
      stock = 4,
      cd = R.cooldown(seed, false),
      wounds = [],
      away = []
    const departed = []
    for (let t = 0; t < 28 * 1440; t += 15) {
      wounds = wounds.filter((end) => end > t)
      const returned = away.filter((a) => a.end <= t)
      for (const a of returned) {
        stock = Math.min(12, stock + a.meds)
        cash += a.cash
        wallet += a.cash
        value += a.value
      }
      away = away.filter((a) => a.end > t)
      if (t % 360 === 0) {
        stock = Math.min(12, stock + 2)
        wallet += 9
      } // separate clinic assumption, 8/day
      if (
        t % 360 === 0 &&
        stock >= kits &&
        pop - wounds.length - away.length > 4 &&
        !F.dispatchBlock(
          t,
          departed,
          away.map(() => 'out'),
          wallet,
        )
      ) {
        const trip = new F.Trip(
          { ...F.recruit(), attributes: Array(7).fill(stat), weapon: w, meds: kits, limit },
          F.defaults,
          seed,
          starts,
          false,
        )
        trip.advance(1440)
        if (trip.phase === 'dead') {
          loss++
          trip.rescue()
          trip.advance(60)
        }
        trip.claim()
        wallet -= F.rationCost
        stock -= kits
        used += trip.used
        minutes += trip.elapsed
        away.push({
          end: t + trip.elapsed,
          meds: trip.meds,
          cash: trip.credits,
          value: trip.items.reduce((sum, i) => sum + F.value(i), 0),
        })
        departed.push(t)
        starts++
      }
      const fit = pop - away.length - wounds.length
      minFit = Math.min(minFit, fit)
      if (fit < 4) unable += 15
      // Four 15-minute foreground sessions per day. Remaining hours freeze the incident clock.
      if (t % 360 !== 0 || !R.eligible(pop, fit, true, true, false)) continue
      cd -= 900
      if (cd > 0) continue
      const r = new R.Raid(pop, Math.ceil(pop / 6), guards, true, seed + raids * 1009, false)
      r.support(0)
      while (!r.done) r.tick()
      raids++
      if (r.done === '撤走') escapes++
      hurt += r.wounded
      for (let i = 0; i < r.wounded; i++) wounds.push(t + 30)
      cd = R.cooldown(seed + raids * 1009, r.done === '撤走')
    }
    rows.push(
      [
        policy,
        seed,
        28,
        starts,
        loss,
        used,
        cash,
        value,
        (minutes / 60).toFixed(2),
        raids,
        escapes,
        hurt,
        unable,
        minFit,
        stock,
        starts * F.rationCost,
        cash - starts * F.rationCost,
        wallet,
      ].join(','),
    )
  }
}
writeFileSync('results/campaign.csv.gz', gzipSync(rows.join('\n') + '\n'))

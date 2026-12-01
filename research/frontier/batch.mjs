// Run from research/frontier. Shared integer simulation clock and RNG with the browser.
import { writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { F, R } from './model.mjs'
mkdirSync('results', { recursive: true })
const firstTrial = process.argv.includes('--first')
const rules = firstTrial ? { ...F.defaults, find: 0.08 } : F.defaults
const N = 1024
function save(name, header, rows) {
  writeFileSync(
    'results/' + (firstTrial ? 'before-' : '') + name + '.csv.gz',
    gzipSync([header, ...rows].join('\n') + '\n', { level: 9 }),
  )
}
const trips = [],
  raids = []
for (const stat of [2, 5, 8])
  for (const weapon of [1, 2, 3])
    for (const kits of [0, 2, 5])
      for (const limit of [60, 120, 240, 480]) {
        for (let seed = 1; seed <= N; seed++) {
          const t = new F.Trip(
            { ...F.recruit(), attributes: Array(7).fill(stat), weapon, meds: kits, limit },
            rules,
            seed,
            0,
            false,
          )
          t.advance(1440)
          const ok = +t.claim(),
            items = ok ? t.items : [],
            counts = [0, 0, 0]
          items.forEach((i) => counts[i.tier]++)
          trips.push(
            [
              stat,
              weapon,
              kits,
              limit,
              seed,
              ok,
              t.outward,
              t.elapsed,
              t.used,
              ok * t.credits,
              items.reduce((v, i) => v + F.value(i), 0),
              ...counts,
            ].join(','),
          )
        }
      }
save(
  'trips',
  'stat,weapon,kits,limit,seed,ok,outward,elapsed,used,cash,itemValue,common,rare,legendary',
  trips,
)
for (const pop of [6, 12, 30, 60, 90])
  for (const guards of [0, 1, 2])
    for (const aid of [0, 1]) {
      for (let seed = 1; seed <= N; seed++) {
        const growth = Math.min(10, Math.ceil(pop / 6)),
          r = new R.Raid(pop, growth, guards, true, seed, false, firstTrial)
        const active = R.eligible(pop, 6, true, true, false)
        if (active) {
          if (aid) r.support(0)
          while (!r.done && r.seconds < 500) r.tick()
          if (!r.done) throw Error('unbounded raid')
        }
        raids.push(
          [
            pop,
            growth,
            guards,
            aid,
            seed,
            +active,
            +(r.done === '击退'),
            r.seconds,
            r.wounded,
            r.reward,
            +r.drop,
            R.cooldown(seed, r.done === '撤走'),
          ].join(','),
        )
      }
    }
save('raids', 'pop,growth,guards,aid,seed,active,won,seconds,wounded,cash,drop,cooldown', raids)
console.log(trips.length + ' trips, ' + raids.length + ' raid scenarios')

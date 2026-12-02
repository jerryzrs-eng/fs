import { campaign } from './campaign.mjs'
import * as g from './.cache/model.mjs'
import { scenarios, seeds } from './design.mjs'
import { writeFileSync } from 'node:fs'
const rows = []
for (const seed of seeds)
  campaign(
    scenarios().find((c) => c.n === 10 && c.level === 3 && c.guards === 6),
    seed,
    90,
    true,
    (s) => {
      const dead = s.residents.find((p) => !p.hp)
      const row = {
        seed,
        living: s.residents.filter((p) => p.hp > 0).length,
        beds: g.populationCap(s),
        wallet: s.resources.credits,
      }
      if (dead) {
        row.aid = g.emergencyRescueStatus(s, dead.id)
        row.recruit = g.perform(structuredClone(s), { type: 'recruit' })
        row.revive = g.perform(structuredClone(s), {
          type: 'revive',
          residentId: dead.id,
        })
      }
      rows.push(row)
    },
  )
writeFileSync('results/recovery.json', JSON.stringify(rows, null, 2) + '\n')

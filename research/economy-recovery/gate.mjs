import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const adapter = await import(
  process.argv[2]
    ? pathToFileURL(resolve(process.argv[2])).href
    : './gate-proxy.mjs'
)
if (!adapter.provenance?.combat || !adapter.provenance?.kind)
  throw Error('Adapter must declare model SHA and execution mode')
const rows = []
for (const population of [6, 8, 10, 18, 32, 60, 96])
  for (const slots of [2, 4, 6])
    for (const durability of [100, 200, 350])
      for (const weapon of ['signalPistol', 'arcCarbine', 'beaconCaster'])
        for (const medical of population < 10
          ? ['none']
          : ['none', 'empty', 'stocked'])
          for (const reaction of [15, 75])
            for (let k = 1; k <= 16; k++) {
              const input = {
                population,
                slots,
                durability,
                weapon,
                medical,
                reaction,
                seed: (Math.imul(k, 2654435761) + 731) >>> 0,
              }
              if (adapter.supports && !adapter.supports(input)) continue
              rows.push({ ...input, ...(await adapter.run(input)) })
            }
const path = process.argv[3] ?? 'results/gate-proxy.json.gz'
writeFileSync(
  path,
  gzipSync(JSON.stringify({ provenance: adapter.provenance, rows })),
)
console.log(rows.length, 'gate scenarios')

import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
function insert(text, anchor, addition) {
  if (text.split(anchor).length !== 2) throw Error('Source adapter drift: ' + anchor)
  return text.replace(anchor, anchor + addition)
}
// Read-only probes inserted into the private bundle, never into the source checkout.
const plugin = {
  name: 'observation',
  setup(b) {
    b.onLoad({ filter: /src\/systems\/(clock|shared|attributes|game)\.ts$/ }, async ({ path }) => {
      let code = await readFile(path, 'utf8')
      if (path.endsWith('clock.ts'))
        code = insert(
          code,
          'stepIncidents(state, offline)',
          '\n  globalThis.ecoStep?.(state,reserve,offline)',
        )
      else if (path.endsWith('game.ts'))
        code = insert(
          code,
          'state.resources.credits += earned',
          '\n globalThis.ecoPay?.(pay-earned)',
        )
      else if (path.endsWith('attributes.ts')) {
        const formula =
          'return Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat))'
        if (code.split(formula).length !== 2) throw Error('Effective stat adapter drift')
        code = code.replace(
          formula,
          `const memo=globalThis.ecoStats
    if(memo){let row=memo.get(person);if(!row){row={};memo.set(person,row)}
      if(row[stat]!==undefined)return row[stat]
      return row[stat]=${formula.slice('return '.length)}
    }
    ${formula}`,
        )
      } else
        code = insert(
          code,
          'state.log.unshift({ time, text })',
          '\n  globalThis.ecoNote?.(time,text)',
        )
      return { contents: code, loader: 'ts' }
    })
  },
}
const opts = { bundle: true, target: 'es2020', legalComments: 'none', plugins: [plugin] }
await build({
  ...opts,
  entryPoints: ['engine.ts'],
  platform: 'node',
  format: 'esm',
  outfile: 'engine.mjs',
})
const worker = await build({ ...opts, entryPoints: ['worker.ts'], write: false })
await writeFile(
  'worker-source.js',
  'globalThis.economyWorkerSource=' + JSON.stringify(worker.outputFiles[0].text) + ';\n',
)

await build({ entryPoints: ['ui-source.ts'], bundle: true, target: 'es2022', outfile: 'ui.js' })

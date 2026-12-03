// Build the same public model surface for both arms. Historical sources are read-only.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const cache = resolve(root, 'research/exploration-refinement/.cache')
mkdirSync(cache, { recursive: true })
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 32 << 20 })
const show = (rev, path) => git('show', rev + ':' + path).toString()
const base = 'b09c98fdbf21284d3d2a5eea4d8867c3583ca52c'
const audit = '4b71a0a28dd8fad088a348afbed76cbd792c7230'
const lab = '8e58b99cc8f5adb77045995afd5aa03ae9c5fde9'
const defense = 'a81e881a92107ad7b3a680c7f52d203c2e5eca87'
const unified = 'ba01882c61a742f5b7c4f28bee753dbba2997a38'
for (const [tag, path] of [
  ['baseline', resolve(cache, 'baseline')],
  ['candidate', root],
]) {
  if (tag === 'baseline') {
    mkdirSync(path, { recursive: true })
    execFileSync('tar', ['-xf', '-', '-C', path], { input: git('archive', base, 'src') })
  }
  const entry = ['systems/game', 'systems/shared', 'systems/people', 'config/balance', 'storage/codec']
    .map((part) => "export * from './src/" + part + "'")
    .join('\n')
  const common = {
    stdin: { contents: entry, resolveDir: path, loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
  }
  await build({ ...common, outfile: resolve(cache, tag + '.mjs') })
  // Passive instrumentation only in the trip study. The campaign uses the clean bundle.
  await build({
    ...common,
    outfile: resolve(cache, tag + '-observed.mjs'),
    plugins: [
      {
        name: 'read-only-journey-boundaries',
        setup(b) {
          b.onLoad({ filter: /expedition-simulation\.ts$/ }, ({ path }) => {
            const source = readFileSync(path, 'utf8')
            const marker = 'processBoundary(state, trip, fromMs + elapsed * 1000)'
            if (source.split(marker).length !== 2) throw Error('Boundary observation needs review')
            return {
              loader: 'ts',
              contents: source.replace(
                marker,
                '{ const previous = trip.phase; ' +
                  marker +
                  '; globalThis.observeTrip?.(state, trip, previous, fromMs + elapsed * 1000) }'
              ),
            }
          })
        },
      },
    ],
  })
}
// Reuse the published fixture and login calendar, including their original RNG and layout.
const stress = show(audit, 'research/survival-balance/stress.mjs')
const fixture = stress.slice(stress.indexOf('const templates'), stress.indexOf('function trial'))
const config = show(lab, 'research/economy/config.ts')
const calendar = config
  .slice(config.indexOf('export function visits'))
  .replace('c: Config, day: number', 'c, day')
for (const tag of ['baseline', 'candidate'])
  writeFileSync(
    resolve(cache, tag + '-fixtures.mjs'),
    "import * as g from './" + tag + ".mjs'\nimport assert from 'node:assert/strict'\n" + fixture + calendar
  )
const historical = JSON.parse(show(defense, 'research/defense-balance/results/exploration.json'))
writeFileSync(resolve(cache, 'home36.json'), JSON.stringify(historical.exposure))
// Only the recovery compatibility test imports this independently pinned candidate.
await build({
  stdin: {
    contents: show(unified, 'src/systems/emergency.ts'),
    loader: 'ts',
    resolveDir: resolve(root, 'src/systems'),
  },
  outfile: resolve(cache, 'unified-rescue.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
})

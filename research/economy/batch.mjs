import { mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { simulate, example, knobs, candidate } from './engine.mjs'
const dir = fileURLToPath(new URL('results/runs/', import.meta.url))
const seeds = [731, 7331, 41819, 6073, 91909, 10657]
export function plan() {
  const tasks = []
  function add(group, name, params, selection) {
    for (const seed of selection)
      tasks.push({ group, name, c: { ...example, days: 90, ...params, seed } })
  }
  for (const rhythm of ['low', 'normal', 'high']) add('base', rhythm, { rhythm }, seeds)
  for (const goal of ['expansion', 'safety', 'training', 'equipment'])
    add('base', goal, { goal }, seeds)
  add('base', 'low-safe', { rhythm: 'low', goal: 'safety' }, seeds)
  for (const key of Object.keys(knobs))
    for (const f of [0.75, 1.25])
      add('sensitivity', key + '-' + f, { days: 30, factors: { [key]: f } }, seeds.slice(0, 4))
  add('candidate', 'combined', { factors: candidate }, seeds)
  add('diagnostic', 'skip-full', { skipFull: true }, seeds)
  add('diagnostic', 'restore-food', { powerOnlyDays: 7, days: 30 }, seeds)
  add('diagnostic', 'prolonged-shortage', { powerOnlyDays: 30, days: 30 }, seeds)
  for (const logins of [1, 2, 6])
    add('control', 'sessions-' + logins, { logins, minutes: 12 / logins, days: 30 }, seeds)
  add('control', 'no-trainees', { goal: 'training', noTrain: true }, seeds)
  add('control', 'gear-funding', { goal: 'equipment', skipFull: true }, seeds)
  add('control', 'gear-future', { goal: 'equipment', skipFull: true, future: true }, seeds)
  add('stress', 'fast-hands', { clicks: 64 }, seeds)
  add('stress', 'one-click', { clicks: 1, days: 30 }, seeds)
  add('stress', 'recovery', { clicks: 1, days: 30, recoverDay: 15 }, seeds)
  add('future', 'equipped-team', { future: true, goal: 'equipment' }, seeds)
  add('future', 'field-team', { future: true }, seeds)
  const holdout = Array.from({ length: 18 }, (_, i) => 15485863 + i * 7919)
  add('replicate', 'normal', {}, holdout)
  add('replicate', 'combined', { factors: candidate }, holdout)
  add('replicate', 'skip-full', { skipFull: true }, holdout)
  return tasks
}
if (isMainThread) {
  mkdirSync(dir, { recursive: true })
  const group = process.argv[2] || 'all',
    tasks = plan().filter((t) => group === 'all' || t.group === group)
  if (!tasks.length) throw Error('Unknown experiment group')
  let next = 0,
    done = 0
  await Promise.all(
    [0, 1].map(
      () =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), { workerData: true })
          const send = () => {
            if (next < tasks.length) w.postMessage(tasks[next++])
            else {
              w.terminate().then(resolve, reject)
            }
          }
          w.on('message', () => {
            done++
            if (done % 10 === 0 || done === tasks.length) console.log(done + '/' + tasks.length)
            send()
          })
          w.on('error', reject)
          send()
        }),
    ),
  )
} else if (workerData) {
  parentPort.on('message', (t) => {
    const r = simulate(t.c),
      file = dir + t.group + '_' + t.name + '_' + t.c.seed + '.json.gz'
    writeFileSync(
      file + '.tmp',
      gzipSync(JSON.stringify({ group: t.group, name: t.name, ...r }), { level: 6 }),
    )
    renameSync(file + '.tmp', file)
    parentPort.postMessage(true)
  })
}

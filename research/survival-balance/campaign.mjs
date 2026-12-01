import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { Audit, modes, interfaces } from './audit.mjs'
import { fileURLToPath } from 'node:url'
if (isMainThread) process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const seeds = [731, 7331, 41819, 6073, 91909, 10657]
const archive = (rhythm, seed) =>
  JSON.parse(
    gunzipSync(
      readFileSync(
        '.cache/archive/research/economy/results/runs/base_' +
          rhythm +
          '_' +
          seed +
          '.json.gz',
      ),
    ),
  )
const dir = 'results/campaign'
const id = (t) => [t.v, t.mode, t.ux, t.care, t.rhythm, t.seed].join('_')
async function run(t) {
  const g = await import('./.cache/' + t.v + '/research/economy/engine.mjs')
  const ref = archive(t.rhythm, t.seed)
  const audit = new Audit(g, t)
  globalThis.audit = audit
  let codec = true
  const res = g.simulate(ref.c, undefined, true, (s) => {
    try {
      g.decodeSave(g.encodeSave(s))
    } catch (e) {
      codec = String(e)
    }
  })
  if (t.v === 31 && t.mode === 'A' && t.ux === 'manual') {
    assert.deepEqual(res.actions, ref.actions)
    assert.deepEqual(res.daily, ref.daily)
  }
  const result = {
    ...t,
    config: ref.c,
    codec,
    days: audit.days,
    checkpoints: res.checkpoints.filter((d) => [7, 30, 90].includes(d.day)),
    milestones: res.milestones,
    unlocks: res.unlocks,
    durations: audit.visits,
    decisions: res.decisions,
    daily: res.daily.map((x) => [x.day, x.pop, x.stock.credits]),
  }
  writeFileSync(
    dir + '/' + id(t) + '.json.gz',
    gzipSync(JSON.stringify(result)),
  )
}
if (!isMainThread) {
  parentPort.on('message', async (t) => {
    try {
      await run(t)
      parentPort.postMessage({ ok: true })
    } catch (e) {
      parentPort.postMessage({ error: String(e.stack) })
    }
  })
} else {
  mkdirSync(dir, { recursive: true })
  const jobs = []
  const quick = process.argv.includes('--pilot')
  for (const seed of quick ? seeds.slice(0, 1) : seeds) {
    for (const rhythm of ['normal', 'low', 'high']) {
      for (const mode of modes)
        jobs.push({ v: 31, mode, ux: 'manual', care: 'none', rhythm, seed })
      for (const ux of interfaces.slice(1))
        jobs.push({ v: 31, mode: 'A', ux, care: 'none', rhythm, seed })
      for (const [mode, ux] of [
        ['B', 'manual'],
        ['C', 'manual'],
        ['C', 'all'],
        ['A', 'all'],
        ['A', 'select'],
        ['C', 'select'],
      ])
        jobs.push({ v: 32, mode, ux, care: 'armed', rhythm, seed })
      for (const care of ['none', 'care', 'armed'])
        jobs.push({ v: 32, mode: 'A', ux: 'manual', care, rhythm, seed })
    }
  }
  const todo = [...jobs]
  async function consume() {
    const w = new Worker(new URL(import.meta.url))
    try {
      while (todo.length) {
        const t = todo.shift()
        await new Promise((resolve, reject) => {
          const fail = (e) => reject(e)
          w.once('error', fail)
          w.once('message', (m) => {
            w.off('error', fail)
            m.error ? reject(Error(id(t) + ' ' + m.error)) : resolve()
          })
          w.postMessage(t)
        })
      }
    } finally {
      await w.terminate()
    }
  }
  await Promise.all(
    Array.from({ length: Number(process.env.JOBS ?? 2) }, consume),
  )
  console.log('Campaign completed', jobs.length)
}

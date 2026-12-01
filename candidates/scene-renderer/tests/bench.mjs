import { launch, memory, dest, summary } from './harness.mjs'
import { gzipSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.env.LAB_URL ?? 'http://127.0.0.1:3131'
const seconds = Number(process.env.SOAK_SECONDS ?? 180)
const engines = process.argv.slice(2)
const views = [
  [956, 440],
  [740, 360],
  [440, 956],
]
const base = {
  n: 96,
  layout: 'max',
  load: 'mixed',
  motion: 'on',
  camera: 'fast',
  dpr: 2,
  mode: 'D',
  adaptive: true,
}
function matrix() {
  const cases = []
  for (const mode of ['A', 'B', 'C', 'D'])
    for (const camera of ['manual', 'fast'])
      for (const dpr of [1, 2, 3]) cases.push({ view: 0, opts: { mode, camera, dpr }, group: 'architecture' })
  for (const view of [1, 2])
    for (const dpr of [1, 2, 3]) cases.push({ view, opts: { dpr }, group: 'viewport' })
  for (const [i, n] of [8, 16, 32, 64, 96].entries())
    cases.push({
      view: 1,
      opts: {
        layout: ['small', 'small', 'medium', 'large', 'dense'][i],
        n,
        load: ['normal', 'training', 'travel', 'fire', 'combat'][i],
      },
      group: 'scale',
    })
  for (const motion of ['on', 'off', 'system'])
    cases.push({ view: 2, opts: { motion, load: 'wardrobe' }, group: 'reduced-motion' })
  for (const adaptive of [true, false])
    cases.push({ view: 0, opts: { adaptive, load: 'construction' }, group: 'governor' })
  for (const mode of ['A', 'B', 'C', 'D'])
    cases.push({ view: 0, opts: { mode, camera: 'manual', zoom: 0.15, dpr: 2 }, group: 'all-visible' })
  for (const dpr of [1, 3])
    cases.push({ view: 0, opts: { mode: 'D', camera: 'manual', zoom: 0.15, dpr }, group: 'all-visible' })
  for (const zoom of [0.55, 1.1]) cases.push({ view: 0, opts: { zoom, camera: 'manual' }, group: 'lod' })
  return cases
}
for (const engine of engines.length ? engines : ['chromium', 'webkit']) {
  const { browser, pid, server } = await launch(engine)
  const log = {
    engine,
    version: browser.version(),
    platform: process.platform,
    columns: null,
    cases: [],
    errors: [],
    soak: [],
    lifecycle: {},
    started: new Date().toISOString(),
  }
  const persist = () =>
    writeFile(new URL(engine + '.json.gz', dest), gzipSync(JSON.stringify(log), { level: 6 }))
  try {
    const ctx = await browser.newContext({
      viewport: { width: 956, height: 440 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => log.errors.push(e.message))
    p.on('crash', () => log.errors.push('page crashed'))
    await p.goto(url + '/?bench')
    await p.waitForFunction(() => window.shelterLab?.lastRow)
    log.coldMs = await p.evaluate(() => performance.now())
    log.columns = await p.evaluate(async () => (await import('./stage.js')).columns)
    for (const { view, opts, group } of matrix()) {
      const [width, height] = views[view],
        options = { ...base, ...opts }
      try {
        await p.setViewportSize({ width, height })
        const data = await p.evaluate(async (o) => {
          const s = window.shelterLab
          s.fixedStep = 1000 / 60
          s.configure(o)
          await s.measure(14)
          const rows = await s.measure(100)
          return { rows, backing: [s.canvas.width, s.canvas.height], css: [s.w, s.h], dpr: devicePixelRatio }
        }, options)
        assert.deepEqual(data.css, [Math.max(width, height), Math.min(width, height)])
        assert.deepEqual(
          data.backing,
          data.css.map((n) => n * options.dpr),
        )
        log.cases.push({
          group,
          view: [width, height],
          options,
          ...data,
          summary: summary(data.rows.map((r) => r[0])),
          pssMiB: await memory(pid),
        })
      } catch (e) {
        log.errors.push({ view, options, error: String(e) })
        break
      }
      await persist()
    }
    console.log(engine, 'shorts', log.cases.length, 'failures', log.errors)
    await p.setViewportSize({ width: 956, height: 440 })
    await p.evaluate((o) => {
      const s = window.shelterLab
      s.fixedStep = null
      s.configure(o)
    }, base)
    let start = Date.now(),
      sample = 0
    while (Date.now() - start < seconds * 1000) {
      // Capture continuously until the timer fires inside the engine. Every rendered interval survives export.
      const dpr = [2, 3, 1][sample % 3]
      const data = await p.evaluate(
        async ({ dpr, ms }) => {
          const s = window.shelterLab
          s.quality(dpr)
          const chunks = [],
            from = performance.now()
          while (performance.now() - from < ms) chunks.push(...(await s.measure(20)))
          return { rows: chunks, changes: s.changes.slice(), pixels: s.pool.pixels + s.poses.pixels }
        },
        { dpr, ms: Math.max(500, Math.min(14500, seconds * 1000 + start - Date.now())) },
      )
      log.soak.push({ elapsed: (Date.now() - start) / 1000, dpr, ...data, pssMiB: await memory(pid) })
      sample++
      await persist()
    }
    // Record native tab visibility where available. Test deterministic lifecycle handler separately.
    await p.evaluate(() => {
      window.visibilityLog = []
      document.addEventListener('visibilitychange', () =>
        visibilityLog.push([document.visibilityState, performance.now()]),
      )
    })
    const other = await ctx.newPage()
    await other.goto('about:blank')
    await other.bringToFront()
    await other.waitForTimeout(700)
    await p.bringToFront()
    await other.close()
    log.lifecycle.visibility = await p.evaluate(() => ({
      state: document.visibilityState,
      events: window.visibilityLog,
    }))
    if (engine === 'chromium') {
      const cdp = await ctx.newCDPSession(p)
      try {
        await cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
        await new Promise((r) => setTimeout(r, 650))
        await cdp.send('Page.setWebLifecycleState', { state: 'active' })
        log.lifecycle.cdp = 'frozen → active acknowledged'
      } catch (e) {
        log.lifecycle.cdp = String(e)
      }
      await cdp.detach()
    }
    log.lifecycle.release = await p.evaluate(async () => {
      const s = window.shelterLab,
        before = [s.pool.pixels, s.poses.pixels]
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
      const hidden = [s.pool.pixels, s.poses.pixels, s.paused]
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      const rows = await s.measure(12)
      return { before, hidden, after: [s.pool.pixels, s.poses.pixels, s.paused], rows }
    })
    log.lifecycle.beforeCloseMiB = await memory(pid)
    await ctx.close()
    await new Promise((r) => setTimeout(r, 500))
    log.lifecycle.afterCloseMiB = await memory(pid)
  } catch (e) {
    log.errors.push(String(e))
  } finally {
    await persist()
    await browser.close()
    await server.close()
  }
  console.log(engine, 'complete', log.errors)
  if (log.errors.length) process.exitCode = 1
}

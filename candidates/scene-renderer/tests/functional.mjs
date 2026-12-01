import { launch, dest } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.env.LAB_URL ?? 'http://127.0.0.1:3131'
for (const engine of process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'webkit']) {
  const { browser, server } = await launch(engine),
    records = { engine, errors: [], hits: [], pixels: [], quality: null }
  try {
    const ctx = await browser.newContext({
      viewport: { width: 956, height: 440 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
    })
    await ctx.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
    const p = await ctx.newPage()
    p.on('pageerror', (e) => records.errors.push(e.message))
    await p.goto(url + '/?bench')
    await p.waitForFunction(() => window.shelterLab?.lastRow)
    const checks = await p.evaluate(async () => {
      const { zoomBand, Governor } = await import('./cache.js'),
        g = new Governor(),
        states = []
      for (let i = 0; i < 160; i++) g.sample(41)
      states.push(g.level)
      for (let i = 0; i < 100; i++) g.sample(16)
      states.push(g.level)
      for (let i = 0; i < 220; i++) g.sample(16)
      states.push(g.level)
      return [
        states,
        [0.35, 0.4, 0.43, 0.45, 0.89, 0.8, 0.76, 0.74].reduce((a, z) => [...a, zoomBand(z, a.at(-1))], []),
      ]
    })
    assert.deepEqual(checks, [
      [2, 2, 0],
      ['overview', 'overview', 'overview', 'middle', 'near', 'near', 'near', 'middle'],
    ])
    for (const [w, h] of [
      [956, 440],
      [740, 360],
      [440, 956],
    ])
      for (const d of [1, 2, 3]) {
        await p.setViewportSize({ width: w, height: h })
        const target = await p.evaluate(async (d) => {
          const s = window.shelterLab
          s.configure({ layout: 'max', n: 96, mode: 'D', load: 'normal', dpr: d, zoom: 0.78 })
          await s.measure(2)
          const r = s.world.rooms.find((r) => r.kind === 'power' && parseInt(r.id.slice(1)) % 3 === 1)
          s.camera(r.x * 120 + 120, (r.y + 0.5) * 116, 0.78)
          const x = r.x * 120 + 240 * r.size - 12,
            y = (r.y + 1) * 116 - 17,
            v = s.view(),
            px = (x - v.x) * s.cam.z,
            py = (y - v.y) * s.cam.z,
            b = s.canvas.getBoundingClientRect(),
            portrait = matchMedia('(orientation:portrait)').matches
          return { id: r.id, x: portrait ? b.right - py : b.left + px, y: portrait ? b.top + px : b.top + py }
        }, d)
        await p.touchscreen.tap(target.x, target.y)
        const hit = await p.evaluate(() => window.shelterLab.selection)
        assert.equal(hit.id, target.id)
        assert.equal(hit.action, 'collect')
        records.hits.push({ viewport: [w, h], d, expected: target.id, hit: hit.id, action: hit.action })
      }
    await p.setViewportSize({ width: 956, height: 440 })
    await p.evaluate(() => {
      const s = shelterLab
      s.configure({ layout: 'max', n: 96, mode: 'D', load: 'normal', dpr: 3, zoom: 0.65 })
      s.camera(300, 340, 0.65)
    })
    const anchor = await p.evaluate(() => shelterLab.point(350, 180))
    await p.mouse.move(350, 180)
    if (engine === 'webkit')
      await p.locator('#mount canvas').dispatchEvent('wheel', { clientX: 350, clientY: 180, deltaY: -85 })
    else await p.mouse.wheel(0, -85)
    records.wheelInput =
      engine === 'webkit' ? 'DOM WheelEvent (mobile WebKit driver lacks mouse.wheel)' : 'browser mouse.wheel'
    await p.waitForFunction(() => shelterLab.cam.z > 0.65)
    const afterWheel = await p.evaluate(() => shelterLab.point(350, 180))
    await p.mouse.down()
    await p.mouse.move(438, 218, { steps: 8 })
    await p.mouse.up()
    const afterDrag = await p.evaluate(() => shelterLab.point(438, 218))
    records.anchor = {
      wheel: Math.hypot(...anchor.map((v, i) => v - afterWheel[i])),
      drag: Math.hypot(...anchor.map((v, i) => v - afterDrag[i])),
    }
    assert.ok(records.anchor.wheel < 0.1 && records.anchor.drag < 0.1)
    if (engine === 'chromium') {
      const cdp = await ctx.newCDPSession(p)
      const before = await p.evaluate(() => [shelterLab.cam.z, ...shelterLab.point(450, 220)])
      const points = (dx) => [
        { id: 1, x: 450 - dx, y: 220 },
        { id: 2, x: 450 + dx, y: 220 },
      ]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(50) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(80) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
      const after = await p.evaluate(() => [shelterLab.cam.z, ...shelterLab.point(450, 220)])
      records.anchor.pinch = {
        scale: after[0] / before[0],
        error: Math.hypot(after[1] - before[1], after[2] - before[2]),
      }
      assert.ok(Math.abs(records.anchor.pinch.scale - 1.6) < 0.02 && records.anchor.pinch.error < 1)
    }
    records.pixels = await p.evaluate(async () => {
      const { structure } = await import('./art.js'),
        { bounds } = await import('./world.js')
      const s = window.shelterLab
      s.configure({ layout: 'max', n: 96, dpr: 1, zoom: 1, load: 'normal' })
      const rooms = s.world.rooms.filter((r) => r.size === 3),
        site = rooms[0]
      s.world.site = site
      s.camera(site.x * 120 + 280, (site.y + 0.5) * 116, 1)
      const v = s.view(),
        results = []
      function pixels(mode) {
        const c = document.createElement('canvas')
        c.width = s.w
        c.height = s.h
        const g = c.getContext('2d')
        g.translate(-v.x, -v.y)
        const visible = s.world.visible(v)
        if (!mode) visible.forEach((r) => structure(g, s.art, r))
        else {
          s.o.mode = mode
          const m = { dirty: 0, hits: 0, misses: 0, sceneHits: 0, sceneMisses: 0, generate: 0 }
          s.staticLayer(g, visible, v, 'near', 0, m)
        }
        return g.getImageData(0, 0, c.width, c.height).data
      }
      for (const mode of ['A', 'B', 'C', 'D']) {
        s.release()
        for (let phase = 0; phase < 6; phase++) {
          if (phase) s.change()
          const ref = pixels(null)
          pixels(mode)
          const got = pixels(mode)
          let diff = 0
          for (let i = 0; i < got.length; i += 4)
            if (Math.max(...[0, 1, 2, 3].map((k) => Math.abs(got[i + k] - ref[i + k]))) > 8) diff++
          results.push({ mode, phase, different: diff, total: got.length / 4 })
        }
      }
      return results
    })
    assert.ok(
      records.pixels.every((e) => e.different / e.total < 0.001),
      'cached layout mismatch',
    )
    records.transaction = await p.evaluate(async () => {
      const s = window.shelterLab,
        { chunkIds, bounds } = await import('./world.js')
      const events = await fetch('tests/topology.json').then((r) => r.json())
      s.configure({ layout: 'max', n: 96, dpr: 1, mode: 'C', load: 'normal' })
      s.camera(-2450, 100, 1)
      await s.measure(3)
      const result = []
      for (const event of events) {
        const keys = new Set(
          [...event.before, ...event.after].flatMap((r) => chunkIds(bounds(r))).map((k) => 'chunk/' + k),
        )
        const retained = [...s.pool.map].filter(([k]) => !keys.has(k))
        s.applyTopology(event)
        result.push({
          action: event.action.type,
          invalidated: [...keys].every((k) => !s.pool.map.has(k)),
          retained: retained.length,
          reused: retained.every(([k, v]) => s.pool.map.get(k) === v),
        })
        await s.measure(2)
      }
      let staleRejected = false
      try {
        s.applyTopology(events.at(-1))
      } catch {
        staleRejected = true
      }
      return { events: result, staleRejected }
    })
    assert.ok(
      records.transaction.staleRejected &&
        records.transaction.events.every((r) => r.invalidated && r.reused && r.retained > 0),
    )
    records.quality = await p.evaluate(async () => {
      const s = window.shelterLab
      s.configure({ layout: 'max', n: 96, load: 'normal' })
      s.change()
      s.camera(750, 420, 0.42)
      const snapshot = () =>
        JSON.stringify([s.world.rooms, s.world.actors.map((a) => a.id), s.cam, s.world.generation])
      const before = snapshot(),
        cycle = []
      for (let i = 0; i < 15; i++) {
        s.setOptions({
          ...s.o,
          dpr: (i % 3) + 1,
          mode: 'ABCD'[i % 4],
          motion: ['on', 'off', 'system'][i % 3],
        })
        const [r] = await s.measure(1)
        cycle.push([s.o.dpr, s.canvas.width, r[0], r[10]])
      }
      return { stable: before === snapshot(), cycle }
    })
    assert.ok(records.quality.stable)
    // Exercise actual page navigation. BFCache admission is an engine decision.
    await p.evaluate(() => {
      for (const e of ['pagehide', 'pageshow'])
        addEventListener(e, (ev) =>
          sessionStorage.setItem(e, JSON.stringify([ev.persisted, document.visibilityState])),
        )
    })
    await ctx.route('**/hold-local', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Local navigation test</title>' }),
    )
    await p.goto(url + '/hold-local')
    await p.goBack()
    await p.waitForFunction(() => window.shelterLab?.lastRow)
    await p.evaluate(() => window.shelterLab.measure(3))
    records.navigation = await p.evaluate(() => [
      sessionStorage.getItem('pagehide'),
      sessionStorage.getItem('pageshow'),
      performance.getEntriesByType('navigation')[0]?.type,
    ])
    await ctx.close()
  } catch (e) {
    records.errors.push(String(e))
  } finally {
    await writeFile(new URL('checks-' + engine + '.json', dest), JSON.stringify(records))
    await browser.close()
    await server.close()
  }
  console.log(engine, records.errors)
  if (records.errors.length) process.exitCode = 1
}

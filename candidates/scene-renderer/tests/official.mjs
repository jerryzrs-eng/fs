import { launch, memory, dest, summary } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] ?? 'http://127.0.0.1:3130'
for (const engine of process.argv.slice(3).length ? process.argv.slice(3) : ['chromium', 'webkit']) {
  const { browser, server, pid } = await launch(engine),
    results = [],
    errors = []
  try {
    for (const [layout, dpr] of [
      ['small', 1],
      ['max', 1],
      ['max', 2],
      ['max', 3],
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: 956, height: 440 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
      })
      try {
        await ctx.addInitScript(
          ({ dpr }) => {
            Date.now = () => 1800000000000
            localStorage.setItem('ridgepost.quality', ['', 'economy', 'balanced', 'high'][dpr])
          },
          { dpr },
        )
        const p = await ctx.newPage()
        p.on('pageerror', (e) => errors.push(e.message))
        p.setDefaultTimeout(45000)
        await p.goto(url + '/?qa=1')
        await p.locator('#world[data-layout]').waitFor()
        await p.locator('[data-view=settings]').first().dispatchEvent('click')
        await p
          .locator('[data-import]')
          .setInputFiles(fileURLToPath(new URL(layout + '-save.json', import.meta.url)))
        await p.locator('[data-action=confirm-import]').dispatchEvent('click')
        await p.locator('#panels').waitFor({ state: 'hidden' })
        await p.waitForFunction(
          (n) => window.__shelterSnapshot().residents.length === n,
          layout === 'small' ? 8 : 96,
        )
        await p.waitForTimeout(500)
        for (const sweep of [false, true]) {
          const info = await p.evaluate(async (sweep) => {
            const c = document.querySelector('#world canvas'),
              g = c.getContext('2d'),
              orig = g.drawImage,
              raw = [],
              blits = []
            let calls = 0
            g.drawImage = function (...args) {
              calls++
              return orig.apply(this, args)
            }
            let last = 0
            try {
              await new Promise((done) => {
                function tick(t) {
                  if (last) {
                    raw.push(+(t - last).toFixed(2))
                    blits.push(calls)
                  }
                  calls = 0
                  last = t
                  if (sweep && raw.length % 8 === 0)
                    document
                      .querySelector('[data-camera=' + (raw.length % 64 < 32 ? 'plus' : 'minus') + ']')
                      .click()
                  if (raw.length < 90) requestAnimationFrame(tick)
                  else done()
                }
                requestAnimationFrame(tick)
              })
            } finally {
              g.drawImage = orig
            }
            const s = window.__shelterSnapshot()
            return {
              raw,
              blits,
              css: [c.clientWidth, c.clientHeight],
              backing: [c.width, c.height],
              rooms: s.rooms.length,
              residents: s.residents.length,
            }
          }, sweep)
          assert.equal(info.backing[0], info.css[0] * dpr)
          results.push({ layout, dpr, sweep, ...info, ...summary(info.raw), pssMiB: await memory(pid) })
        }
      } catch (e) {
        errors.push({ layout, dpr, error: String(e) })
      } finally {
        await ctx.close()
      }
      await writeFile(
        new URL('official-' + engine + '.json', dest),
        JSON.stringify({ version: browser.version(), results, errors }),
      )
    }
  } finally {
    await browser.close()
    await server.close()
  }
  console.log(engine, results.length, errors)
  if (errors.length) process.exitCode = 1
}

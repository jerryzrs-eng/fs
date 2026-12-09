// Compare the actual title and level legends in the production Canvas at the same camera.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { epoch, fixtures } from './fixtures.mjs'

const [engine, dist, output] = process.argv.slice(2)
const server = await preview({ build: { outDir: resolve(dist) }, preview: { host: '127.0.0.1', port: 0 } })
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await ({ chromium, webkit }[engine]).launch({
  executablePath: engine === 'webkit' ? process.env.WEBKIT_BINARY : undefined,
})
try {
  const states = await fixtures()
  const html = await readFile(join(dist, 'index.html'), 'utf8')
  const entry = html.match(/<script[^>]+src="([^"]+)"/)[1]
  const bundle = await readFile(join(dist, entry))
  const report = { engine: browser.version(), entry, sha256: createHash('sha256').update(bundle).digest('hex'), samples: {} }
  for (const variant of ['off', 'on']) {
    const context = await browser.newContext({ viewport: { width: 956, height: 440 }, deviceScaleFactor: 2 })
    try {
      await context.addInitScript(now => {
        Date.now = () => now
        localStorage.setItem('ridgepost.motion', 'off')
        localStorage.setItem('ridgepost.quality', 'balanced')
      }, epoch)
      const page = await context.newPage()
      page.setDefaultTimeout(90000)
      page.on('pageerror', error => console.error('game page:', error.message))
      await page.goto(origin + '/?qa=1&presentation=v2&roomCaptions=' + variant)
      await page.locator('#world[data-ready=true]').waitFor({ state: 'attached' })
      await page.locator('[data-view=settings]').first().click()
      await page.locator('[data-import]').setInputFiles({
        name: 'captions.json', mimeType: 'application/json', buffer: Buffer.from(states[8]),
      })
      await page.locator('[data-action=confirm-import]').click()
      await page.locator('#panels').waitFor({ state: 'hidden' })
      await page.waitForFunction(() => {
        const layout = JSON.parse(document.querySelector('#world').dataset.layout)
        return Object.keys(layout.rooms).length === 16
      })
      report.samples[variant] = await page.evaluate(async () => {
        const canvas = document.querySelector('#world canvas')
        const ctx = canvas.getContext('2d')
        const layout = JSON.parse(document.querySelector('#world').dataset.layout)
        const scale = canvas.width / canvas.clientWidth
        const pixelScale = scale * layout.zoom
        const samples = {}
        for (const room of window.__shelterSnapshot().rooms) {
          if (room.kind === 'lift') continue
          const width = room.size * 240
          const center = layout.rooms[room.id]
          // Left two thirds of the header contain the title and any joint/level marker.
          const x = Math.ceil((center.x - layout.zoom * width / 2) * scale)
          const y = Math.ceil((center.y - layout.zoom * 29) * scale)
          const w = Math.floor(Math.min(188, width * .66) * pixelScale)
          const h = Math.floor(24 * pixelScale)
          if (x < 0 || y < 0 || x+w > canvas.width || y+h > canvas.height || !h || !w) continue
          const hash = await crypto.subtle.digest('SHA-256', ctx.getImageData(x,y,w,h).data)
          samples[room.id] = { kind: room.kind, level: room.level, size: room.size,
            rect: [x,y,w,h], hash: Array.from(new Uint8Array(hash), v => v.toString(16).padStart(2, '0')).join('') }
        }
        return samples
      })
    } finally { await context.close() }
  }
  await writeFile(output, JSON.stringify(report, null, 2) + '\n')
  assert.ok(Object.values(report.samples.on).some(s => s.level > 1))
  assert.deepEqual(report.samples.on, report.samples.off)
} finally {
  await browser.close()
  await server.close()
}

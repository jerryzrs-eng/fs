import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
// Capture the frozen final package and the candidate with the same clock, pose and camera.
const [url, build, output] = process.argv.slice(2)
assert.ok(url && output && ['before', 'after'].includes(build))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN })
for (const [w, h] of [
  [956, 440],
  [440, 956],
  [740, 360],
]) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  await ctx.addInitScript(() => {
    localStorage.setItem('ridgepost.motion', 'off')
    localStorage.setItem('ridgepost.quality', 'high')
    Date.now = () => 1800000000000
    const draw = CanvasRenderingContext2D.prototype.drawImage
    window.blits = {}
    CanvasRenderingContext2D.prototype.drawImage = function (src, ...args) {
      const key = [
        this.canvas.isConnected ? 'display' : 'cache',
        this.canvas.width,
        this.canvas.height,
        src.width,
        src.height,
      ].join('/')
      window.blits[key] = 1
      return draw.call(this, src, ...args)
    }
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(60000)
  await page.goto(url + '/?qa=1')
  await page.locator('#world[data-layout]').waitFor()
  for (const [zoom, keys] of [
    ['small', ['minus', 'minus']],
    ['large', ['target', 'plus', 'plus']],
  ]) {
    for (const key of keys) await page.locator('[data-camera=' + key + ']').dispatchEvent('click')
    await page.waitForTimeout(700)
    const data = await page.evaluate(() => {
      const c = document.querySelector('#world canvas'),
        app = document.querySelector('#app')
      const r = c.getBoundingClientRect()
      return {
        backing: [c.width, c.height],
        css: [c.clientWidth, c.clientHeight],
        rect: [r.width, r.height],
        matrix: getComputedStyle(app).transform,
        deviceDpr: devicePixelRatio,
        renderer: c.getContext('2d') ? 'Canvas2D' : 'other',
        blits: Object.keys(window.blits),
        layout: JSON.parse(c.parentNode.dataset.layout),
      }
    })
    const name = output + '/' + [build, w, h, zoom].join('-')
    await writeFile(name + '.json', JSON.stringify(data, null, 2))
    if (w === 956) {
      await page.screenshot({ path: name + '.png', scale: 'device' })
      // Use exactly the same CSS rectangle in each original. Playwright returns physical pixels.
      const host = await page.locator('#world').boundingBox()
      const room = data.layout.rooms.r4
      const z = data.layout.zoom
      const clip = {
        x: Math.floor(host.x + room.x - 120 * z),
        y: Math.floor(host.y + room.y - 29 * z),
        width: Math.ceil(240 * z),
        height: Math.ceil(116 * z),
      }
      await page.screenshot({ path: name + '-detail.png', scale: 'device', clip })
    }
    console.log(name, data.backing, data.css, data.matrix, data.layout.zoom)
  }
  await ctx.close()
}
await browser.close()

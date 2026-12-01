import { chromium } from 'playwright'
import { writeFile, mkdtemp, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
const out = new URL('../evidence/', import.meta.url),
  url = process.env.LAB_URL ?? 'http://127.0.0.1:3131'
const temp = await mkdtemp(tmpdir() + '/shelter-reel-'),
  browser = await chromium.launch()
try {
  const p = await browser.newPage({ viewport: { width: 1350, height: 850 } })
  await p.goto(url)
  await p.waitForFunction(() => window.shelterLab?.lastRow)
  await p.evaluate(() => shelterLab.measure(35))
  await p.screenshot({ path: fileURLToPath(new URL('observatory.png', out)) })
  await p.close()
  const ctx = await browser.newContext({
    viewport: { width: 956, height: 440 },
    deviceScaleFactor: 1,
    recordVideo: { dir: temp, size: { width: 956, height: 440 } },
  })
  const page = await ctx.newPage(),
    video = page.video(),
    notes = []
  await page.goto(url + '/?bench')
  await page.waitForFunction(() => window.shelterLab?.lastRow)
  await page.evaluate(() =>
    shelterLab.configure({
      layout: 'max',
      n: 96,
      mode: 'D',
      load: 'mixed',
      camera: 'manual',
      motion: 'on',
      dpr: 2,
    }),
  )
  for (const [name, z, x, y] of [
    ['overview', 0.15, 60, 620],
    ['middle', 0.54, 60, 220],
    ['near', 1.18, 0, 123],
  ]) {
    const metadata = await page.evaluate(
      async ({ name, z, x, y }) => {
        const s = shelterLab,
          old = { ...s.cam },
          start = performance.now()
        await new Promise((done) => {
          function move(t) {
            const a = Math.min(1, (t - start) / 1250),
              f = a * a * (3 - 2 * a)
            s.camera(old.x + (x - old.x) * f, old.y + (y - old.y) * f, old.z + (z - old.z) * f)
            if (a < 1) requestAnimationFrame(move)
            else done()
          }
          requestAnimationFrame(move)
        })
        await s.measure(40)
        return {
          name,
          zoom: s.cam.z,
          elapsedNavigationMs: performance.now(),
          css: [s.w, s.h],
          backing: [s.canvas.width, s.canvas.height],
          rooms: s.lastRow[5],
          people: s.lastRow[7],
          band: s.band,
          png: s.canvas.toDataURL('image/png').split(',')[1],
        }
      },
      { name, z, x, y },
    )
    await writeFile(new URL(name + '.png', out), Buffer.from(metadata.png, 'base64'))
    delete metadata.png
    notes.push(metadata)
    await page.waitForTimeout(850)
  }
  await page.evaluate(() => {
    shelterLab.o.camera = 'fast'
  })
  await page.waitForTimeout(4200)
  await ctx.close()
  await copyFile(await video.path(), new URL('mixed-96.webm', out))
  await writeFile(new URL('shots.json', out), JSON.stringify({ engine: browser.version(), notes }, null, 2))
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}

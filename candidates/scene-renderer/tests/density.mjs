// Supplemental full-screen extreme. Keep the complete 576-room layout fixed.
import { launch, dest, summary, memory } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.env.LAB_URL ?? 'http://127.0.0.1:3131'
for (const engine of ['chromium', 'webkit']) {
  const { browser, server, pid } = await launch(engine),
    runs = []
  try {
    const page = await browser.newPage({
      viewport: { width: 956, height: 440 },
      deviceScaleFactor: 3,
      isMobile: true,
    })
    await page.goto(url + '/?bench')
    await page.waitForFunction(() => window.shelterLab?.lastRow)
    for (const mode of ['A', 'D']) {
      const rows = await page.evaluate(async (mode) => {
        const s = shelterLab
        s.configure({ layout: 'dense', n: 96, mode, dpr: 2, load: 'combat', motion: 'on', zoom: 0.15 })
        s.camera(60, 620, 0.15)
        s.fixedStep = 1000 / 60
        await s.measure(14)
        return s.measure(100)
      }, mode)
      assert.ok(rows.every((r) => r[5] === 576 && r[7] === 96))
      runs.push({ mode, rows, summary: summary(rows.map((r) => r[0])), pssMiB: await memory(pid) })
    }
    await writeFile(
      new URL('dense-' + engine + '.json', dest),
      JSON.stringify({ version: browser.version(), runs }),
    )
  } finally {
    await browser.close()
    await server.close()
  }
}

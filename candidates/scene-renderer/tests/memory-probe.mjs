// A fresh WebKit process. Keep DPR fixed, then park the camera and release both LRU pools.
import { launch, memory, dest, summary } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
const { browser, pid, server } = await launch('webkit'),
  samples = []
const url = process.env.LAB_URL ?? 'http://127.0.0.1:3131'
try {
  const ctx = await browser.newContext({
    viewport: { width: 956, height: 440 },
    deviceScaleFactor: 3,
    isMobile: true,
  })
  const p = await ctx.newPage()
  await p.goto(url + '/?bench')
  await p.waitForFunction(() => window.shelterLab?.lastRow)
  await p.evaluate(() =>
    shelterLab.configure({
      layout: 'max',
      n: 96,
      dpr: 2,
      mode: 'D',
      load: 'mixed',
      motion: 'on',
      camera: 'fast',
    }),
  )
  const start = Date.now()
  for (const [stage, n] of [
    ['mixed', 8],
    ['parked', 4],
    ['released', 2],
  ]) {
    if (stage === 'parked')
      await p.evaluate(() => {
        const s = shelterLab
        s.setOptions({ ...s.o, load: 'normal', camera: 'manual' })
        s.camera(70, 180, 0.68)
      })
    if (stage === 'released') await p.evaluate(() => shelterLab.lifecycle(true))
    for (let i = 0; i < n; i++) {
      const rows =
        stage === 'released'
          ? []
          : await p.evaluate(async () => {
              const s = shelterLab,
                t = performance.now(),
                rows = []
              while (performance.now() - t < 9700) rows.push(...(await s.measure(10)))
              return rows
            })
      if (stage === 'released') await p.waitForTimeout(10000)
      const pools = await p.evaluate(() => {
        const s = shelterLab
        return { scene: s.pool.pixels, poses: s.poses.pixels, textures: s.pool.map.size + s.poses.map.size }
      })
      samples.push({
        stage,
        elapsed: (Date.now() - start) / 1000,
        pssMiB: await memory(pid),
        pools,
        rows,
        summary: rows.length ? summary(rows.map((r) => r[0])) : null,
      })
    }
  }
  await ctx.close()
  await new Promise((r) => setTimeout(r, 500))
  await writeFile(
    new URL('memory-webkit.json.gz', dest),
    gzipSync(
      JSON.stringify({ version: browser.version(), dpr: 2, samples, afterCloseMiB: await memory(pid) }),
    ),
  )
} finally {
  await browser.close()
  await server.close()
}

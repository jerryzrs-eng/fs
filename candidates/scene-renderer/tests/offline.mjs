import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
const root = process.argv[2] ?? new URL('../', import.meta.url).pathname
const proc = spawn('python3', [resolve(root, 'serve.py'), '--port', '0', '--baseline-port', '0'], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
const browser = await chromium.launch()
try {
  const line = await once(createInterface({ input: proc.stdout }), 'line')
  const [lab, game] = line[0].match(/http:\/\/127\.0\.0\.1:\d+/g)
  const ctx = await browser.newContext({ viewport: { width: 1350, height: 820 }, serviceWorkers: 'block' })
  const blocked = [],
    errors = []
  await ctx.route('**/*', (r) => {
    const origin = new URL(r.request().url()).origin
    if (origin === lab || origin === game) return r.continue()
    blocked.push(origin)
    return r.abort()
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(lab)
  await p.waitForFunction(() => window.shelterLab?.lastRow)
  await p.selectOption('#load', 'normal')
  await p.selectOption('#layout', 'max')
  await p.selectOption('#n', '96')
  await p.selectOption('#dpr', '3')
  await p.click('#fit')
  await p.evaluate(() => shelterLab.measure(8))
  await p.click('#edit')
  await p.click('#clear')
  const d = p.waitForEvent('download')
  await p.click('#export')
  const stream = await (await d).createReadStream()
  let json = ''
  for await (const chunk of stream) json += chunk
  const sample = JSON.parse(json)
  assert.equal(sample.options.n, 96)
  assert.equal(sample.options.dpr, 3)
  assert.ok(sample.rows.length && sample.changes.length === 1)
  await p.click('#viewResults')
  await p.locator('#comparison table tr:nth-child(5)').waitFor()
  await p.getByRole('link', { name: '打开原版 A · 独立本机端口' }).click()
  await p.waitForURL(game + '/**')
  await p.locator('#world[data-layout]').waitFor()
  assert.deepEqual(blocked, [])
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({
      exportRows: sample.rows.length,
      columns: sample.columns.length,
      sourceOrigins: 2,
      blocked,
      errors,
      originalGame: true,
    }),
  )
  await ctx.close()
} finally {
  await browser.close()
  proc.kill('SIGTERM')
}

// node scripts/presentation-bench/scene-check.mjs chromium|webkit URL OUTPUT
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium, webkit } from 'playwright'

const [engine, origin, output] = process.argv.slice(2)
assert.ok(['chromium', 'webkit'].includes(engine) && origin && output)
const browser = await ({ chromium, webkit })[engine].launch(
  engine === 'webkit' && process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE } : {})
const page = await browser.newPage({ viewport: { width: 956, height: 440 }, deviceScaleFactor: 2 })
const base = new URL(origin)
const report = { engine, version: browser.version(), platform: process.platform,
  viewport: [956, 440], dpr: 2, observations: [], errors: [] }
page.on('pageerror', e => report.errors.push(e.message))
const clock = 1800000000000

async function editedFixture() {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  try {
    const { createGame, perform } = await vite.ssrLoadModule('/src/systems/game.ts')
    const { encodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
    const state = createGame(clock)
    state.tutorial = 99
    state.resources.credits = 5000
    for (let x = 3; x <= 11; x++) assert.ok(perform(state, {type:'build', kind:'lift', x, y:0}).ok)
    for (let x = -5; x >= -13; x--) assert.ok(perform(state, {type:'build', kind:'lift', x, y:0}).ok)
    return encodeSave(state)
  } finally { await vite.close() }
}

async function importGame(save) {
  await page.locator('[data-view=settings]').first().click()
  await page.locator('input[data-import]').setInputFiles({
    name: 'scene.json', mimeType: 'application/json', buffer: Buffer.from(save) })
  await page.locator('[data-action=confirm-import]').click()
  await page.locator('#panels').waitFor({state:'hidden'})
  const count = JSON.parse(save).state.rooms.length
  await page.waitForFunction(n => window.__presentationDiagnostics().resources.scene.rooms === n, count)
}

async function sample(label, zoom = 'plus') {
  const observation = await page.evaluate(async ({ label, zoom }) => {
    const stats = () => window.__presentationDiagnostics().resources.scene
    const c = document.querySelector('#world canvas')
    const ctx = c.getContext('2d')
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    document.querySelector('[data-camera=' + zoom + ']').click()
    const start = performance.now()
    let active
    do { await frame(); active = stats() }
    while (active.strategy !== 'moving-chunks' && performance.now() - start < 3000)
    const a = ctx.getImageData(0, 0, c.width, c.height).data
    let steady
    do { await frame(); steady = stats() }
    while (steady.strategy !== 'viewport' && performance.now() - start < 4500)
    const b = ctx.getImageData(0, 0, c.width, c.height).data
    let sum = 0, outliers = 0
    const cols = Math.ceil(c.width / 32)
    const blocks = new Uint32Array(cols * Math.ceil(c.height / 32))
    const counts = new Uint16Array(blocks.length)
    for (let i = 0; i < a.length; i += 4) {
      let d = 0
      for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i+k] - b[i+k]))
      sum += d
      if (d > 64) outliers++
      const pixel = i / 4
      const cell = Math.floor((pixel % c.width) / 32) + cols * Math.floor(Math.floor(pixel / c.width) / 32)
      blocks[cell] += d
      counts[cell]++
    }
    let worst = 0
    for (let i = 0; i < blocks.length; i++) worst = Math.max(worst, blocks[i] / counts[i])
    return { label, active, steady, backing: [c.width, c.height],
      meanMaxChannel: sum / (a.length/4), fractionErrorOver64: outliers / (a.length/4), worst32pxBlock: worst }
  }, { label, zoom })
  report.observations.push(observation)
  assert.equal(observation.active.strategy, 'moving-chunks')
  assert.equal(observation.steady.strategy, 'viewport')
  assert.ok(observation.active.chunks > 0 && !observation.active.chunkFallback)
  assert.ok(observation.active.chunkBytes <= observation.active.chunkLimitBytes)
  // Both pipelines resample room art differently. Limit local as well as global deviations
  // so that a missing chamber cannot pass merely because most of the sky matches.
  assert.ok(observation.fractionErrorOver64 < .005, label + ': large colour deviations')
  assert.ok(observation.worst32pxBlock < 32, label + ': inconsistent local surface')
}

async function hit(which, key) {
  await page.waitForFunction(([which, key]) => JSON.parse(document.querySelector('#world').dataset.layout)[which][key], [which, key])
  const point = await page.evaluate(([which, key]) => {
    const el = document.querySelector('#world')
    const p = JSON.parse(el.dataset.layout)[which][key]
    const box = el.getBoundingClientRect()
    return { x: box.x + p.x, y: box.y + p.y }
  }, [which, key])
  await page.mouse.click(point.x, point.y)
}

async function build(kind, position) {
  await page.locator('[data-view=build]').first().click()
  await page.locator('[data-build='+kind+']').click()
  await hit('sites', position)
}

try {
  await page.addInitScript(clock => {
    Date.now = () => clock
    localStorage.setItem('ridgepost.motion','off')
  }, clock)
  base.search = '?presentation=v2&qa=1&disablePresentation=audio,art,actors'
  const entry = await page.goto(base.href)
  report.entry = (await entry.text()).match(/<script[^>]+src="([^"]+)"/)[1]
  await page.waitForSelector('#world[data-ready=true]')
  const large = await readFile(new URL('./large-v4.json', import.meta.url), 'utf8')
  await importGame(large)
  for (let i = 0; i < 8; i++) await sample('183 rooms, zoom step '+(i+1))
  await importGame(await editedFixture())
  await sample('25-room topology before edits')
  await build('quarters','-4,1')
  await page.waitForFunction(() => window.__shelterSnapshot().rooms.some(r => r.kind === 'quarters' && r.size === 2))
  await sample('two units merged', 'minus')
  await build('quarters','-6,1')
  await page.waitForFunction(() => window.__shelterSnapshot().rooms.some(r => r.kind === 'quarters' && r.size === 3))
  await sample('three units spanning negative-coordinate buckets')
  const quarters = await page.evaluate(() => window.__shelterSnapshot().rooms.find(r => r.kind === 'quarters').id)
  const resident = await page.evaluate(id => window.__shelterSnapshot().residents.find(r => r.roomId === id).id, quarters)
  await page.locator('[data-view=people]').first().click()
  await page.locator('[data-resident="'+resident+'"]').first().click()
  await page.locator('[data-room="'+quarters+'"]').first().click()
  await page.locator('[data-action=upgrade]').click()
  await page.waitForFunction(id => window.__shelterSnapshot().rooms.some(r => r.id === id && r.level === 2), quarters)
  await page.locator('[data-action=close]:visible').first().click()
  await sample('merged room upgraded', 'minus')
  await page.locator('[data-camera=target]').click()
  await build('diner','3,1')
  await page.waitForFunction(() => window.__shelterSnapshot().rooms.some(r => r.kind === 'diner' && r.y === 1))
  await sample('construction', 'plus')
  const diner = await page.evaluate(() => window.__shelterSnapshot().rooms.find(r => r.kind === 'diner' && r.y === 1).id)
  await hit('rooms', diner)
  await page.locator('[data-action=demolish]').click()
  await page.locator('[data-action=confirm-demolish]').click()
  await page.waitForFunction(id => !window.__shelterSnapshot().rooms.some(r => r.id === id), diner)
  await sample('demolition','minus')
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  report.afterHide = await page.evaluate(() => window.__presentationDiagnostics().resources.scene)
  assert.equal(report.afterHide.chunks, 0)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await sample('restored', 'minus')
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.errors.push(String(error))
  process.exitCode = 1
} finally {
  await writeFile(output,JSON.stringify(report,null,2)+'\n')
  await browser.close()
}

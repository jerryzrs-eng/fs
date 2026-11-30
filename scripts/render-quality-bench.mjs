// Run against extracted Production builds. Linux PSS covers the dedicated browser process tree.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'

const [url, output, experiment = 'tiers', engine = 'chromium'] = process.argv.slice(2)
assert.ok(url && output && ['tiers', 'soak', 'baseline'].includes(experiment))
await mkdir(output, { recursive: true })
const time = 1800000000000
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const { createGame, perform } = await vite.ssrLoadModule('/src/systems/game.ts')
const { encodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
const seed = createGame(time)
seed.tutorial = 99
for (let n = 0; n < 2; n++) {
  seed.recruitedAt = 0
  assert.ok(perform(seed, { type: 'recruit' }).ok)
}
const training = { ...seed.rooms[3], id: 'r' + seed.nextId++, kind: 'strengthRoom', x: -4, y: 1, progress: 0 }
seed.rooms.push(training)
for (const person of seed.residents.slice(6)) person.roomId = training.id
seed.rooms[3].progress = 0.1
seed.incidents.push({ type: 'fire', roomId: 'r5', strength: 24, age: 0, spread: false })
const save = encodeSave(seed)
await vite.close()

async function memory(rootPid) {
  if (process.platform !== 'linux') return null
  const tree = execFileSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
  const owned = new Set([rootPid])
  for (const pid of owned) for (const [child, parent] of tree) if (parent === pid) owned.add(child)
  let kib = 0
  for (const pid of owned) {
    try {
      const rollup = await readFile('/proc/' + pid + '/smaps_rollup', 'utf8')
      kib += Number(/^Pss:\s+(\d+)/m.exec(rollup)[1])
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ESRCH') throw e
    }
  }
  return Math.round(kib / 1024)
}

const browserType = { chromium, webkit }[engine]
let server, browser, version, emptyPssMiB
async function startBrowser() {
  server = await browserType.launchServer()
  browser = await browserType.connect(server.wsEndpoint())
  version = browser.version()
}
const errors = []
const results = []
const file = join(output, engine + '-' + experiment + '.json')
async function saveResults() {
  await writeFile(file, JSON.stringify({ engine, version, experiment, errors, results }, null, 2))
}

async function setup(viewport, quality) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  await ctx.addInitScript(
    ({ quality, time }) => {
      Date.now = () => time
      localStorage.setItem('ridgepost.quality', quality)
      // One full-size backdrop blit per Phaser frame. Keep the hook out of all other 2D contexts.
      window.startFrames = () => {
        const canvas = document.querySelector('#world canvas')
        const context = canvas.getContext('2d')
        const draw = context.drawImage
        const frames = []
        context.drawImage = function (source, ...args) {
          if (source.width === canvas.width && source.height === canvas.height) frames.push(performance.now())
          return draw.call(this, source, ...args)
        }
        window.frameCount = () => frames.length
        window.endFrames = () => {
          context.drawImage = draw
          return frames.slice(1).map((t, i) => +(t - frames[i]).toFixed(2))
        }
      }
    },
    { quality, time }
  )
  const page = await ctx.newPage()
  page.setDefaultTimeout(60000)
  emptyPssMiB = await memory(server.process().pid)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('crash', () => errors.push('page crashed'))
  await page.goto(url + '/?qa=1')
  await page.locator('#world[data-layout]').waitFor()
  await page.locator('[data-view=settings]').first().dispatchEvent('click')
  await page
    .locator('[data-import]')
    .setInputFiles({ name: 'stress.json', mimeType: 'application/json', buffer: Buffer.from(save) })
  await page.locator('[data-action=confirm-import]').dispatchEvent('click')
  await page.locator('#panels').waitFor({ state: 'hidden' })
  await page.waitForTimeout(500)
  await page.locator('[data-camera=minus]').dispatchEvent('click')
  return { ctx, page }
}

async function assign(page, room) {
  await page.locator('[data-view=people]').first().dispatchEvent('click')
  await page.locator('[data-resident=p8]').first().dispatchEvent('click')
  await page.locator('[data-action=assign-picker]').dispatchEvent('click')
  await page.locator('[data-assign-room=' + room + ']').dispatchEvent('click')
  await page.waitForFunction(id => window.__shelterSnapshot().residents.find(person => person.id === 'p8').roomId === id, room)
  await page.locator('[data-action=close]:visible').first().dispatchEvent('click')
}

async function sample(page, quality, elapsed) {
  await page.evaluate(() => window.startFrames())
  const phases = new Set()
  const minFrames = experiment === 'soak' ? 2 : 91
  let count = 0
  for (let i = 0; i < 12 || count < minFrames; i++) {
    if (i >= 180) throw new Error('Timed out sampling rendered frames')
    await page.waitForTimeout(500)
    const states = await page.evaluate(() =>
      Object.values(JSON.parse(document.querySelector('#world').dataset.layout).anims).map((a) => a.state)
    )
    for (const state of states) phases.add(state)
    count = await page.evaluate(() => window.frameCount())
  }
  const data = await page.evaluate(() => {
    const c = document.querySelector('#world canvas')
    const state = window.__shelterSnapshot()
    return {
      raw: window.endFrames(),
      css: [c.clientWidth, c.clientHeight],
      backing: [c.width, c.height],
      zoom: JSON.parse(c.parentElement.dataset.layout).zoom,
      deviceDpr: devicePixelRatio,
      residents: state.residents.length,
      rooms: state.rooms.length,
      fires: state.incidents.length,
    }
  })
  const dpr = { baseline: 1, economy: 1, balanced: 2, high: 3 }[quality]
  assert.deepEqual(data.backing, data.css.map(size => size * dpr))
  assert.ok(data.raw.length > 0)
  assert.equal(data.residents, 8)
  assert.equal(data.fires, 1)
  const sorted = [...data.raw].sort((a, b) => a - b)
  const pct = (p) => sorted[Math.ceil(sorted.length * p) - 1]
  results.push({
    quality,
    elapsed,
    viewport: page.viewportSize(),
    phases: [...phases],
    p50: pct(0.5),
    p95: pct(0.95),
    emptyPssMiB,
    browserPssMiB: await memory(server.process().pid),
    ...data,
  })
  await saveResults()
}

try {
  if (experiment === 'soak') {
    await startBrowser()
    const { ctx, page } = await setup({ width: 956, height: 440 }, 'high')
    const start = Date.now()
    for (let i = 0; i <= 10; i++) {
      const delay = start + i * 60000 - Date.now()
      if (delay > 0) await page.waitForTimeout(delay)
      const quality = ['high', 'economy', 'balanced'][i % 3]
      await page.locator('[data-view=settings]').first().dispatchEvent('click')
      await page.locator('[data-quality=' + quality + ']').dispatchEvent('click')
      await page.locator('[data-action=close]:visible').first().dispatchEvent('click')
      await assign(page, i % 2 === 0 ? 'r7' : 'r4')
      await sample(page, quality, (Date.now() - start) / 1000)
    }
    await ctx.close()
  } else {
    for (const [width, height] of [
      [956, 440],
      [740, 360],
      [440, 956],
    ]) {
      for (const quality of experiment === 'baseline' ? ['baseline'] : ['economy', 'balanced', 'high']) {
        await startBrowser()
        const { ctx, page } = await setup({ width, height }, quality)
        await assign(page, 'r7')
        await sample(page, quality, 0)
        for (let step = 0; step < 2; step++) await page.locator('[data-camera=plus]').dispatchEvent('click')
        await assign(page, 'r4')
        await sample(page, quality, 0)
        await ctx.close()
        await browser.close()
        await server.close()
      }
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await saveResults()
  if (browser?.isConnected()) await browser.close()
  await server?.close()
}

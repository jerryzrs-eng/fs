import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'

const [engine, origin, output, condition] = process.argv.slice(2)
assert.ok(['chromium', 'webkit'].includes(engine) && origin && output,
  'Expected chromium|webkit PRODUCTION_URL OUTPUT [failure]')
await mkdir(output, { recursive: true })
const fixture = 'tests/fixtures/saves/survival-v5.json'
const raw = await readFile(fixture)
const { state } = JSON.parse(raw)
const blocked = condition === 'failure'
const browser = engine === 'chromium'
  ? await chromium.launch()
  : await webkit.launch({ executablePath: process.env.WEBKIT_BINARY })

try {
  const page = await browser.newPage({
    viewport: { width: 956, height: 440 }, deviceScaleFactor: 2, serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  if (blocked) await page.route('**/environment/glowMoth-anim.svg', route => route.abort('failed'))
  const url = new URL(origin)
  url.searchParams.set('qa', '1')
  url.searchParams.set('presentation', 'v2')
  await page.goto(url.href)
  await page.waitForSelector('#world[data-ready=true]', { timeout: 90_000 })
  await page.clock.setFixedTime(new Date(state.lastTick))

  const stats = () => page.evaluate(() => window.__presentationDiagnostics().resources.art)
  const waitForSheets = () => page.waitForFunction(
    count => window.__presentationDiagnostics().resources.art.textures === count, blocked ? 2 : 3)
  const snapshot = () => page.evaluate(() => window.__shelterSnapshot())
  const initial = await stats()
  assert.equal(initial.textures, 0)
  await page.locator('[data-view=settings]').click()
  await page.locator('[data-import]').setInputFiles({
    name: 'survival-v5.json', mimeType: 'application/json', buffer: raw,
  })
  await page.locator('[data-action=confirm-import]').click()
  await waitForSheets()
  const initialV2 = await stats()
  assert.equal(initialV2.errors, blocked ? 1 : 0)

  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  const hidden = await stats()
  assert.equal(hidden.decodedBytes, 0)
  assert.equal(hidden.pending, 0)
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await waitForSheets()
  const resumed = await stats()
  assert.deepEqual(await snapshot(), state)
  if (blocked) {
    await page.route('**/environment/storageRoom.svg', route => route.abort('failed'))
    await page.locator('[data-view=storage]').click()
    await page.locator('.eq-store img').waitFor()
    await page.waitForFunction(() => {
      const image = document.querySelector('.eq-store img')
      return image?.src.endsWith('/assets/art/storageRoom.svg') && image.naturalWidth > 0
    })
    await page.locator('[data-action=close]').first().click()
    await page.unroute('**/environment/storageRoom.svg')
  } else {
    await page.screenshot({ path: join(output, engine + '-battle.png') })
  }

  await page.locator('[data-view=settings]').click()
  await page.locator('[data-quality=economy]').click()
  const expected1x = (240 * 116 * 2 + (blocked ? 0 : 256 * 176)) * 4
  await page.waitForFunction(
    bytes => window.__presentationDiagnostics().resources.art.decodedBytes === bytes, expected1x)
  const economy = await stats()
  await page.locator('#presentation-mode').selectOption('classic')
  await page.waitForFunction(() => window.__presentationDiagnostics().resources.art.decodedBytes === 0)
  const classic = await stats()
  await page.locator('#presentation-mode').selectOption('v2')
  await waitForSheets()
  const restored = await stats()
  assert.deepEqual(await snapshot(), state)
  assert.deepEqual(errors, [])

  const result = {
    platform: process.platform, browser: engine, version: browser.version(), blocked,
    verifiedPanelImageFallback: blocked, source: fixture, initial, initialV2, hidden, resumed,
    economy, classic, restored, stateFieldsEqual: true, pageErrors: errors,
  }
  const path = join(output, engine + (blocked ? '-failure' : '') + '.json')
  await writeFile(path, JSON.stringify(result, null, 2) + '\n')
  console.log(path)
} finally {
  await browser.close()
}

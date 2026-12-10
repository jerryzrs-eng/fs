import { chromium } from 'playwright'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base = 'https://ridgepost-shelter.app.workbuddy.host/'
const share = '?sharecode=ERLL7QYFVL&qa=1'
const out = process.argv[2]
const fixture5 = process.argv[3]
await mkdir(out, { recursive: true })
const report = { url: base + share, checks: [], errors: [] }
const check = (name, detail) => { report.checks.push({ name, detail }); console.log('OK', name, detail ? JSON.stringify(detail).slice(0, 300) : '') }

async function boot(context, url = base + share) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#world canvas', { timeout: 30000 })
  await page.waitForFunction(() => window.__shelterSnapshot?.()?.rooms?.length > 0, undefined, { timeout: 30000 })
  return { page, errors }
}
async function settings(page) {
  await page.locator('button[data-view=settings]').click()
  await page.waitForSelector('.game-version')
}
async function closePanel(page) {
  await page.locator('[data-action=back]').first().click().catch(() => {})
  await page.locator('#panels [data-action=close]').first().click().catch(() => {})
}

const browser = await chromium.launch()
try {
  // 1. 原链接全新浏览器配置：版本标识、默认 Classic、设置二级控制台
  const c1 = await browser.newContext({ viewport: { width: 956, height: 440 }, acceptDownloads: true })
  const { page, errors } = await boot(c1)
  const mode0 = await page.evaluate(() => window.__presentationDiagnostics().mode)
  assert.equal(mode0, 'classic')
  check('默认表现层', { mode: mode0 })

  await settings(page)
  const footer = (await page.locator('.game-version').innerText()).replace(/\n/g, ' | ')
  assert.match(footer, /v0\.3\.3/)
  assert.match(footer, /QA/)
  assert.match(footer, /Build a33e38a/)
  check('设置页版本', { footer })
  assert.equal(await page.locator('[data-action=open-test-console]').count(), 0)
  check('一级设置无控制台入口', {})
  await page.locator('[data-action=advanced]').click()
  await page.locator('[data-action=open-test-console]').waitFor()
  check('高级设置含测试控制台入口', {})
  await page.locator('[data-action=open-test-console]').click()
  await page.locator('#test-console').waitFor()
  const consoleActions = await page.locator('#test-console [data-tc-action]').evaluateAll(els => [...new Set(els.map(e => e.dataset.tcAction))])
  for (const a of ['trigger-raid', 'advance-raid', 'gate-hp', 'raid-reward']) assert.ok(consoleActions.includes(a), a)
  check('测试控制台可用', { actions: consoleActions.length })

  // 地表入口与三级门体
  const snap0 = await page.evaluate(() => window.__shelterSnapshot())
  const entrance = snap0.rooms.find(r => r.kind === 'entrance')
  assert.ok(entrance, 'entrance room')
  check('地表入口存在', { id: entrance.id, level: entrance.level, rooms: snap0.rooms.length })
  await page.locator('#test-console [data-tc-action="trigger-raid"]').click()
  await page.waitForFunction(() => !!window.__shelterSnapshot().raid, undefined, { timeout: 10000 })
  const raid = await page.evaluate(() => window.__shelterSnapshot().raid)
  check('外袭触发', { phase: raid.phase, enemies: raid.enemies?.length })
  await page.locator('#test-console [data-tc-phase]').selectOption('breaching')
  await page.locator('#test-console [data-tc-action="advance-raid"]').click()
  check('外袭阶段推进', { phase: await page.evaluate(() => window.__shelterSnapshot().raid?.phase) })

  // 音频：Chromium 提供 AudioContext；首次手势后应 running
  await page.locator('#world canvas').click({ position: { x: 400, y: 150 } })
  await page.waitForTimeout(700)
  const audio = await page.evaluate(() => window.__presentationDiagnostics().resources.audio)
  check('音频上下文', { state: audio.state, voices: audio.voices })

  // 智能领取入口
  await page.locator('#test-console [data-tc-action="close"]').click()
  await page.locator('[data-view=log]').click()
  await page.locator('[data-action=batch]').waitFor()
  await page.locator('[data-action=batch]').click()
  const batch = await page.locator('.batch-panel [data-action=collect-batch]').count()
  assert.equal(batch, 1)
  check('智能领取入口', {})
  assert.deepEqual(errors, [])
  await c1.close()

  // 2. V2 可选
  const c2 = await browser.newContext({ viewport: { width: 956, height: 440 } })
  const b = await boot(c2, base + '?sharecode=ERLL7QYFVL&qa=1&presentation=v2')
  const mode2 = await b.page.evaluate(() => window.__presentationDiagnostics().mode)
  assert.equal(mode2, 'v2')
  check('V2 可选', { mode: mode2 })
  assert.deepEqual(b.errors, [])
  await c2.close()

  // 3. 独立配置：schema 5 导入迁移到 schema 6
  const c3 = await browser.newContext({ viewport: { width: 956, height: 440 }, acceptDownloads: true })
  const m = await boot(c3)
  await settings(m.page)
  const chooser = m.page.waitForEvent('filechooser')
  await m.page.locator('[data-action=import]').click()
  ;(await chooser).setFiles(fixture5)
  await m.page.locator('[data-action=confirm-import]').waitFor()
  await m.page.locator('[data-action=confirm-import]').click()
  await m.page.waitForFunction(() => window.__shelterSnapshot?.()?.version === 6, undefined, { timeout: 15000 })
  const migrated = await page0(m.page)
  async function page0(p) { return p.evaluate(() => window.__shelterSnapshot()) }
  check('schema 5→6 迁移', { version: migrated.version, residents: migrated.residents.length, schemaEnvelope: 'see export' })
  await settings(m.page)
  await m.page.locator('[data-action=export]').waitFor()
  const d1 = m.page.waitForEvent('download')
  await m.page.locator('[data-action=export]').click()
  const dl = await d1
  const p = out + '/migrated-schema6.json'
  await dl.saveAs(p)
  const env = JSON.parse(await readFile(p, 'utf8'))
  assert.equal(env.schema, 6)
  check('导出信封 schema', { schema: env.schema, checksum: env.checksum?.slice(0, 12) })
  assert.deepEqual(m.errors, [])
  await c3.close()
  report.pass = true
} catch (e) {
  report.pass = false
  report.failure = String(e?.stack || e)
  console.error(report.failure)
} finally {
  await browser.close()
  await writeFile(out + '/live-smoke.json', JSON.stringify(report, null, 2))
}
if (!report.pass) process.exit(1)

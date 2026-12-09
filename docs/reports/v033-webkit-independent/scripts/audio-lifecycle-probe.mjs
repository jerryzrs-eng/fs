// Independent WebKit probe: AudioContext rebuild, hidden draw suppression and trusted re-unlock.
// Run from the clean worktree with node_modules installed.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
const engineName = process.env.AUDIT_BROWSER === 'chromium' ? 'chromium' : 'webkit'
const engine = engineName === 'chromium' ? chromium : webkit

const [dist, output, fixture] = process.argv.slice(2)
assert.ok(dist && output && fixture)
await mkdir(output, { recursive: true })
const save = await readFile(fixture)
const seed = JSON.parse(save.toString('utf8')).state
const site = await preview({ configFile: false, build: { outDir: resolve(dist) }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
const browser = await engine.launch()
const context = await browser.newContext({ viewport: { width: 956, height: 440 }, screen: { width: 956, height: 440 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await context.addInitScript(epoch => {
  const start = performance.now()
  Date.now = () => epoch + Math.floor(performance.now() - start)
}, seed.lastTick)
await context.addInitScript(() => {
  const probe = { created: [], closes: [], resumes: [], draws: 0, events: [] }
  window.__audioProbe = probe
  for (const type of ['pointerup', 'click']) document.addEventListener(type, e =>
    probe.events.push({ type, trusted: e.isTrusted, target: e.target?.id || e.target?.tagName }), true)
  const Native = window.AudioContext || window.webkitAudioContext
  if (Native) {
    const wrapped = new Proxy(Native, {
      construct(target, args, newTarget) {
        const ctx = Reflect.construct(target, args, newTarget)
        probe.created.push(ctx)
        const close = ctx.close.bind(ctx)
        const resume = ctx.resume.bind(ctx)
        Object.defineProperty(ctx, 'close', { configurable: true, value: () => { probe.closes.push(ctx); return close() } })
        Object.defineProperty(ctx, 'resume', { configurable: true, value: () => { probe.resumes.push(ctx); return resume() } })
        return ctx
      },
    })
    window.AudioContext = wrapped
    window.webkitAudioContext = wrapped
    probe.patched = window.AudioContext === wrapped && window.webkitAudioContext === wrapped
  }
  const nativeDraw = CanvasRenderingContext2D.prototype.drawImage
  CanvasRenderingContext2D.prototype.drawImage = function (...args) { probe.draws++; return nativeDraw.apply(this, args) }
})
const page = await context.newPage()
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('crash', () => errors.push('page-crash'))
const probe = () => page.evaluate(() => {
  const d = window.__presentationDiagnostics()
  const p = window.__audioProbe
  return {
    patched: p.patched,
    created: p.created.length,
    closed: p.closes.length,
    resumed: p.resumes.length,
    events: p.events.slice(-8),
    contexts: p.created.map(c => c.state),
    draws: p.draws,
    audio: d.resources.audio,
    scene: { loopRunning: d.resources.scene?.loopRunning, suspended: d.resources.scene?.suspended },
    clock: window.__clockDiagnostics?.(),
  }
})
const record = { engine: engineName, errors, steps: [] }
try {
  const url = new URL(`http://127.0.0.1:${site.httpServer.address().port}/`)
  url.search = new URLSearchParams({ qa: '1', diagnostics: '1', presentation: 'v2' })
  await page.goto(url.href)
  await page.locator('#world[data-ready=true]').waitFor()
  await page.locator('[data-view=settings]').first().click()
  await page.locator('[data-import]').setInputFiles({ name: 'large96-save.json', mimeType: 'application/json', buffer: save })
  await page.locator('[data-action=confirm-import]').click()
  await page.locator('#panels').waitFor({ state: 'hidden' })
  const noAudio = await page.evaluate(() => typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined')
  record.noAudio = noAudio
  if (!noAudio) {
    await page.mouse.click(400, 150)
    await page.waitForTimeout(800)
    record.steps.push({ step: 'clicked', ...await probe() })
    await page.waitForFunction(() => window.__presentationDiagnostics().resources.audio.state === 'running', undefined, { timeout: 5000 })
    record.steps.push({ step: 'unlocked', ...await probe() })
  } else {
    record.steps.push({ step: 'no-audio-environment', ...await probe() })
  }

  await page.evaluate(() => { window.__audioProbe.draws = 0; window.dispatchEvent(new PageTransitionEvent('pagehide')) })
  await page.waitForTimeout(1400)
  const hidden = await probe()
  record.steps.push({ step: 'hidden', ...hidden })
  assert.equal(hidden.draws, 0, 'hidden Canvas still drew')
  if (!noAudio) assert.equal(hidden.audio.voices, 0, 'hidden audio still had voices')
  assert.equal(hidden.scene.loopRunning, false, 'Phaser loop still running while hidden')

  const wakeAt = Date.now()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await page.waitForTimeout(600)
  const afterWake = await probe()
  record.steps.push({ step: 'after-synthetic-wake', wakeMs: Date.now() - wakeAt, ...afterWake })
  if (!noAudio) {
    assert.ok(afterWake.created > hidden.created, 'new AudioContext was not constructed after wake')
    await page.mouse.click(400, 150)
    await page.waitForTimeout(800)
    record.steps.push({ step: 'wake-clicked', ...await probe() })
    await page.waitForFunction(() => window.__presentationDiagnostics().resources.audio.state === 'running', undefined, { timeout: 5000 })
    const reenabled = await probe()
    record.steps.push({ step: 'trusted-unlock', ...reenabled })
    assert.equal(reenabled.audio.contextState, 'running')
  }
  const resumed = await probe()
  assert.equal(resumed.scene.suspended, false)
  assert.equal(resumed.clock.suspended, false)
  assert.ok(resumed.clock.lastTick > hidden.clock.lastTick, 'business clock did not resume')
  record.pass = true
} catch (error) {
  record.pass = false
  record.error = String(error.stack || error)
  process.exitCode = 1
} finally {
  await writeFile(join(output, 'audio-lifecycle-probe.json'), JSON.stringify(record, null, 2) + '\n')
  console.log(JSON.stringify({ pass: record.pass, error: record.error, steps: record.steps.map(s => ({ step: s.step, created: s.created, closed: s.closed, draws: s.draws, audio: s.audio?.state, contextState: s.audio?.contextState, voices: s.audio?.voices, loopRunning: s.scene?.loopRunning, tick: s.clock?.lastTick })) }, null, 2))
  await context.close()
  await browser.close()
  await site.close()
}

// Both URLs must serve extracted production builds. Each case gets a new browser profile.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'

const [baseline, candidate, output] = process.argv.slice(2)
if (!baseline || !candidate || !output) throw new Error('Usage: node scripts/rc-acceptance.mjs BASE_URL RC_URL OUTPUT_DIR')
await mkdir(output, { recursive: true })
const time = 1800000000000
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const { createGame, perform, advance } = await vite.ssrLoadModule('/src/systems/game.ts')
const { encodeSave, decodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
const seed = createGame(time)
seed.tutorial = 99
for (let i = 0; i < 2; i++) {
  seed.recruitedAt = 0
  assert.ok(perform(seed, { type: 'recruit' }).ok)
}
const training = { ...seed.rooms[3], id: 'r' + seed.nextId++, kind: 'strengthRoom', x: -4, y: 1, progress: 0 }
seed.rooms.push(training)
for (const person of seed.residents.slice(6)) person.roomId = training.id
seed.rooms[3].progress = 0.1
seed.incidents.push({ type: 'fire', roomId: 'r5', strength: 24, age: 0, spread: false })
const exchange = encodeSave(seed)
const assigned = decodeSave(exchange)
assert.ok(perform(assigned, { type: 'assign', residentId: 'p8', roomId: 'r7' }).ok)
await vite.close()

async function enter(page, url, debug) {
  await page.addInitScript(t => { Date.now = () => Number(sessionStorage.getItem('rc-model-time') || t) }, time)
  await page.goto(url + (debug ? '?qa=1' : ''))
  await page.locator('#world[data-ready=true]').waitFor()
  await page.locator('[data-view=settings]').first().click()
  await page.locator('[data-import]').setInputFiles({ name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(exchange) })
  await page.locator('[data-action=confirm-import]').click()
  await page.locator('#panels').waitFor({ state: 'hidden' })
  await page.waitForTimeout(1000)
  await page.locator('[data-view=people]').first().click()
  await page.locator('[data-resident=p8]').first().click()
  await page.locator('[data-action=assign-picker]').click()
  await page.locator('[data-assign-room=r7]').click()
  const close = page.locator('[data-action=close]:visible').first()
  if (await close.count()) await close.click()
}

async function intervals(page) {
  return page.evaluate(async () => {
    const frames = []
    let last = await new Promise(requestAnimationFrame)
    while (frames.length < 90) {
      const next = await new Promise(requestAnimationFrame)
      frames.push(Number((next - last).toFixed(2)))
      last = next
    }
    return frames
  })
}

async function dynamic(page, url, media) {
  await enter(page, url, true)
  const snapshot = () => page.evaluate(() => window.__shelterSnapshot())
  assert.deepEqual(await snapshot(), assigned)
  const tracks = {}
  const phases = new Set()
  const ids = assigned.residents.map(p => p.id).sort()
  let captures = 0
  const start = Date.now()
  const until = start + 14500
  let extinguish = false
  let smokeFade = false
  let cleared = false
  const expected = structuredClone(assigned)
  while (Date.now() < until) {
    const layout = JSON.parse(await page.locator('#world').getAttribute('data-layout'))
    if (!extinguish && Date.now() - start > 9500) {
      assert.deepEqual(await snapshot(), assigned)
      await page.evaluate(t => sessionStorage.setItem('rc-model-time', String(t)), time + 60000)
      advance(expected, time + 60000)
      extinguish = true
    }
    if (layout.fires.r5?.extinguishing && layout.fires.r5.smokeLife > 0) smokeFade = true
    if (smokeFade && !layout.fires.r5) cleared = true
    for (const [id, a] of Object.entries(layout.anims)) {
      const key = id + '/' + a.key.split(':')[1]
      tracks[key] ??= new Set()
      tracks[key].add(a.frame)
      if (id === 'p8') phases.add(a.state)
    }
    if (media) {
      await page.screenshot({ path: output + '/frames/' + String(captures++).padStart(4,'0') + '.png', scale: 'css' })
    }
    await page.waitForTimeout(90)
  }
  for (const clip of ['walk', 'idle', 'train-S', 'firefight', 'work-water', 'work']) {
    assert.ok(Object.entries(tracks).some(([key, frames]) => key.endsWith('/' + clip) && frames.size >= 2), 'frame progression: ' + clip)
  }
  assert.ok(phases.has('lift-ride') && phases.has('walk') && phases.has('work'), [...phases].join(','))
  assert.ok(smokeFade && cleared, 'fire and smoke fade after settlement')
  assert.deepEqual(await snapshot(), expected)
  await page.locator('[data-view=people]').first().click()
  await page.locator('[data-resident=p8]').first().click()
  await page.locator('[data-action=assign-picker]').click()
  await page.locator('[data-assign-room=r4]').click()
  assert.ok(perform(expected, { type:'assign', residentId:'p8', roomId:'r4' }).ok)
  await page.waitForFunction(() => JSON.parse(document.querySelector('#world').dataset.layout).anims.p8.state === 'lift-ride')
  assert.deepEqual(await snapshot(), expected)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await page.evaluate(t => sessionStorage.setItem('rc-model-time', String(t)), time + 3600000)
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  advance(expected, time + 3600000, true)
  await page.waitForFunction(t => window.__shelterSnapshot().lastTick === t, expected.lastTick)
  assert.deepEqual(await snapshot(), expected)
  await page.reload()
  await page.locator('#world[data-layout]').waitFor()
  assert.deepEqual(await snapshot(), expected)
  const after = JSON.parse(await page.locator('#world').getAttribute('data-layout'))
  assert.deepEqual(Object.keys(after.anims).sort(), ids)
  assert.equal(after.anims.p8.targetRoomId, 'r4')
  assert.ok(!after.anims.p8.state.startsWith('lift'))
  return { frames: Object.fromEntries(Object.entries(tracks).map(([k,v]) => [k,[...v]])), phases:[...phases], smokeFade, cleared, captures }
}

for (const [engine, type, executablePath] of [
  ['chromium', chromium, process.env.CHROMIUM_BIN], ['webkit', webkit, process.env.WEBKIT_BIN]
]) {
  const browser = await type.launch({ executablePath })
  try {
    for (const [w, h] of [[956,440],[740,360],[440,956]]) {
      for (const [build,url] of [['baseline',baseline], ['rc',candidate]]) {
        const ctx = await browser.newContext({ viewport:{width:w,height:h}, deviceScaleFactor:3, hasTouch:true, isMobile:true })
        try {
          const page = await ctx.newPage()
          await enter(page, url, false)
          assert.equal(await page.locator('html[data-rotated]').count(), Number(h > w))
          const raw = await intervals(page)
          const ordered = [...raw].sort((a,b) => a-b)
          const result = { engine, version:browser.version(), build, w,h,dpr:3, residents:8, raw, p50:ordered[44], p95:ordered[85] }
          console.log(engine, build, w,h, result.p50, result.p95)
          await writeFile(output + '/' + [engine,build,w,h].join('-') + '.json', JSON.stringify(result))
        } finally { await ctx.close() }
      }
    }
    const ctx = await browser.newContext({ viewport:{width:956,height:440}, deviceScaleFactor:3, hasTouch:true, isMobile:true })
    await mkdir(output + '/frames',{ recursive:true })
    const evidence = await dynamic(await ctx.newPage(), candidate, engine === 'chromium')
    await writeFile(output + '/' + engine + '-motion.json', JSON.stringify(evidence,null,2))
    await ctx.close()
  } finally { await browser.close() }
}

// Compare the two actor paths at a fixed quality and population, then verify fallback.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { epoch, fixtures } from './fixtures.mjs'
import { startFrames, summary } from './frames.mjs'

const [dist = 'dist', output = 'docs/evidence/presentation-v2/actors', experiment = 'cache'] = process.argv.slice(2)
const lod = experiment === 'projection'
const population = lod ? 96 : 32
const dpr = lod ? 3 : 2
const server = await preview({ build: {outDir: resolve(dist)}, preview: {host: '127.0.0.1', port: 0}, logLevel: 'silent' })
const url = 'http://127.0.0.1:' + server.httpServer.address().port
const saves = await fixtures()
const payload = Buffer.from(saves[population])
const state = JSON.parse(payload.toString()).state
const index = await readFile(join(dist,'index.html'), 'utf8')
const entry = index.match(/<script[^>]+src="([^"]+)"/)[1]
const hash = data => createHash('sha256').update(data).digest('hex')
await mkdir(output, {recursive:true})
const report = {platform:process.platform, population, viewport:[956,440], dpr, epoch,
  saveSha256:hash(payload), entry, entrySha256:hash(await readFile(join(dist,entry))), runs:[], errors:[]}
const save = () => writeFile(join(output, lod ? 'projection.json' : 'observations.json'), JSON.stringify(report, null, 1)+'\n')

async function run(browser, engine, variant) {
  const page = await browser.newPage({viewport:{width:956,height:440}, deviceScaleFactor:dpr, serviceWorkers:'block'})
  try {
    if (variant === 'broken') await page.route('**/presentation-v2-actors.svg', route => route.abort())
    // Preserve native RAF timestamps when freezing the independent model clock.
    await page.addInitScript(({epoch,lod}) => {
      Date.now = () => epoch
      if (lod) localStorage.setItem('ridgepost.quality','high')
    }, {epoch,lod})
    page.on('pageerror',e=>report.errors.push({engine,variant,message:e.message}))
    await page.goto(url+'/?qa=1&diagnostics=1&presentation=v2&disablePresentation=audio'+(variant==='direct'?'&actorCache=off':'') + (variant === 'full-density'?'&actorLod=off':''))
    await page.locator('#world[data-ready=true]').waitFor()
    await page.locator('[data-view=settings]').first().click()
    await page.locator('[data-import]').setInputFiles({name:'actors.json',mimeType:'application/json',buffer:payload})
    await page.locator('[data-action=confirm-import]').click()
    await page.locator('#panels').waitFor({state:'hidden'})
    await page.waitForFunction(n => window.__shelterSnapshot().residents.length === n, population)
    if (variant !== 'broken') await page.waitForFunction(() => window.__presentationDiagnostics().resources.actors.directFrames > 0)
    await page.waitForTimeout(1200)
    await page.evaluate(startFrames)
    await page.waitForTimeout(3200)
    const raw = await page.evaluate(()=>window.finishBenchFrames())
    let pan
    if (lod) {
      await page.evaluate(startFrames)
      for (let i=0; i<8; i++) {
        const x = i%2 ? 320 : 630
        await page.mouse.move(x,200)
        await page.mouse.down()
        await page.mouse.move(950-x,200,{steps:8})
        await page.mouse.up()
        await page.waitForTimeout(120)
      }
      const data = await page.evaluate(()=>window.finishBenchFrames())
      pan = {summary:summary(data.drawn),drawIntervals:data.drawn}
    }
    const result = await page.evaluate(()=>{
      const a = JSON.parse(document.querySelector('#world').dataset.layout).anims
      const canvas = document.querySelector('#world canvas')
      return {actors:window.__presentationDiagnostics().resources.actors, visible:a,
        backing:[canvas.width,canvas.height], css:[canvas.clientWidth,canvas.clientHeight]}
    })
    assert.deepEqual(result.backing, result.css.map(n => n*dpr))
    if (variant === 'projected') assert.equal(result.actors.density,1)
    if (variant === 'full-density') assert.equal(result.actors.density,3)
    const visible = Object.entries(result.visible)
    assert.ok(visible.length > 0)
    let equipped = 0
    for (const [id,actor] of visible) {
      const owned = state.items.filter(item => item.holderId === id)
      for (const item of owned) {
        assert.ok(actor.weapon === item.kind || actor.outfit === item.kind)
        equipped++
      }
    }
    assert.ok(equipped > 0)
    const stats = result.actors
    if (variant === 'broken') {
      assert.ok(stats.failures > 0 && stats.bytes === 0)
      assert.ok(visible.every(([,a])=>!a.modular))
    } else {
      assert.equal(stats.failures, 0)
      assert.ok(visible.some(([,a])=>a.modular))
      assert.ok(stats.cacheBytes <= stats.cacheCapBytes)
      if (variant === 'hybrid') assert.ok(stats.strips > 0 && stats.cachedFrames > 0)
      if (variant === 'direct') assert.equal(stats.strips,0)
    }
    if (variant === 'hybrid' || variant === 'projected') {
      await page.screenshot({path:join(output,engine+'-overview.png')})
      const fightRooms = state.incidents.filter(i => i.type === 'infestation').map(i => i.roomId)
      const guard = state.residents.find(r => fightRooms.includes(r.roomId) && state.items.some(i => i.holderId === r.id))
      assert.ok(guard)
      await page.locator('[data-view=people]').first().click()
      await page.locator('[data-resident="' + guard.id + '"]').first().click()
      await page.locator('[data-room="' + guard.roomId + '"]').click()
      await page.locator('[data-action=focus]').click()
      const zoom = page.locator('[data-camera=plus]')
      for (let i = 0; i < 8; i++) await zoom.dispatchEvent('click')
      await page.waitForTimeout(350)
      if (lod) await page.waitForFunction(()=>window.__presentationDiagnostics().resources.actors.density === 3)
      const world = page.locator('#world')
      const box = await world.boundingBox()
      const position = await world.evaluate((el,id)=>JSON.parse(el.dataset.layout).residents[id],guard.id)
      if (position) {
        const x = box.x + box.width*.5, y = box.y + box.height*.22
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(x + box.width*.28 - position.x, y, {steps:8})
        await page.mouse.up()
        await page.waitForTimeout(200)
      }
      await page.screenshot({path:join(output,engine+'-equipped.png')})
    }
    await page.locator('[data-view=settings]').first().click()
    await page.locator('#presentation-mode').selectOption('classic')
    await page.waitForFunction(()=>window.__presentationDiagnostics().resources.actors.bytes === 0)
    const after = await page.evaluate(()=>window.__presentationDiagnostics().resources.actors)
    assert.deepEqual(await page.evaluate(()=>window.__shelterSnapshot()),state)
    report.runs.push({engine,version:browser.version(),variant,visible:visible.length,equipped,stats,after,backing:result.backing,pan,
      summary:summary(raw.drawn),drawIntervals:raw.drawn,rafIntervals:raw.stream})
  } finally { await page.close() }
}

try {
  for (const [engine,backend] of [['chromium',chromium],['webkit',webkit]]) {
    const browser = await backend.launch()
    try {
      for (const variant of (lod ? ['full-density','projected','projected','full-density'] : ['direct','hybrid','broken'])) {
        try { await run(browser,engine,variant) }
        catch (e) { report.errors.push({engine,variant,message:String(e.stack)}) }
        await save()
      }
    } finally { await browser.close() }
  }
  assert.equal(report.errors.length, 0, JSON.stringify(report.errors))
} finally { await server.close() }

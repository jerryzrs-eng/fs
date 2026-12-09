// node scripts/presentation-bench/run.mjs ENGINE matrix|soak|capture OUTPUT [BUILT_DIRECTORY]
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, statfs, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { performance } from 'node:perf_hooks'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { epoch, fixtures } from './fixtures.mjs'
import { browserMemory } from './memory.mjs'
import { startFrames, summary } from './frames.mjs'

const [engine, experiment, output, dist = 'dist'] = process.argv.slice(2)
assert.ok(['matrix','soak','capture'].includes(experiment) && output && ['chromium','webkit'].includes(engine))
const builds = await fixtures()
await mkdir(output, { recursive: true })
const server = await preview({ build: { outDir: resolve(dist) }, preview: { host:'127.0.0.1', port:0 }, logLevel:'silent' })
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const index = await readFile(join(dist,'index.html'), 'utf8')
const entry = index.match(/<script[^>]+src="([^"]+)"/)[1]
const digest = createHash('sha256').update(await readFile(join(dist,entry))).digest('hex')
const zipSha256 = process.env.BENCH_ZIP
  ? createHash('sha256').update(await readFile(process.env.BENCH_ZIP)).digest('hex')
  : null
const report = { experiment, engine, platform: process.platform, entry, sha256:digest, zipSha256, results:[], errors:[] }
const file = join(output, [process.platform,engine,experiment].join('-') + '.json.gz')
async function save() {
  await writeFile(file + '.tmp',gzipSync(JSON.stringify(report)))
  await rename(file + '.tmp', file)
}
const click = (p, sel) => p.locator(sel).first().dispatchEvent('click')
const settings = p => click(p,'[data-view=settings]')
const close = p => click(p,'[data-action=close]:visible')
const sampleLength = Number(process.env.BENCH_SAMPLE_MS ?? 2200)
async function snapshot(page, cdp) {
  const data = await page.evaluate(() => {
    const c = document.querySelector('#world canvas')
    return { diagnostics:window.__presentationDiagnostics?.(), css:[c.clientWidth,c.clientHeight], backing:[c.width,c.height],
      rotated:document.documentElement.hasAttribute('data-rotated'), crew:document.querySelector('.crew-count').textContent,
      audioDecodeMs:window.benchDecode.slice(), sw:document.documentElement.dataset.offline }
  })
  if (cdp) {
    data.js = await cdp.send('Runtime.getHeapUsage')
    data.dom = await cdp.send('Memory.getDOMCounters')
  }
  return data
}
async function switchMode(page, mode) {
  await settings(page)
  await page.locator('#presentation-mode').selectOption(mode)
  await page.waitForFunction(m => window.__presentationDiagnostics().mode === m, mode)
  await close(page)
}
async function drag(page, backwards) {
  const {width,height} = page.viewportSize()
  const from = backwards ? .70 : .30, to = backwards ? .30 : .70
  await page.mouse.move(width*from,height*.42)
  await page.mouse.down()
  await page.mouse.move(width*to,height*.37,{steps:4})
  await page.mouse.up()
}
async function equip(page, itemId) {
  await click(page,'[data-view=storage]')
  await click(page,'[data-action=issued]')
  await click(page,'[data-item-id="'+itemId+'"]')
  await click(page,'[data-action=choose-holder]')
  await click(page,'[data-item-target]:enabled')
  await page.locator('[data-equipment-detail]').waitFor()
  await close(page)
}
async function assign(page, resident, room) {
  await click(page,'[data-view=people]')
  await click(page,'[data-resident="'+resident+'"]')
  await click(page,'[data-action=assign-picker]')
  await click(page,'[data-assign-room="'+room+'"]:enabled')
  await page.locator('[data-action=assign-picker]').waitFor()
  await close(page)
}
// Take host measurements outside the renderer. A crashed or blocked page can
// no longer answer an evaluate call. These reads never run on the frame path.
async function hostStatus(pid) {
  const processes = await browserMemory(pid).catch(() => null)
  if (process.platform !== 'linux') return { processes }
  const read = name => readFile('/sys/fs/cgroup/' + name, 'utf8').then(s => s.trim()).catch(() => null)
  const [events, current, limit, shm] = await Promise.all([
    read('memory.events'), read('memory.current'), read('memory.max'), statfs('/dev/shm').catch(() => null),
  ])
  return { processes, events, current, limit, shmFreeBytes: shm && shm.bavail * shm.bsize }
}
async function run(population, viewport, dpr, mode, scenario) {
  const quality = ['','economy','balanced','high'][dpr]
  const saveFile = builds[scenario === 'base' ? population : scenario]
  const seed = JSON.parse(saveFile).state
  const base = { population, viewport, dpr, quality, mode, scenario, schema:seed.version,
    saveSha256:createHash('sha256').update(saveFile).digest('hex'), raidPhase:seed.raid?.phase ?? 'idle', rooms:seed.rooms.length, floors:Math.max(...seed.rooms.map(r=>r.y))+1,
    initialFires:seed.incidents.filter(i=>i.type==='fire').length, initialInfestations:seed.incidents.filter(i=>i.type==='infestation').length }
  const result = { ...base, samples:[] }
  report.results.push(result)
  const service = await ({chromium,webkit}[engine]).launchServer({
    executablePath: engine === 'webkit' ? process.env.WEBKIT_BINARY : undefined,
  })
  // A compositor hang can block evaluate() or context.close(), outside locator timeouts.
  // Scope termination to this case's browser so other samples and upload can finish.
  let stage = 'connect'
  let crashCapture
  let timedOut = false
  const watchdog = setTimeout(() => {
    timedOut = true
    void service.kill().catch(() => {})
  }, experiment === 'soak' ? (Number(process.env.BENCH_MINUTES ?? 15) + 3) * 60000 : 90000)
  const browser = await ({chromium,webkit}[engine]).connect(service.wsEndpoint())
  const pid = service.process().pid
  let context
  try {
    report.version = browser.version()
    result.browserEmpty = await browserMemory(pid)
    if (engine === 'webkit') result.hostAtStart = await hostStatus(pid)
    context = await browser.newContext({viewport, screen:viewport, isMobile:true, hasTouch:true, deviceScaleFactor:dpr, locale:'zh-CN',
      recordVideo:experiment==='capture'?{dir:output, size:viewport}:undefined })
    await context.addInitScript(({quality,epoch,live})=>{
      const start=performance.now()
      Date.now=()=>epoch+(live?Math.floor(performance.now()-start):0)
      localStorage.setItem('ridgepost.quality',quality)
      window.benchDecode=[]
      const prototype = (window.AudioContext || window.webkitAudioContext)?.prototype
      if (prototype) {
        const original=prototype.decodeAudioData
        prototype.decodeAudioData=function(...args){
          const begun=performance.now()
          const promise=original.apply(this,args)
          promise?.then(()=>window.benchDecode.push(performance.now()-begun),()=>{})
          return promise
        }
      }
    }, {quality,epoch,live:experiment!=='matrix'})
    const page = await context.newPage()
    const cdp = engine==='chromium' ? await context.newCDPSession(page) : null
    page.setDefaultTimeout(20000)
    page.on('pageerror',e=>report.errors.push({...base,error:e.message}))
    page.on('crash', () => {
      const error = { ...base, error:'page crashed', stage, at:new Date().toISOString(), watchdogFired:timedOut }
      report.errors.push(error)
      crashCapture = (async () => {
        error.host = await hostStatus(pid)
        // This case cannot recover a crashed page. Keep the original event and
        // remaining samples, then allow the next independent case to run.
        await service.kill().catch(() => {})
      })()
    })
    const started=performance.now()
    const query = new URLSearchParams(process.env.BENCH_QUERY)
    query.set('presentation', mode)
    query.set('diagnostics', '1')
    result.query = query.toString()
    stage = 'boot'
    await page.goto(origin + '/?' + query)
    await page.locator('#world[data-ready=true]').waitFor()
    result.readyMs=performance.now()-started
    const initial=await snapshot(page,cdp)
    if (process.env.BENCH_BASELINE !== '1') assert.equal(initial.diagnostics?.mode,mode)
    await page.locator('[data-view=settings]').first().click()
    stage = 'save import'
    const importing=performance.now()
    await page.locator('[data-import]').setInputFiles({name:'bench.json',mimeType:'application/json',buffer:Buffer.from(saveFile)})
    await click(page,'[data-action=confirm-import]')
    await page.locator('#panels').waitFor({state:'hidden'})
    await page.waitForFunction(n=>document.querySelector('.crew-count').textContent.startsWith(n+'/'),population)
    result.importMs=performance.now()-importing
    await page.waitForTimeout(300)
    const measure=async (name,action) => {
      stage = name
      await page.evaluate(startFrames)
      await action()
      const raw=await page.evaluate(()=>window.finishBenchFrames())
      const state=await snapshot(page,cdp)
      assert.deepEqual(state.backing,state.css.map(n=>n*dpr),'requested canvas DPR changed')
      assert.equal(state.rotated,viewport.height>viewport.width)
      assert.ok(raw.drawn.length>0,'no visible canvas draws')
      result.samples.push({name, ...state, memory:await browserMemory(pid), frames:summary(raw.stream), draws:summary(raw.drawn), raw})
      await save()
    }
    if (experiment === 'matrix') {
      await measure('stationary',()=>page.waitForTimeout(sampleLength))
      await measure('pan-zoom',async()=>{
        const until=performance.now()+sampleLength
        let i=0
        while(performance.now()<until) {
          await drag(page,i%2===1)
          await click(page,'[data-camera=' + (i%6<3?'minus':'plus') + ']')
          await page.waitForTimeout(75)
          i++
        }
      })
    } else if (experiment === 'soak') {
      const minutes=Number(process.env.BENCH_MINUTES ?? 15)
      result.started=new Date().toISOString()
      const start=performance.now()
      const item=seed.items.find(it=>it.holderId && it.kind==='signalPistol') ?? seed.items.find(it=>it.holderId)
      const worker=seed.residents.find(p=>!seed.incidents.some(e=>e.roomId===p.roomId))
      const targets = seed.rooms.filter(r => ['water','power'].includes(r.kind)
        && !seed.incidents.some(e => e.roomId === r.id) && r.id !== worker.roomId
        && seed.residents.filter(p => p.roomId === r.id).length < 2 * r.size)
      const workplaces = [targets[0],targets.find(r => r.y !== targets[0]?.y)]
      assert.ok(workplaces.every(Boolean), 'fixture must have staffed rooms with free slots on two floors')
      for (let i=0;i<minutes;i++) {
        await measure('minute-'+(i+1),async()=>{
          await drag(page,i%2===1)
          await click(page,'[data-camera='+['minus','plus','target'][i%3]+']')
          if(i%3===1) {
            await settings(page)
            await click(page,'[data-quality=economy]')
            await click(page,'[data-quality='+quality+']')
            await close(page)
          }
          if(i%3===2) {
            await switchMode(page,'classic')
            result.afterRelease={ ...await snapshot(page,cdp),memory:await browserMemory(pid) }
            await switchMode(page,'v2')
          }
          if(i%3===0) {
            for(let swap=0;swap<4;swap++) await equip(page,item.id)
            await assign(page,worker.id,workplaces[(i/3)%workplaces.length].id)
          }
          await page.waitForTimeout(Math.max(1000, start+(i+1)*60000-performance.now()))
        })
      }
      result.durationMs=performance.now()-start
    } else {
      await page.screenshot({path:join(output,engine+'-'+mode+'-overview.png')})
      for(let i=0;i<3;i++) await click(page,'[data-camera=plus]')
      await page.waitForTimeout(2000)
      await page.screenshot({path:join(output,engine+'-'+mode+'-detail.png')})
      for(let i=0;i<5;i++){await drag(page,i%2===1);await page.waitForTimeout(1000)}
      const video=page.video()
      await context.close()
      context=null
      await video.saveAs(join(output,engine+'-'+mode+'-continuous.webm'))
    }
    if(context && process.env.BENCH_BASELINE!=='1' && mode==='v2') {
      stage = 'release to classic'
      await switchMode(page,'classic')
      await page.waitForTimeout(500)
      result.release={...await snapshot(page,cdp),memory:await browserMemory(pid)}
      const released = result.release.diagnostics
      assert.equal(released.memoryEstimate.candidateCacheBytes, 0, 'V2 visual caches after switching to Classic')
      assert.ok(released.features.audio, 'shared audio remains enabled in Classic')
    }
  } finally {
    await crashCapture
    try { await context?.close(); result.closed=await browserMemory(pid) }
    finally {
      try { await browser.close(); await service.close() }
      finally {
        clearTimeout(watchdog)
        if (timedOut) report.errors.push({ ...base, error:'case watchdog expired, browser terminated', stage })
      }
    }
    await save()
  }
}
try {
  const variants=experiment==='matrix' ? [[8,956,440,1],[16,740,360,2],[32,440,956,3],[64,956,440,2],[96,740,360,3],[96,956,440,1],[96,740,360,3,'siege']]
    : [[96,956,440,2,'warning']]
  for (const [n,width,height,dpr,scenario='base'] of variants) for (const mode of (process.env.BENCH_MODES?.split(',')??(experiment==='matrix'?['classic','v2']:['v2']))) {
    if (process.env.BENCH_CASE && process.env.BENCH_CASE !== [n,dpr].join('-')) continue
    try { await run(n,{width,height},dpr,mode,scenario) }
    catch(e) { report.errors.push({n,width,height,dpr,mode,scenario,error:String(e)}); console.error(n,mode,e.message); await save() }
  }
} finally { await server.close(); await save() }
console.log(file,report.results.length,'cases',report.errors.length,'errors')
if(report.errors.length) process.exitCode=1

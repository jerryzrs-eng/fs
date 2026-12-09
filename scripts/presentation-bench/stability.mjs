// Run against an extracted Production ZIP. Save every step outside the page, including failures.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, mkdir, appendFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { preview } from 'vite'
import { webkit } from 'playwright'
import { fixtures } from './fixtures.mjs'
import { browserMemory } from './memory.mjs'
import { startFrames, summary } from './frames.mjs'

const [dist, output, fixture = 'base', mode = 'v2', minutesText = '15', disabled = ''] = process.argv.slice(2)
const minutes = Number(minutesText)
assert.ok(dist && output && minutes > 0 && ['v2','classic'].includes(mode))
const zip = process.env.BENCH_ZIP
assert.ok(zip, 'Pass the measured archive in BENCH_ZIP')
const sha = data => createHash('sha256').update(data).digest('hex')
const save = ['base','warning'].includes(fixture) ? (await fixtures())[fixture === 'base' ? 96 : 'warning'] : await readFile(fixture,'utf8')
const seed = JSON.parse(save).state
assert.equal(seed.residents.length, 96)
const site = await preview({configFile:false, build:{outDir:resolve(dist)}, preview:{host:'127.0.0.1',port:0},logLevel:'silent'})
const service = await webkit.launchServer({executablePath:process.env.WEBKIT_BINARY})
const browser = await webkit.connect(service.wsEndpoint())
const pid = service.process().pid
const started = performance.now()
await mkdir(output,{recursive:true})
const log = join(output,'events.jsonl')
let step = 'init'
const record = (kind,data={}) => appendFile(log,JSON.stringify({kind,step,ms:Math.round(performance.now()-started),...data})+'\n')
let failure
let closing = false
service.process().once('exit',(code,signal) => { void record('process-exit',{code,signal,closing}) })
const context = await browser.newContext({viewport:{width:956,height:440},screen:{width:956,height:440},deviceScaleFactor:3,isMobile:true,hasTouch:true})
// Preserve native timers. The relative wall clock begins at the save's own epoch on every fresh context.
await context.addInitScript(epoch=>{
  const start=performance.now()
  Date.now=()=>epoch+Math.floor(performance.now()-start)
  localStorage.setItem('ridgepost.quality','high')
}, seed.lastTick)
const page = await context.newPage()
page.setDefaultTimeout(15000)
page.on('console', message=>{
  if (message.text().startsWith('lifecycle ')) void record('browser-mark',{text:message.text()})
})
// This probe never alters a listener or the model. The late listener below
// distinguishes dispatch return from time spent waiting on the driver to enter JS.
await page.addInitScript(()=>{
  for(const name of ['pagehide','pageshow','visibilitychange']){
    const target=name==='visibilitychange'?document:window
    target.addEventListener(name,e=>console.debug('lifecycle '+JSON.stringify({
      name,trusted:e.isTrusted,persisted:e.persisted,visibility:document.visibilityState,at:performance.now(),
    })),{capture:true})
  }
})
page.on('crash',()=>{failure='page-crash';void record('page-crash')})
page.on('pageerror',e=>{failure=e.message;void record('pageerror',{error:e.message})})
const click = selector => page.locator(selector).first().dispatchEvent('click')
const prefs = () => click('[data-view=settings]')
const close = () => click('[data-action=close]:visible')
const inspect = () => page.evaluate(()=>{
  const c=document.querySelector('#world canvas')
  const d=window.__presentationDiagnostics()
  return {mode:d.mode,features:d.features,memory:d.memoryEstimate,scene:d.resources.scene,actors:d.resources.actors,
    audio:d.resources.audio.state,voices:d.resources.audio.voices,clock:window.__clockDiagnostics?.(),visibility:document.visibilityState,
    css:[c.clientWidth,c.clientHeight],backing:[c.width,c.height],deviceDpr:devicePixelRatio}
})
async function bounded(name,fn) {
  step=name
  await record('begin',{memory:await browserMemory(pid)})
  let timer
  try {
    return await Promise.race([fn(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error(name+' unresponsive for 20s')),20000)
    })])
  } finally {clearTimeout(timer)}
}
async function lifecycle(i) {
  const data=await bounded('pagehide-'+i, async()=>{
    await page.evaluate(()=>{
      const ctx=document.querySelector('#world canvas').getContext('2d')
      const orig=ctx.drawImage
      let count=0
      ctx.drawImage=function(...args){count++;return orig.apply(this,args)}
      window.endHiddenDrawCount=()=>{ctx.drawImage=orig;return count}
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    })
    await delay(1200)
    return {...await inspect(),hiddenDraws:await page.evaluate(()=>window.endHiddenDrawCount())}
  })
  await record('hidden',data)
  await bounded('pageshow-'+i,async()=>{
    await page.evaluate(()=>{
      console.debug('lifecycle dispatch-enter '+performance.now())
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
      console.debug('lifecycle dispatch-return '+performance.now())
    })
    await record('shown',await inspect())
    await prefs()
    await page.locator('#presentation-mode').waitFor()
    await close()
  })
  if(process.env.STABILITY_FIXED==='1') {
    assert.equal(data.hiddenDraws,0)
    assert.equal(data.clock.suspended,true)
    assert.equal(data.clock.pending,0)
    assert.equal(data.voices,0)
  }
}
try {
  await record('input',{fixture,mode,disabled,minutes,browser:browser.version(),zipSha256:sha(await readFile(zip)),saveSha256:sha(save),raid:seed.raid?.phase??null,rooms:seed.rooms.length})
  const url=new URL('http://127.0.0.1:'+site.httpServer.address().port)
  url.search=new URLSearchParams({presentation:mode,disablePresentation:disabled,diagnostics:'1'})
  await bounded('boot-import',async()=>{
    await page.goto(url.href)
    await page.locator('#world[data-ready=true]').waitFor()
    await page.locator('[data-view=settings]').first().click()
    await page.locator('[data-import]').setInputFiles({name:'stability.json',mimeType:'application/json',buffer:Buffer.from(save)})
    await click('[data-action=confirm-import]')
    await page.locator('#panels').waitFor({state:'hidden'})
    await page.waitForFunction(()=>document.querySelector('.crew-count').textContent.startsWith('96/'))
  })
  // Headless engines may leave both tabs visible. Only a trusted visibility
  // transition is evidence of a browser background/foreground cycle.
  await bounded('tab-foreground',async()=>{
    const other=await context.newPage()
    try {
      await other.goto('about:blank')
      await other.bringToFront()
      await delay(400)
      const away=await page.evaluate(()=>document.visibilityState)
      await page.bringToFront()
      await delay(400)
      const back=await page.evaluate(()=>document.visibilityState)
      await record('tab-visibility',{away,back,observed:away==='hidden' && back==='visible'})
    } finally {await other.close()}
  })
  const runStart=performance.now()
  for(let i=1;i<=Math.ceil(minutes);i++){
    await bounded('interaction-'+i,async()=>{
      await page.evaluate(startFrames)
      for(let k=0;k<6;k++){
        const left=k%2===0
        await page.mouse.move(left?300:650,190)
        await page.mouse.down()
        await page.mouse.move(left?650:300,155,{steps:4})
        await page.mouse.up()
        await click('[data-camera='+(left?'plus':'minus')+']')
      }
      await prefs()
      for(const q of ['economy','balanced','high']) await click('[data-quality='+q+']')
      if(i%3===0 && mode==='v2'){
        await page.locator('#presentation-mode').selectOption('classic')
        await page.waitForFunction(()=>window.__presentationDiagnostics().memoryEstimate.candidateCacheBytes===0)
        await record('classic-release',{...await inspect(),process:await browserMemory(pid)})
        await page.locator('#presentation-mode').selectOption('v2')
      }
      await close()
    })
    await delay(Math.max(0,runStart+Math.min(i,minutes)*60000-performance.now()))
    const data=await bounded('sample-'+i,async()=>{
      const raw=await page.evaluate(()=>window.finishBenchFrames())
      const state=await inspect()
      assert.deepEqual(state.backing,state.css.map(n=>n*3))
      assert.ok(raw.drawn.length)
      return {...state,draws:summary(raw.drawn),process:await browserMemory(pid),raw}
    })
    await record('sample',data)
    if(i===1 || i%3===0) await lifecycle(i)
    if(failure) throw Error(failure)
  }
  await record('success',{durationMs:Math.round(performance.now()-runStart)})
} catch(e) {
  await record('failure',{error:String(e),pageClosed:page.isClosed(),connected:browser.isConnected(),memory:await browserMemory(pid)})
  process.exitCode=1
} finally {
  closing=true
  await service.kill().catch(()=>{})
  await site.close()
}

// Supplementary fixed-time WebKit control: duplicate notifications at the same state boundary.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [dist, fixture, out] = process.argv.slice(2)
const require = createRequire(resolve('package.json'))
const { webkit } = require('playwright')
const { preview } = await import(pathToFileURL(resolve('node_modules/vite/dist/node/index.js')))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const input = await readFile(fixture)
assert.equal(hash(input), '794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997')
const site = await preview({ configFile: false, base: '/fs/', build: {outDir:resolve(dist)}, preview:{ host:'127.0.0.1',port:0 }, logLevel:'silent' })
const result = {fixture:hash(input), samples:[]}
let browser
try {
  browser = await webkit.launch({ executablePath:process.env.WEBKIT_BINARY })
  const ctx = await browser.newContext({viewport:{width:956,height:440},deviceScaleFactor:2,isMobile:true,hasTouch:true})
  await ctx.addInitScript(epoch => {
    Date.now = () => epoch
    const graphs = []
    const Audio = window.AudioContext
    window.AudioContext = class extends Audio { constructor(...args) { super(...args); graphs.push(this) } }
    window.auditNodes = () => graphs.map((graph,index) => ({id:index+1,state:graph.state}))
  }, JSON.parse(input).state.lastTick)
  const page = await ctx.newPage()
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{ result.pageError=String(e) })
  page.on('crash',()=>{ result.crashed=true })
  const click = selector => page.locator(selector).first().click()
  await page.goto('http://127.0.0.1:'+site.httpServer.address().port+'/fs/?qa=1&presentation=v2')
  await page.locator('#world[data-ready=true]').waitFor()
  const entry = await page.locator('script[type=module][src]').getAttribute('src')
  result.bundle = hash(await (await page.request.get(new URL(entry,page.url()).href)).body())
  assert.equal(result.bundle,'0145619f752e1eff9997f4279f6a545f60ab4e59a80f5cbc5e504ad713136dd8')
  await click('[data-view=settings]')
  await page.locator('[data-import]').setInputFiles(fixture)
  await click('[data-action=confirm-import]')
  await page.waitForFunction(()=>window.__shelterSnapshot().residents.length===96)
  await click('[data-view=settings]')
  await page.locator('[data-audio-channel=BGM]').fill('37')
  await click('[data-action=close]:visible')
  const sample = async label => {
    const value = await page.evaluate(()=>({clock:__clockDiagnostics(),graphs:auditNodes(),
      state:JSON.stringify(__shelterSnapshot()), preferences:JSON.parse(localStorage.getItem('ridgepost.audio.v2')),
      audio:__presentationDiagnostics().resources.audio}))
    value.state=hash(value.state)
    result.samples.push({label,...value})
    return value
  }
  const first = await sample('foreground')
  assert.equal(first.preferences.BGM,.37)
  assert.equal(first.graphs.filter(g=>g.state==='running').length,1)
  await page.evaluate(()=>{for(let i=0;i<2;i++)window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))})
  await page.waitForFunction(()=>auditNodes().every(g=>g.state==='closed'))
  const hidden = await sample('hidden-twice')
  assert.equal(hidden.audio.voices,0)
  assert.equal(hidden.clock.suspended,true)
  await page.evaluate(()=>{for(let i=0;i<2;i++)window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))})
  await click('[data-view=settings]')
  await page.waitForFunction(()=>__presentationDiagnostics().resources.audio.state==='running')
  const shown = await sample('shown-twice-and-gesture')
  assert.equal(shown.graphs.length,first.graphs.length+1)
  assert.equal(shown.graphs.filter(g=>g.state==='running').length,1)
  assert.equal(shown.clock.suspended,false)
  assert.equal(shown.clock.pending,0)
  for(const stage of [hidden,shown]) {
    assert.equal(stage.state,first.state)
    assert.deepEqual(stage.preferences,first.preferences)
  }
  assert.ok(!result.pageError && !result.crashed)
  result.pass=true
} catch (error) {
  result.error=String(error)
  process.exitCode=1
} finally {
  await writeFile(out,JSON.stringify(result,null,2)+'\n')
  await browser?.close()
  await site.close()
}

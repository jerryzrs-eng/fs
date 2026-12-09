// Repeat live renderer switches against the packaged production entry point.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { preview } from 'vite'

const [output, dist = 'dist'] = process.argv.slice(2)
if (!output) throw new Error('Pass a report path and optionally the extracted Production directory')
const server = await preview({configFile:false,build:{outDir:resolve(dist)},preview:{host:'127.0.0.1',port:0}, logLevel:'silent'})
const browser = await chromium.launch()
try {
  const page = await browser.newPage({viewport:{width:956,height:440},deviceScaleFactor:2})
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  await page.addInitScript(() => {
    Date.now = () => 1800000000000
    const register = window.setInterval
    window.addedIntervals = 0
    window.setInterval = function(...args) {
      window.addedIntervals++
      return register.apply(this,args)
    }
  })
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?qa=1')
  await page.waitForFunction(()=>document.querySelector('#world')?.dataset.layout)
  await page.locator('[data-camera=plus]').click()
  await page.locator('[data-view=settings]').click()
  await page.locator('[data-motion=off]').click()
  await page.locator('[data-quality=high]').click()
  await page.waitForFunction(() => {
    const audio = window.__presentationDiagnostics().resources.audio
    return audio.state === 'running' && audio.voices > 0
  })
  const source = await page.locator('.game-version').innerText()
  const bundle = await page.locator('script[type=module][src]').getAttribute('src')
  const bundleResponse = await page.request.get(new URL(bundle, page.url()).href)
  const bundleSha256 = createHash('sha256').update(await bundleResponse.body()).digest('hex')
  async function inspect() {
    const listeners = {}
    for (const selector of ['window','document','document.querySelector("#world")','document.querySelector("#panels")']) {
      const {result} = await cdp.send('Runtime.evaluate',{expression:selector})
      const rows = (await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId})).listeners
      listeners[selector] = rows.map(r => r.type).sort()
      await cdp.send('Runtime.releaseObject',{objectId:result.objectId})
    }
    const data = await page.evaluate(async ()=>{
      const revision = await new Promise((ok,fail) => {
        const request = indexedDB.open('ridgepost-shelter')
        request.onerror = () => fail(request.error)
        request.onsuccess = () => {
          const db = request.result
          const op = db.transaction('saves').objectStore('saves').get('revision')
          op.onsuccess = () => { db.close(); ok(op.result) }
          op.onerror = () => { db.close(); fail(op.error) }
        }
      })
      const {rooms,zoom} = JSON.parse(document.querySelector('#world').dataset.layout)
      return {rooms, zoom, revision, mixer:localStorage.getItem('ridgepost.audio.v2'), state:window.__shelterSnapshot(), intervals:window.addedIntervals,
        quality:localStorage.getItem('ridgepost.quality'), motion:localStorage.getItem('ridgepost.motion'),
        canvases:document.querySelectorAll('#world canvas').length}
    })
    const stateSha256 = createHash('sha256').update(JSON.stringify(data.state)).digest('hex')
    return { ...data, state:undefined, stateSha256, listeners }
  }
  const before = await inspect()
  assert.equal(before.canvases,1)
  for (let cycle=0;cycle<12;cycle++) {
    await page.locator('#presentation-mode').selectOption('v2')
    await page.waitForFunction(()=>window.__presentationDiagnostics().resources.actors.textures > 0)
    await page.locator('#presentation-mode').selectOption('classic')
    await page.waitForFunction(()=>window.__presentationDiagnostics().memoryEstimate.candidateCacheBytes === 0)
    const shared = await page.evaluate(() => window.__presentationDiagnostics())
    assert.equal(shared.resources.audio.state,'running')
    assert.ok(shared.features.audio && shared.resources.audio.voices > 0)
    assert.ok(shared.memoryEstimate.sharedAudioBytes > 0)
    assert.deepEqual(await inspect(),before)
  }
  assert.deepEqual(errors,[])
  await writeFile(output,JSON.stringify({browser:browser.version(),source,bundleSha256,cycles:12,before,errors},null,2)+'\n')
} finally { await browser.close(); await server.close() }

// Repeat live renderer switches against the packaged production entry point.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:0}, logLevel:'silent'})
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
  await page.waitForTimeout(300)
  async function inspect() {
    const listeners = {}
    for (const selector of ['window','document','document.querySelector("#world")','document.querySelector("#panels")']) {
      const {result} = await cdp.send('Runtime.evaluate',{expression:selector})
      const rows = (await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId})).listeners
      listeners[selector] = rows.map(r => r.type).sort()
      await cdp.send('Runtime.releaseObject',{objectId:result.objectId})
    }
    const data = await page.evaluate(()=>{
      const {rooms,zoom} = JSON.parse(document.querySelector('#world').dataset.layout)
      return {rooms, zoom, state:window.__shelterSnapshot(), intervals:window.addedIntervals,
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
    assert.deepEqual(await inspect(),before)
  }
  assert.deepEqual(errors,[])
  await writeFile(process.argv[2],JSON.stringify({browser:browser.version(),cycles:12,before,errors},null,2)+'\n')
} finally { await browser.close(); await server.close() }

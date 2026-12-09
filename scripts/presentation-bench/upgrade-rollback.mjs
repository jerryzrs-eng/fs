// Same origin, persistent Chromium profile, shipped ZIPs and the independent 96-person save.
// node scripts/presentation-bench/upgrade-rollback.mjs PRIOR_ZIP FIXED_ZIP DA_SAVE
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'

const [oldZip, newZip, saveFile] = process.argv.slice(2)
const sha = data => createHash('sha256').update(data).digest('hex')
const save = await readFile(saveFile)
const expected = JSON.parse(save).state
const manifest = JSON.parse(await readFile('delivery/v0.3.3-unified.json'))
const archives = [await readFile(oldZip), await readFile(newZip)].map(sha)
assert.equal(sha(save), '794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997')
assert.deepEqual(archives, ['5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182', manifest.production.sha256])
const work = await mkdtemp(join(tmpdir(), 'ridgepost-upgrade-'))
const roots = ['old','candidate'].map(name => join(work,name))
;[oldZip,newZip].forEach((file,i) => execFileSync('python3',['-m','zipfile','-e',file,roots[i]]))
const types = {'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ogg':'audio/ogg','.webmanifest':'application/manifest+json'}
let root = roots[0]
const server = createServer(async (req,res) => {
  try {
    const path = new URL(req.url,'http://localhost').pathname
    if (path==='/update-witness') {res.writeHead(200,{'content-type':'text/html'}).end('<title>Update witness</title>');return}
    assert.ok(root && path.startsWith('/game/'))
    const file = resolve(root, '.' + path.slice(5) + (path.endsWith('/')?'index.html':''))
    assert.ok(file.startsWith(root + '/'))
    const body = await readFile(file)
    res.writeHead(200,{'content-type': types[extname(file)] || 'application/octet-stream','cache-control':'no-cache'}).end(body)
  } catch { res.writeHead(404).end() }
})
await new Promise(done => server.listen(0,'127.0.0.1',done))
const url = 'http://127.0.0.1:'+server.address().port+'/game/?qa=1'
let context
const open = async () => {
  context = await chromium.launchPersistentContext(join(work,'profile'))
  await context.addInitScript(now => { Date.now = () => now }, expected.lastTick)
  const page = await context.newPage()
  await page.goto(url)
  await page.locator('#world[data-ready=true]').waitFor()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  return page
}
async function check(page, tag, build) {
  const state = await page.evaluate(() => window.__shelterSnapshot())
  assert.deepEqual(state, expected)
  const slots = await page.evaluate(() => new Promise((ok, fail) => {
    const open = indexedDB.open('ridgepost-shelter')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('saves','readonly'), store = tx.objectStore('saves')
      const values = ['current','backup','revision'].map(key => store.get(key))
      tx.oncomplete = () => {db.close();ok(values.map(request => request.result))}
      tx.onabort = () => {db.close();fail(tx.error)}
    }
  }))
  await page.locator('[data-view=settings]').click()
  const label = await page.locator('.game-version').innerText()
  assert.ok(label.includes(build), label)
  await page.locator('[data-action=close]:visible').first().click()
  console.log(JSON.stringify({tag, build, revision:slots[2], current:sha(slots[0]), backup:slots[1]&&sha(slots[1]), state:sha(JSON.stringify(state))}))
  return slots
}
try {
  let page = await open()
  await page.locator('[data-view=settings]').click()
  await page.locator('[data-import]').setInputFiles(saveFile)
  await page.locator('[data-action=confirm-import]').click()
  await page.waitForFunction(() => window.__shelterSnapshot().residents.length===96)
  const baseline = await check(page,'installed','9a08a64')
  for (const [next,tag,build] of [[roots[1],'upgrade',manifest.source.slice(0,7)],[roots[0],'rollback','9a08a64']]) {
    const [oldWorkerCache] = await page.evaluate(()=>caches.keys())
    root = next
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update())
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state)).toBe('installed')
    // Closing the browser process while activation is pending can boot one
    // more old client. Close every controlled tab and witness activation first.
    const witness = await context.newPage()
    await witness.goto(new URL('/update-witness',url).href)
    await page.close()
    await expect.poll(() => witness.evaluate(async oldCache => {
      const registration = await navigator.serviceWorker.getRegistration('/game/')
      const keys = await caches.keys()
      return registration?.active?.state==='activated' && !registration.waiting && keys.length===1 && !keys.includes(oldCache)
    }, oldWorkerCache)).toBe(true)
    await context.close()
    page = await open()
    assert.deepEqual(await check(page,tag,build),baseline)
    await context.close()
    root = null
    assert.equal((await fetch(url)).status,404)
    page = await open()
    assert.deepEqual(await check(page,tag+'-offline',build),baseline)
  }
} finally {
  await context?.close()
  await new Promise(done => server.close(done))
  await rm(work,{recursive:true,force:true})
}

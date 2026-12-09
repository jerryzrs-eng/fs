// Import the last complete snapshot captured by the original failed CI, once, on a cold WebKit page.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [raw,save,dist,output]=process.argv.slice(2)
const {createServer,preview}=await import(pathToFileURL(resolve('node_modules/vite/dist/node/index.js')))
const sdk=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'})
const state=JSON.parse(await readFile(raw,'utf8'))
const sha=b=>createHash('sha256').update(b).digest('hex')
let encoded
try {
  const codec=await sdk.ssrLoadModule('/src/storage/codec.ts')
  encoded=codec.encodeSave(state)
  assert.deepEqual(JSON.parse(JSON.stringify(codec.decodeSave(encoded))),state)
  await writeFile(save,encoded)
} finally {await sdk.close()}
const site=await preview({configFile:false,base:'/fs/',build:{outDir:resolve(dist)},preview:{host:'127.0.0.1',port:0},logLevel:'silent'})
const {webkit}=createRequire(resolve('package.json'))('playwright')
const receipt={source:'Playwright call@868: after, original job 148349906044',encodedSha256:sha(encoded)}
let browser
try {
  browser=await webkit.launch({executablePath:process.env.WEBKIT_BINARY})
  const page=await browser.newPage({viewport:{width:956,height:440},deviceScaleFactor:3,isMobile:true,hasTouch:true})
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{receipt.pageError=String(e)})
  page.on('crash',()=>{receipt.crash=true})
  await page.addInitScript(epoch=>{Date.now=()=>epoch},state.lastTick)
  await page.goto('http://127.0.0.1:'+site.httpServer.address().port+'/fs/?qa=1&presentation=v2')
  await page.locator('#world[data-ready=true]').waitFor()
  const src=await page.locator('script[type=module][src]').getAttribute('src')
  receipt.bundle=sha(await (await page.request.get(new URL(src,page.url()).href)).body())
  assert.equal(receipt.bundle,'0145619f752e1eff9997f4279f6a545f60ab4e59a80f5cbc5e504ad713136dd8')
  const click=selector=>page.locator(selector).first().click()
  await click('[data-view=settings]')
  await page.locator('[data-import]').setInputFiles(save)
  await click('[data-action=confirm-import]')
  await page.locator('#panels').waitFor({state:'hidden'})
  await click('button[data-view=people]')
  const id=state.residents[0].id
  await click('[data-resident="'+id+'"]')
  const radar=await page.locator('[data-radar-axis=S]').getAttribute('data-radar-value')
  assert.equal(Number(radar),state.residents[0].stats.S)
  const observed=await page.evaluate(()=>JSON.parse(JSON.stringify(__shelterSnapshot())))
  assert.deepEqual(observed,state)
  Object.assign(receipt,{mode:await page.evaluate(()=>__presentationDiagnostics().mode),schema:observed.version,
    resident:id,people:observed.residents.length,strength:Number(radar),completeStateEqual:true})
  assert.ok(!receipt.pageError && !receipt.crash && receipt.mode==='v2')
  receipt.pass=true
} catch(e) {receipt.error=String(e);process.exitCode=1}
finally {await writeFile(output,JSON.stringify(receipt,null,2)+'\n');await browser?.close();await site.close()}

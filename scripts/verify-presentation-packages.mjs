// Run after packaging to verify the actual archives, including an offline V2 cold start.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve, sep } from 'node:path'
import { chromium, webkit } from 'playwright'

const output = process.argv[2]
if (!output) throw new Error('Pass an output JSON file path')
const results = []
const mime = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml',
  '.png':'image/png', '.webmanifest':'application/manifest+json', '.flac':'audio/flac', '.wav':'audio/wav' }
async function serve(root) {
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'))
      if (!path.startsWith(root + sep)) throw Error('path')
      const body = await readFile(path)
      res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Cache-Control':'no-store' }).end(body)
    } catch { res.writeHead(404).end() }
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  return { url:'http://127.0.0.1:' + server.address().port + '/?presentation=v2&qa=1', stop:async () => {
    if (!server.listening) return
    const closed = new Promise(ok => server.close(ok))
    server.closeAllConnections()
    await closed
  } }
}

async function files(dir) {
  const entries = await readdir(dir, {recursive:true, withFileTypes:true})
  return entries.filter(e=>e.isFile()).map(e=>relative(dir,join(e.parentPath,e.name))).sort()
}
for (const variant of ['production','qa']) {
  const archive = 'delivery/ridgepost-v0.3.2-presentation-v2-' + variant + '.zip'
  const unpacked = await mkdtemp(join(tmpdir(), 'presentation-pack-'))
  try {
    execFileSync('python3',['-m','zipfile','-e',archive,unpacked])
    const dist = resolve(variant === 'qa' ? 'dist-test-console' : 'dist')
    const paths = await files(unpacked)
    assert.deepEqual(paths, await files(dist))
    for (const path of paths) assert.deepEqual(await readFile(join(unpacked,path)), await readFile(join(dist,path)))
    const sha256 = createHash('sha256').update(await readFile(archive)).digest('hex')
    for (const engine of [chromium,webkit]) {
      const site = await serve(unpacked)
      const browser = await engine.launch({headless:true})
      try {
        const context = await browser.newContext({viewport:{width:956,height:440},deviceScaleFactor:1})
        async function open() {
          const page = await context.newPage()
          await page.clock.setFixedTime(new Date('2027-01-01T10:00:00Z'))
          await page.goto(site.url)
          await page.waitForFunction(()=>window.__presentationDiagnostics?.().mode === 'v2' && document.querySelector('#world')?.dataset.layout)
          assert.equal(await page.evaluate(()=>typeof window.shelterTest === 'function'),variant === 'qa')
          return page
        }
        const online = await open()
        await online.evaluate(async () => { await navigator.serviceWorker.ready })
        await online.waitForFunction(()=>!!navigator.serviceWorker.controller)
        const snapshot = await online.evaluate(()=>window.__shelterSnapshot())
        await online.close()
        await site.stop()
        const cold = await open()
        assert.deepEqual(await cold.evaluate(()=>window.__shelterSnapshot()),snapshot)
        // All V2 resources must be readable through the installed package, even if unused at startup.
        const assets = paths.filter(p=>p.startsWith('assets/audio/') || p.includes('presentation-v2'))
        const validated = await cold.evaluate(async paths=>{
          for (const path of paths) {
            const response = await fetch(path)
            if (!response.ok || !(await response.arrayBuffer()).byteLength) throw Error(path)
          }
          return paths.length
        },assets)
        results.push({variant,browser:engine.name(),version:browser.version(),sha256,files:paths.length,offlineAssets:validated,stateEqual:true})
      } finally { await browser.close(); await site.stop() }
    }
  } finally { await rm(unpacked,{recursive:true,force:true}) }
  await writeFile(output, JSON.stringify(results,null,2)+'\n')
}

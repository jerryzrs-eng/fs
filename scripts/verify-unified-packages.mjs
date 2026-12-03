// Run after packaging to verify the actual archives, including an offline schema 6 cold start in both renderers.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve, sep } from 'node:path'
import { chromium, webkit } from 'playwright'

const [output, sourceSha] = process.argv.slice(2)
if (!output || !/^[a-f0-9]{40}$/.test(sourceSha ?? '')) {
  throw new Error('Pass an output JSON path and the exact 40-character build-source SHA')
}
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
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
  return { url:'http://127.0.0.1:' + server.address().port + '/?qa=1', stop:async () => {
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
  const archive = 'delivery/ridgepost-v0.3.3-' + variant + '.zip'
  const unpacked = await mkdtemp(join(tmpdir(), 'presentation-pack-'))
  try {
    execFileSync('python3',['-m','zipfile','-e',archive,unpacked])
    const dist = resolve(variant === 'qa' ? 'dist-test-console' : 'dist')
    const paths = await files(unpacked)
    assert.deepEqual(paths, await files(dist))
    for (const path of paths) assert.deepEqual(await readFile(join(unpacked,path)), await readFile(join(dist,path)))
    const zipSha256 = sha256(await readFile(archive))
    const localDigests = {}
    for (const path of paths.filter(path => path !== 'sw.js')) {
      localDigests[path] = sha256(await readFile(join(unpacked, path)))
    }
    const jsPaths = paths.filter(path => path.endsWith('.js') && path !== 'sw.js')
    const code = (await Promise.all(jsPaths.map(path => readFile(join(unpacked, path), 'utf8')))).join('\n')
    const commands = ['advanceRaidTo','prepareRaidReward','resetTestSave','setGateHP']
    for (const command of commands) assert.equal(code.includes(command), variant === 'qa', command)
    assert.equal(paths.some(path => path.includes('test-console')), variant === 'qa')
    for (const engine of [chromium,webkit]) {
      const site = await serve(unpacked)
      const browser = await engine.launch({headless:true})
      try {
        const context = await browser.newContext({viewport:{width:956,height:440},deviceScaleFactor:1})
        async function open(mode) {
          const page = await context.newPage()
          await page.clock.setFixedTime(new Date('2027-01-01T10:00:00Z'))
          await page.goto(site.url)
          await page.waitForFunction(()=>window.__presentationDiagnostics?.() && document.querySelector('#world')?.dataset.layout)
          assert.equal(await page.evaluate(()=>window.__presentationDiagnostics().mode),mode)
          assert.equal(await page.evaluate(()=>typeof window.shelterTest === 'function'),variant === 'qa')
          return page
        }
        const online = await open('classic')
        await online.locator('[data-view=settings]').click()
        const version = await online.locator('.game-version').innerText()
        assert.match(version, /v0\.3\.3/)
        assert.ok(version.includes('Build ' + sourceSha.slice(0,7)), version)
        assert.equal(version.includes('QA'), variant === 'qa')
        await online.locator('#presentation-mode').selectOption('v2')
        await online.evaluate(async () => { await navigator.serviceWorker.ready })
        await online.waitForFunction(()=>!!navigator.serviceWorker.controller)
        const snapshot = await online.evaluate(()=>window.__shelterSnapshot())
        await online.close()
        await site.stop()
        assert.equal(snapshot.version,6)
        await assert.rejects(fetch(site.url))
        const cold = await open('v2')
        assert.deepEqual(await cold.evaluate(()=>window.__shelterSnapshot()),snapshot)
        // Compare every installed response, including inactive artwork, fonts and compressed audio.
        const actual = await cold.evaluate(async paths => {
          const hashes = {}
          for (const path of paths) {
            const response = await fetch(path)
            if (!response.ok) throw new Error(path)
            const bytes = await crypto.subtle.digest('SHA-256', await response.arrayBuffer())
            hashes[path] = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
          }
          return hashes
        },Object.keys(localDigests))
        assert.deepEqual(actual,localDigests)
        const bundle = await cold.locator('script[type=module][src]').getAttribute('src')
        await cold.locator('[data-view=settings]').click()
        await cold.locator('#presentation-mode').selectOption('classic')
        assert.deepEqual(await cold.evaluate(()=>window.__shelterSnapshot()),snapshot)
        results.push({variant, sourceSha, browser:engine.name(), version:browser.version(), zipSha256,
          files:paths.length, bundle, bundleSha256:localDigests[bundle.replace(/^\.\//,'')],
          offlineFileHashesMatched:Object.keys(actual).length, schema:snapshot.version, stateEqual:true})
      } finally { await browser.close(); await site.stop() }
    }
  } finally { await rm(unpacked,{recursive:true,force:true}) }
  await writeFile(output, JSON.stringify(results,null,2)+'\n')
}

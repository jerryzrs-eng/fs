// Run from the clean built worktree. Arguments: full SHA, engine, evidence directory.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [sha,engine,output]=process.argv.slice(2)
const ref='2bef967ad241ec2396b1910d8ae3d8a83394270e'
const refOnly=sha===ref
assert.match(sha,/^[a-f0-9]{40}$/)
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha)
assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}),'')
const require=createRequire(resolve('package.json'))
const {chromium,webkit}=require('playwright')
const {preview,createServer}=await import(pathToFileURL(resolve('node_modules/vite/dist/node/index.js')))
const outputDir=resolve(output); mkdirSync(outputDir,{recursive:true})
const ssr=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'})
const port=await preview({preview:{host:'127.0.0.1',port:0},logLevel:'silent'})
const browser=await ({webkit,chromium})[engine].launch(engine==='webkit'&&process.env.WEBKIT_BINARY?{executablePath:process.env.WEBKIT_BINARY}:{})
const report={sha,engine,browser:browser.version(),referenceOnly:refOnly,checks:[],visual:[]}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const epoch=1800000000000
const url='http://127.0.0.1:'+port.httpServer.address().port+'/?qa=1&diagnostics=1&presentation=v2'
const game=await ssr.ssrLoadModule('/src/systems/game.ts'), codec=await ssr.ssrLoadModule('/src/storage/codec.ts')
const snap=p=>p.evaluate(()=>window.__shelterSnapshot())
const diag=p=>p.evaluate(()=>window.__presentationDiagnostics())
const click=(p,s)=>p.locator(s).first().click()
const settings=p=>click(p,'[data-view=settings]')
const close=p=>click(p,'[data-action=close]:visible')
async function mode(p,m) {
  await p.locator('#presentation-mode').selectOption(m)
  await p.waitForFunction(v=>window.__presentationDiagnostics().mode===v,m)
}
async function check(name,fn) {
  const row={name}; report.checks.push(row)
  const ctx=await browser.newContext({viewport:{width:956,height:440},deviceScaleFactor:1,serviceWorkers:name==='fault'?'block':'allow'})
  try {
    const errors=[]; await ctx.addInitScript(now=>{
      Date.now=()=>now
      window.observedRaids=[]
      window.addEventListener('ridgepost:raid-commit',e=>window.observedRaids.push(e.detail))
    },epoch)
    const p=await ctx.newPage(); p.setDefaultTimeout(15000)
    p.on('pageerror',e=>errors.push(e.message))
    let faultRequests=0
    if(name==='fault') await p.route('**/presentation-v2-actors.svg',r=>{faultRequests++;return r.abort()})
    await p.goto(url); await p.locator('#world[data-ready=true]').waitFor()
    const expected=game.createGame(epoch); expected.tutorial=99
    assert.equal(expected.version,refOnly?5:6)
    const wearer=expected.residents.find(r=>r.roomId!==null)
    assert.ok(game.perform(expected,{type:'equipItem',residentId:wearer.id,itemId:expected.items[0].id}).ok)
    assert.ok(game.receiveItem(expected,'arcCarbine').ok)
    assert.ok(game.perform(expected,{type:'equipItem',residentId:wearer.id,itemId:expected.items.at(-1).id}).ok)
    if(name==='raid') {
      const {startRaid}=await ssr.ssrLoadModule('/src/systems/raids.ts')
      for(const person of expected.residents) assert.ok(game.perform(expected,{type:'assign',residentId:person.id,roomId:null}).ok)
      expected.peakPopulation=10; assert.ok(startRaid(expected,2).ok)
    }
    await settings(p)
    await p.locator('[data-import]').setInputFiles({name:'accept.json',mimeType:'application/json',buffer:Buffer.from(codec.encodeSave(expected))})
    await click(p,'[data-action=confirm-import]'); await p.locator('#panels').waitFor({state:'hidden'})
    assert.deepEqual(await snap(p),expected); row.initialState=hash(expected)
    row.observations=await fn(p,expected)
    if(name==='fault') assert.ok(faultRequests>0)
    assert.deepEqual(errors,[]); row.result='pass'
  } catch(e) { row.result='fail'; row.error=String(e.stack) }
  finally { await ctx.close() }
}
try {
  await check('switches-audio-holders',async(p,s)=>{
    await p.waitForFunction(()=>window.__presentationDiagnostics().resources.actors.directFrames>0)
    const drawn=await p.evaluate(()=>JSON.parse(document.querySelector('#world').dataset.layout).anims)
    let compared=0
    for(const [id,actor] of Object.entries(drawn)) {
      for(const slot of ['outfit','weapon']) {
        const item=game.equipmentOf(s,id)?.[slot]?.kind
        if(item) {assert.equal(actor[slot],item); compared++}
        else assert.ok(!actor[slot],id+' has unexpected '+slot)
      }
    }
    assert.ok(compared>=2)
    await settings(p)
    const mix={master:'37',BGM:'21',Ambient:'48',SFX:'60',UI:'70'}
    for(const [key,v] of Object.entries(mix)) await p.locator('[data-audio-channel="'+key+'"]').fill(v)
    for(const q of ['economy','balanced','high']) {
      await click(p,'[data-quality='+q+']'); assert.deepEqual(await snap(p),s)
      await mode(p,'classic'); assert.deepEqual(await snap(p),s)
      await p.waitForFunction(()=>window.__presentationDiagnostics().memoryEstimate.candidateCacheBytes===0)
      await mode(p,'v2'); assert.deepEqual(await snap(p),s)
      for(const [key,v] of Object.entries(mix)) assert.equal(await p.locator('[data-audio-channel="'+key+'"]').inputValue(),v)
    }
    await close(p)
    const sounds=stats=>Object.fromEntries(Object.entries(stats).filter(([k])=>/^(resident|alarm|enemy|combat|raid)\./.test(k)))
    await p.waitForFunction(()=>window.__presentationDiagnostics().resources.audio.music==='music.daily')
    const before=await diag(p), ev=await p.evaluate(()=>window.observedRaids.length)
    const wakeCounts=[]
    for(let cycle=0;cycle<2;cycle++) {
      await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
      await p.waitForFunction(()=>window.__presentationDiagnostics().resources.audio.voices===0&&window.__presentationDiagnostics().resources.scene.chunks===0)
      await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
      await settings(p); await p.waitForFunction(()=>window.__presentationDiagnostics().resources.audio.music==='music.daily'); await close(p)
      assert.deepEqual(await snap(p),s)
      const currentAudio=(await diag(p)).resources.audio
      assert.deepEqual(sounds(currentAudio),sounds(before.resources.audio))
      assert.equal(currentAudio['music.daily'],before.resources.audio['music.daily']+cycle+1)
      wakeCounts.push({musicStarts:currentAudio['music.daily'],voices:currentAudio.voices})
      assert.equal(await p.evaluate(()=>window.observedRaids.length),ev)
    }
    await p.reload(); await p.locator('#world[data-ready=true]').waitFor()
    assert.deepEqual(await snap(p),s); await settings(p)
    for(const [k,v] of Object.entries(mix)) assert.equal(await p.locator('[data-audio-channel="'+k+'"]').inputValue(),v)
    return {mix,wakeCounts,visibleEquippedSlots:compared,finalHash:hash(await snap(p))}
  })
  await check('fault',async(p,s)=>{
    await p.waitForFunction(()=>window.__presentationDiagnostics().resources.actors.failures>0)
    await settings(p); await mode(p,'classic'); await close(p)
    assert.deepEqual(await snap(p),s)
    await click(p,'#home-recruit'); await p.waitForFunction(n=>window.__shelterSnapshot().residents.length===n+1,s.residents.length)
    return {recruited:true}
  })
  if(!refOnly) await check('raid',async(p,s)=>{
    const commits=await ssr.ssrLoadModule('/src/systems/raid-events.ts')
    const observations=[]
    for(const modeName of ['v2','classic']) {
      await settings(p); await mode(p,modeName); await close(p); assert.deepEqual(await snap(p),s)
    }
    await settings(p); await mode(p,'v2'); await close(p)
    for(const seconds of [30,10,4,4]) {
      const prev=structuredClone(s),at=s.lastTick+seconds*1000
      game.advance(s,at); const expected=commits.raidCommit(prev,s)
      const count=await p.evaluate(()=>window.observedRaids.length)
      await p.evaluate(t=>{Date.now=()=>t},at)
      await p.waitForFunction(t=>window.__shelterSnapshot().lastTick===t,at)
      assert.deepEqual(await snap(p),s)
      const events=await p.evaluate(n=>window.observedRaids.slice(n),count)
      assert.deepEqual(events,expected?[expected]:[])
      const phase=s.raid?.phase
      await p.screenshot({path:join(outputDir,engine+'-raid-'+seconds+'-'+at+'.png')})
      await p.waitForFunction(expected=>{
        const v=JSON.parse(document.querySelector('#world').dataset.layout).raid
        return v.phase===expected.phase && v.roomId===expected.roomId && v.hp===expected.gateHp && v.targetId===expected.targetId
      },s.raid)
      const view=await p.evaluate(()=>JSON.parse(document.querySelector('#world').dataset.layout).raid)
      assert.deepEqual(view.enemies.map(e=>[e.id,e.hp]),s.raid.enemies.map(e=>[e.id,e.hp]))
      assert.ok(view.enemies.every(e=>e.visible && Number.isFinite(e.x)&&Number.isFinite(e.y)))
      observations.push({phase,room:s.raid?.roomId,target:s.raid?.targetId,events,view,hash:hash(s)})
    }
    report.visual.push('Review raid sprites, gate damage and movement in captured frames against recorded room/target/phase; event parity alone cannot certify visible animation.')
    return observations
  })
} finally {
  await browser.close(); await port.close(); await ssr.close()
  writeFileSync(join(outputDir,engine+'-presentation.json'),JSON.stringify(report,null,2)+'\n')
}
console.log(report.checks.map(c=>[c.name,c.result]))
if(report.checks.some(c=>c.result==='fail')) process.exitCode=1

import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const [op,variant,host,profile,out,fixture,epochOffset] = process.argv.slice(2)
const require=createRequire(resolve('package.json'))
const {webkit}=require('playwright')
const source=JSON.parse(readFileSync(fixture)).state
const worker=source.residents.find(r=>!source.incidents.some(e=>e.roomId===r.roomId))
const dest=source.rooms.find(r=>['water','power'].includes(r.kind)&&!source.incidents.some(e=>e.roomId===r.id)&&r.id!==worker.roomId&&source.residents.filter(p=>p.roomId===r.id).length<2*r.size)
assert.notEqual(worker.roomId,dest.id)
const markerFile=join(out,'marker.json')
const log=(event,detail={})=>appendFileSync(join(out,op+'.jsonl'),JSON.stringify({at:new Date().toISOString(),event,...detail})+'\n')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function stage(name,fn,ms=18000){
  log('begin',{name})
  let timeout
  try {
    const data=await Promise.race([fn(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('No response at '+name)),ms)})])
    log('end',{name,data});return data
  } finally{clearTimeout(timeout)}
}
const ctx=await webkit.launchPersistentContext(profile,{executablePath:process.env.WEBKIT_BINARY||undefined,
  viewport:{width:956,height:440},screen:{width:956,height:440},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN',timeout:20000})
await ctx.addInitScript(({offset,epoch,freeze})=>{
  const real=Date.now.bind(Date);Date.now=()=>freeze?epoch:epoch+real()-offset
  if(location.pathname.startsWith('/fs/')){
    if(!localStorage.getItem('ridgepost.quality'))localStorage.setItem('ridgepost.quality','balanced')
    for(const e of ['pageshow','pagehide','visibilitychange']){
      const object=e==='visibilitychange'?document:window
      object.addEventListener(e,v=>{
        const history=JSON.parse(sessionStorage.getItem('audit-life')||'[]')
        history.push({e,trusted:v.isTrusted,persisted:v.persisted,visibility:document.visibilityState,at:Date.now()})
        sessionStorage.setItem('audit-life',JSON.stringify(history))
      },{capture:true})
    }
  }
},{offset:Number(epochOffset),epoch:source.lastTick,freeze:variant==='abrupt' && op!=='cold'})
const page=ctx.pages()[0]||await ctx.newPage()
page.setDefaultTimeout(12000)
page.on('crash',()=>log('page-crash'));page.on('pageerror',e=>log('page-error',{message:e.message}))
const game=host+'/fs/?qa=1&diagnostics=1&presentation=v2'
const click=sel=>page.locator(sel).first().click()
const close=()=>click('[data-action=close]:visible')
const settings=()=>click('[data-view=settings]')
const ready=()=>page.locator('#world[data-ready=true]').waitFor()
async function stateMarker(id){
  return page.evaluate(id=>{const s=window.__shelterSnapshot();return {lastTick:s.lastTick,population:s.residents.length,rooms:s.rooms.length,
    holder:s.items.find(i=>i.id===id)?.holderId,mode:window.__presentationDiagnostics().mode}},id)
}
async function current(){
  const stored=await page.evaluate(async()=>{
    const db=await new Promise((ok,fail)=>{const req=indexedDB.open('ridgepost-shelter');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
    try{
      const st=db.transaction('saves','readonly').objectStore('saves')
      const get=k=>new Promise((ok,fail)=>{const req=st.get(k);req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
      const [current,revision]=await Promise.all(['current','revision'].map(get));return {current,revision}
    }finally{db.close()}
  })
  const {createServer}=await import(pathToFileURL(resolve('node_modules/vite/dist/node/index.js')))
  const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'})
  try{
    const codec=await server.ssrLoadModule('/src/storage/codec.ts')
    const s=codec.decodeSave(stored.current)
    const mark=JSON.parse(readFileSync(markerFile))
    assert.equal(s.version,6);assert.equal(s.residents.length,96);assert.equal(s.rooms.length,183)
    assert.equal(s.items.find(i=>i.id===mark.item)?.holderId,mark.to);assert.ok(s.lastTick>=mark.lastTick)
    const actualRoom=s.residents.find(p=>p.id===worker.id)?.roomId
    assert.equal(actualRoom,dest.id)
    return {worker:worker.id,originalRoom:worker.roomId,savedRoom:actualRoom,revision:stored.revision,sha256:createHash('sha256').update(stored.current).digest('hex'),holder:mark.to,
      lastTick:s.lastTick,schema:s.version,rooms:s.rooms.length,population:s.residents.length}
  }finally{await server.close()}
}
async function checkpoint(name, action){
  log('sub-begin',{name})
  const value=await action()
  log('sub-end',{name})
  return value
}
async function playable(id){
  await checkpoint('world-ready',ready)
  const before=await checkpoint('game-snapshot',()=>stateMarker(id))
  const room=await checkpoint('assignment-read',()=>page.evaluate(id=>window.__shelterSnapshot().residents.find(p=>p.id===id).roomId,worker.id))
  assert.equal(room,dest.id)
  assert.equal(before.holder,JSON.parse(readFileSync(markerFile)).to)
  await checkpoint('open-settings',settings);await checkpoint('close-settings',close)
  await checkpoint('economic-clock',()=>page.waitForFunction(t=>window.__shelterSnapshot().lastTick>t,before.lastTick))
  return {before,after:await stateMarker(id),events:await page.evaluate(()=>JSON.parse(sessionStorage.getItem('audit-life')||'[]'))}
}
async function handoff(id){
  await click('[data-view=storage]');await click('[data-action=issued]');await click('[data-item-id="'+id+'"]')
  await click('[data-action=choose-holder]')
  const target=page.locator('[data-item-target]:enabled').first()
  const to=await target.getAttribute('data-item-target');await target.click()
  await page.waitForFunction(({id,to})=>window.__shelterSnapshot().items.find(i=>i.id===id)?.holderId===to,{id,to})
  await close();return to
}
try{
  log('configuration',{op,variant,version:ctx.browser()?.version(),advancingWallClock:variant!=='abrupt'||op==='cold'})
  if(op==='cold'){
    const durable=await stage('fresh-process-database',async()=>{await page.goto(host+'/reader.html');return current()})
    if(variant==='abrupt'){
      const before=JSON.parse(readFileSync(join(out,'before-interruption.json')))
      assert.deepEqual(durable,before);log('exact-recovery',{revision:durable.revision,sha256:durable.sha256})
    }
    await page.goto(game);await stage('fresh-process-playable',()=>playable(JSON.parse(readFileSync(markerFile)).item))
  }else{
    await stage('import',async()=>{await page.goto(game);await ready();await settings()
      await page.locator('[data-import]').setInputFiles(fixture);await click('[data-action=confirm-import]')
      await page.waitForFunction(()=>window.__shelterSnapshot()?.residents.length===96);await page.locator('#panels').waitFor({state:'hidden'})})
    const item=source.items.find(i=>i.holderId&&i.kind==='signalPistol')||source.items.find(i=>i.holderId)
    const start=Date.now()
    for(let i=0;i<3;i++){
      await stage('camera-'+i,async()=>{
        await page.mouse.move(i%2?670:290,186);await page.mouse.down();await page.mouse.move(i%2?290:670,163,{steps:4});await page.mouse.up()
        await click('[data-camera='+['minus','plus','target'][i]+']')
      })
      if(i===0){
        await stage('four-equipment-transfers',async()=>{
          for(let j=0;j<4;j++){const to=await handoff(item.id);const mark=await stateMarker(item.id)
            writeFileSync(markerFile,JSON.stringify({item:item.id,from:item.holderId,to,lastTick:mark.lastTick}))
            log('committed-equipment',{j,to})}
          return JSON.parse(readFileSync(markerFile))
        },55000)
        await stage('assignment',async()=>{await click('[data-view=people]');await click('[data-resident="'+worker.id+'"]')
          await click('[data-action=assign-picker]');await click('[data-assign-room="'+dest.id+'"]:enabled')
          await page.locator('[data-action=assign-picker]').waitFor();await close()})
      }
      if(i===1) await stage('quality-toggle',async()=>{await settings();await click('[data-quality=economy]');await click('[data-quality=balanced]');await close()})
      if(i===2) await stage('presentation-toggle',async()=>{await settings()
        for(const mode of ['classic','v2']){await page.locator('#presentation-mode').selectOption(mode);await page.waitForFunction(m=>window.__presentationDiagnostics().mode===m,mode)}
        await close()})
      if(variant==='abrupt'){
        const before=await stage('read-committed-save',current)
        writeFileSync(join(out,'before-interruption.json'),JSON.stringify(before,null,2))
        log('ready-for-interruption')
        await new Promise(()=>{}) // The isolated runner terminates only its own browser family.
      }
      await delay(Math.max(0,start+60000*(i+1)-Date.now()))
      await stage('minute-'+(i+1),()=>stateMarker(item.id))
    }
    if(variant==='native'){
      await stage('native-navigation',async()=>{await page.goto(host+'/reader.html',{waitUntil:'domcontentloaded'});assert.equal(await page.title(),'Audit reader')
        const history=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('audit-life')||'[]'))
        assert.ok(history.some(e=>e.e==='pagehide'&&e.trusted));return history})
      await stage('database-away',current)
      await stage('native-back',async()=>{await page.goBack({waitUntil:'commit'});return playable(item.id)})
    }else{
      await stage('synthetic-hide',()=>page.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide'));return true}))
      await stage('plain-evaluation',()=>page.evaluate(()=>({visibility:document.visibilityState,answer:2+2})))
      await stage('resource-diagnostics',()=>page.evaluate(()=>{const r=window.__presentationDiagnostics().resources;return {chunks:r.scene.chunks,voices:r.audio.voices}}))
      await stage('canvas-layout',()=>page.evaluate(()=>document.querySelector('#world canvas').clientWidth))
      await stage('synthetic-wake',async()=>{await checkpoint('dispatch-pageshow',()=>page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow'))));return playable(item.id)})
    }
  }
  log('pass')
}catch(e){log('fail',{message:String(e.stack)});process.exitCode=1}
finally{await stage('close-context',()=>ctx.close(),15000).catch(e=>{log('close-error',{message:String(e)});process.exitCode=1})}

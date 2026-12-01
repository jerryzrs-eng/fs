import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium,webkit} from 'playwright'

const root=new URL('../',import.meta.url)
const mime={html:'text/html',css:'text/css',js:'application/javascript',json:'application/json',png:'image/png',svg:'image/svg+xml',flac:'audio/flac',wav:'audio/wav',webmanifest:'application/manifest+json'}
let unavailable=false
const server=createServer(async(req,res)=>{
  if(unavailable){res.writeHead(503);res.end();return}
  try{
    const path=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html'
    if(!/^[\w./-]+$/.test(path)||path.includes('..'))throw Error()
    const content=await readFile(new URL(path,root))
    res.writeHead(200,{'Content-Type':mime[path.split('.').pop()]||'application/octet-stream'});res.end(content)
  }catch{res.writeHead(404);res.end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port
const reports={}
try{
  for(const engine of [chromium,webkit]){
    unavailable=false
    const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BINARY:undefined})
    try{
      const ctx=await browser.newContext({viewport:{width:740,height:360}})
      const page=await ctx.newPage()
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      await page.goto(url)
      await page.waitForFunction(()=>window.labAudio)
      assert.equal(await page.evaluate(()=>labAudio.stats().nodes),0)
      await page.click('#unlock')
      await page.waitForFunction(()=>labAudio.stats().state==='running')
      const decode=await page.evaluate(async()=>{
        const offline=new OfflineAudioContext(1,1,24000)
        let files=0,maxDurationError=0
        const times=[]
        for(const entry of Object.values(labAudio.catalog)){
          for(const f of entry.files){
            const bytes=await (await fetch(f.url)).arrayBuffer()
            if(bytes.byteLength!==f.bytes)throw Error('size '+f.url)
            const t=performance.now()
            const buf=await offline.decodeAudioData(bytes)
            times.push(performance.now()-t)
            maxDurationError=Math.max(maxDurationError,Math.abs(buf.duration-f.seconds))
            if(buf.numberOfChannels!==1||Math.abs(buf.duration-f.seconds)>.002)throw Error('format '+f.url)
            files++
          }
        }
        return {files,maxDurationError,decodeMsTotal:Math.round(times.reduce((a,b)=>a+b)),decodeMsMax:Math.round(Math.max(...times))}
      })
      await page.click('#audition')
      await page.waitForFunction(()=>labAudio.stats().voices===1)
      if(engine===chromium){
        await page.setViewportSize({width:1160,height:780})
        await page.evaluate(()=>window.scrollTo(0,0))
        await page.waitForTimeout(300)
        await page.screenshot({fullPage:true,path:fileURLToPath(new URL('tests/lab.png',root))})
        await page.setViewportSize({width:740,height:360})
      }
      await page.click('#pauseMusic')
      await page.waitForFunction(()=>labAudio.stats().voices===0)
      await page.click('#resumeMusic')
      await page.waitForFunction(()=>labAudio.stats().voices===1)
      await page.click('#mute')
      await page.click('#mute')
      await page.click('#suspend')
      await page.waitForFunction(()=>labAudio.stats().state==='suspended')
      await page.click('#unlock')
      await page.waitForFunction(()=>labAudio.stats().state==='running')
      await page.click('#reset')
      const concurrency=await page.evaluate(async()=>{
        const m=labAudio
        let max=0
        for(let i=0;i<14;i++){
          await m.play('ambient.machine',{owner:'bench'+i,x:i*60})
          max=Math.max(max,m.stats().voices)
        }
        const alarm=await m.play('alarm.raid')
        const many=await Promise.all(Array.from({length:24},()=>m.play('weapon.rifle')))
        return {max,alarm,admitted:many.filter(Boolean).length,...m.stats()}
      })
      assert.equal(concurrency.max,12);assert.ok(concurrency.alarm);assert.ok(concurrency.stolen>=1);assert.ok(concurrency.throttled>=23);assert.ok(concurrency.voices<=12)
      await page.click('#reset')
      assert.equal(await page.evaluate(()=>labAudio.stats().decodedBytes),0)
      const races=await page.evaluate(async()=>{
        const m=labAudio
        const a=m.play('music.daily'),b=m.play('music.combat')
        await Promise.all([a,b])
        const latest=m.stats().voices
        const p=m.play('music.explore')
        m.stopAll();m.release()
        await p
        const stopped=m.stats().voices
        const invalid=await m.play('no.such.event')
        m.view(50,200)
        const far=await m.play('resident.hit',{x:900})
        m.catalog.fault={...m.catalog['ui.click'],files:[{url:'assets/missing.wav',seconds:1,bytes:9}]}
        const fault=await m.play('fault')
        delete m.catalog.fault
        return {latest,stopped,invalid,far,fault}
      })
      assert.deepEqual(races,{latest:1,stopped:0,invalid:false,far:false,fault:false})
      const life=await page.evaluate(async()=>{
        const m=labAudio
        await m.play('ambient.water',{owner:'lifecycle',x:0})
        const nodes=m.stats().nodes
        for(let i=0;i<200;i++)m.view(i*10,240)
        const stable=m.stats().nodes===nodes
        window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
        await new Promise(r=>setTimeout(r,120))
        const hidden=m.stats().state
        const hiddenAttack=await m.play('enemy.attack')
        window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
        await new Promise(r=>setTimeout(r,200))
        const restored=m.stats().state
        await m.suspend()
        window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
        const intentional=m.stats().state
        m.stopAll();m.release()
        return {stable,hidden,hiddenAttack,restored,intentional}
      })
      assert.deepEqual(life,{stable:true,hidden:'suspended',hiddenAttack:false,restored:'running',intentional:'suspended'})
      await page.click('#unlock')
      const burst=await page.evaluate(async()=>{
        const m=labAudio
        m.view(300,800)
        const before=m.stats()
        let peakBytes=0,peakVoices=0
        for(const [idx,key] of ['daily','combat','explore','quiet'].entries()){
          await m.play('music.'+key)
          for(let k=0;k<10;k++){
            await Promise.all(['weapon.pistol','enemy.hit','resident.attack','resident.hit'].map(event=>m.play(event,{x:idx*80})))
            const s=m.stats()
            peakBytes=Math.max(peakBytes,s.decodedBytes+s.reservedBytes)
            peakVoices=Math.max(peakVoices,s.voices)
            await new Promise(r=>setTimeout(r,65))
          }
        }
        const played=m.stats().played-before.played
        m.stopAll();m.release()
        return {played,peakBytes,peakVoices,finalNodes:m.stats().nodes}
      })
      assert.ok(burst.peakBytes<=32*1048576&&burst.peakVoices<=12&&burst.played>=40)
      assert.equal(burst.finalNodes,6)
      await page.click('#offline')
      await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('离线试听已就绪'),null,{timeout:60000})
      await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
      // Even the local server refuses requests while testing the installed offline pack.
      unavailable=true
      if(engine===chromium)await ctx.setOffline(true)
      await page.reload()
      await page.click('#unlock')
      await page.click('#audition')
      await page.waitForFunction(()=>labAudio.stats().voices===1)
      await page.getByRole('link',{name:/进入场景/}).click()
      await page.click('#start')
      await page.waitForFunction(()=>labAudio.stats().voices>=4)
      await page.selectOption('#jump','6')
      await page.waitForFunction(()=>document.querySelector('#world').classList.contains('moving'))
      await page.selectOption('#jump','12')
      await page.waitForFunction(()=>!document.querySelector('#fire').hidden)
      await page.selectOption('#jump','19')
      await page.waitForFunction(()=>!document.querySelector('#enemy').hidden)
      if(engine===chromium){
        await page.setViewportSize({width:1024,height:700})
        await page.evaluate(()=>window.scrollTo(0,0))
        await page.waitForTimeout(300)
        await page.screenshot({fullPage:true,path:fileURLToPath(new URL('tests/demo.png',root))})
      }
      await page.selectOption('#jump','28')
      await page.waitForFunction(()=>document.querySelector('#phase').textContent==='恢复值班')
      await page.click('#end')
      assert.equal(await page.evaluate(()=>labAudio.stats().voices),0)
      if(engine===webkit){
        // Run a complete shift in real time including the return to daily music.
        await page.selectOption('#jump','0')
        await page.waitForFunction(()=>document.querySelector('#phase').textContent==='电梯换班')
        await page.waitForFunction(()=>!document.querySelector('#hose').hidden)
        await page.waitForFunction(()=>!document.querySelector('#enemy').hidden)
        await page.waitForFunction(()=>document.querySelector('#phase').textContent==='恢复值班')
        await page.waitForFunction(()=>document.querySelector('#phase').textContent==='值班结束')
        assert.equal(await page.evaluate(()=>labAudio.stats().voices),0)
      }
      const silent=await ctx.newPage()
      await silent.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined})
      await silent.goto(url+'/demo.html')
      await silent.click('#start')
      await silent.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('静音演示'))
      await silent.selectOption('#jump','19')
      await silent.waitForFunction(()=>!document.querySelector('#enemy').hidden)
      await silent.close()
      assert.deepEqual(errors,[])
      reports[engine.name()]={version:browser.version(),decode,concurrency,races,life,burst,offline:true}
      console.log(engine.name(),JSON.stringify(reports[engine.name()]))
    }finally{await browser.close()}
  }
  await writeFile(fileURLToPath(new URL('tests/browser-results.json',root)),JSON.stringify(reports,null,2)+'\n')
}finally{server.close()}

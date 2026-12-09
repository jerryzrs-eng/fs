// Record the production world's Canvas and the actual post-limiter Web Audio signal in a single MediaStream.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const [url, directory] = process.argv.slice(2)
if (!url || !directory) throw Error('Pass the Production URL and an existing output directory')
const when = 1_800_000_000_000
const vite = await createServer({configFile:false,server:{middlewareMode:true},appType:'custom'})
const browser = await chromium.launch()
try {
  const {createGame,perform,advance,receiveItem} = await vite.ssrLoadModule('/src/systems/game.ts')
  const {encodeSave} = await vite.ssrLoadModule('/src/storage/codec.ts')
  const state = createGame(when)
  state.tutorial=99
  state.peakPopulation=10
  state.raidCooldown=0
  for (const p of state.residents) assert.ok(perform(state,{type:'assign',residentId:p.id,roomId:null}).ok)
  const id=state.residents[0].id
  const room=state.rooms.find(r=>r.kind==='quarters').id
  assert.ok(perform(state,{type:'assign',residentId:id,roomId:room}).ok)
  assert.ok(perform(state,{type:'equipItem',residentId:id,itemId:state.items[0].id}).ok)
  assert.ok(receiveItem(state,'beaconCaster').ok)
  assert.ok(perform(state,{type:'equipItem',residentId:id,itemId:state.items.at(-1).id}).ok)
  // Choose a reproducible save whose next natural scheduling check produces two attackers.
  let ready = false
  for (let seed = 1; seed <= 100000; seed++) {
    const trial = structuredClone(state)
    trial.seed=seed
    advance(trial,when+1000)
    if(trial.raid?.enemies.length===2) { state.seed=seed; ready=true; break }
  }
  assert.ok(ready)
  const page = await browser.newPage({viewport:{width:956,height:440},deviceScaleFactor:1})
  await page.addInitScript(now=>{
    Date.now=()=>now
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(destination,...ports) {
      const result=connect.call(this,destination,...ports)
      if(destination===this.context.destination && !window.recordedOutput) {
        window.recordedOutput=this.context.createMediaStreamDestination()
        connect.call(this,window.recordedOutput)
      }
      return result
    }
  },when)
  await page.goto(new URL('?presentation=v2&qa=1',url).href)
  await page.locator('#world[data-ready=true]').waitFor()
  await page.locator('[data-view=settings]').click()
  const save=encodeSave(state)
  await page.locator('[data-import]').setInputFiles({name:'defense.json',mimeType:'application/json',buffer:Buffer.from(save)})
  await page.locator('[data-action=confirm-import]').click()
  await page.locator('#panels').waitFor({state:'hidden'})
  await page.waitForFunction(()=>window.recordedOutput && window.__presentationDiagnostics().resources.audio.music==='music.daily')
  await page.evaluate(now=>{
    const canvas=document.querySelector('#world canvas')
    const stream=new MediaStream([...canvas.captureStream(25).getVideoTracks(),...window.recordedOutput.stream.getAudioTracks()])
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:650000})
    const parts=[]
    window.finishRecording=()=>new Promise(resolve=>{
      recorder.onstop=async()=>{
        const data=new Uint8Array(await new Blob(parts).arrayBuffer())
        let text=''
        for(let i=0;i<data.length;i+=8192) text+=String.fromCharCode(...data.subarray(i,i+8192))
        resolve(btoa(text))
      }
      recorder.stop()
    })
    recorder.ondataavailable=e=>{if(e.data.size) parts.push(e.data)}
    recorder.start(1000)
    const origin=performance.now()
    Date.now=()=>now+Math.floor(performance.now()-origin)
  },when)
  await page.waitForFunction(()=>window.__shelterSnapshot().raidRewards.length>0,undefined,{timeout:180000})
  await page.locator('.guide-main').click()
  await page.locator('[data-claim-raid]').click()
  await page.waitForFunction(()=>window.__presentationDiagnostics().resources.audio['voucher.gain']>=1)
  await page.locator('[data-action=close]').first().click()
  await page.waitForTimeout(1200)
  const audio=await page.evaluate(()=>window.__presentationDiagnostics().resources.audio)
  const cues=['alarm.raid','raid.approach','gate.impact','gate.breach','resident.attack','enemy.hit','combat.win','gate.repair','voucher.gain']
  for(const cue of cues) assert.ok(audio[cue]>0,cue)
  const data=Buffer.from(await page.evaluate(()=>window.finishRecording()),'base64')
  const file=join(directory,'surface-raid-mix.webm')
  // Write a seekable index without editing or re-encoding either captured track.
  execFileSync('ffmpeg',['-v','error','-y','-i','pipe:0','-map','0','-c','copy',file],{input:data})
  const archived=await readFile(file)
  const entry=await page.locator('script[type=module][src]').getAttribute('src')
  const js=await page.request.get(new URL(entry,page.url()).href)
  const hash=b=>createHash('sha256').update(b).digest('hex')
  await writeFile(join(directory,'recorded-mix.json'),JSON.stringify({entry,entrySha256:hash(await js.body()),seed:state.seed,saveSha256:hash(save),engine:browser.version(),audio,rawCaptureSha256:hash(data),videoSha256:hash(archived)},null,2)+'\n')
} finally {await browser.close(); await vite.close()}

// Browser-level check of persistent, published state. Run on the built integration only.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve,join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs'
const [sha,engine,fixture,out]=process.argv.slice(2)
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha)
assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}),'')
const require=createRequire(resolve('package.json')), {chromium,webkit}=require('playwright')
const {preview}=await import(pathToFileURL(resolve('node_modules/vite/dist/node/index.js')))
const data=readFileSync(fixture), initial=JSON.parse(data).state
assert.equal(initial.version,6); assert.equal(initial.resources.credits,83)
const server=await preview({preview:{host:'127.0.0.1',port:0},logLevel:'silent'})
const url='http://127.0.0.1:'+server.httpServer.address().port+'/?qa=1&presentation=v2'
const b=await ({chromium,webkit})[engine].launch(engine==='webkit'&&process.env.WEBKIT_BINARY?{executablePath:process.env.WEBKIT_BINARY}:{})
const ctx=await b.newContext({viewport:{width:956,height:440}})
const report={sha,engine,version:b.version(),observations:[]}
mkdirSync(out,{recursive:true})
let now=initial.lastTick
const snap=p=>p.evaluate(()=>window.__shelterSnapshot())
const click=(p,q)=>p.locator(q).first().click()
async function open(){
  const p=await ctx.newPage();p.setDefaultTimeout(15000)
  await p.addInitScript(t=>{Date.now=()=>t},now)
  await p.goto(url);await p.locator('#world[data-ready=true]').waitFor();return p
}
async function profile(p,id){
  await click(p,'[data-view=people]');await click(p,'[data-resident="'+id+'"]')
}
async function record(p,stage){
  const s=await snap(p);report.observations.push({stage,credits:s.resources.credits,
    raid:s.raid?.phase,alive:s.residents.filter(r=>r.hp>0).map(r=>r.id),
    generator:s.rooms.find(r=>r.kind==='power').progress})
  return s
}
try {
  let p=await open()
  await click(p,'[data-view=settings]');await p.locator('[data-import]').setInputFiles({name:'occupied.json',mimeType:'application/json',buffer:data})
  await click(p,'[data-action=confirm-import]');await p.locator('#panels').waitFor({state:'hidden'})
  assert.deepEqual(await record(p,'imported'),initial)
  await p.close();p=await open()
  assert.deepEqual(await record(p,'cold-reopen'),initial)
  await profile(p,initial.residents[0].id)
  assert.equal(await p.locator('[data-action=emergencyRescue]:enabled').count(),0)
  await click(p,'[data-action=close]:visible')
  for(let i=0;i<18&&(await snap(p)).raid;i++) {
    now+=15000;await p.evaluate(t=>{Date.now=()=>t},now)
    await p.waitForFunction(t=>window.__shelterSnapshot().lastTick===t,now)
  }
  const left=await record(p,'raiders-left');assert.equal(left.raid,null);assert.equal(left.resources.credits,83)
  await click(p,'[data-resource=power]');await p.getByRole('button',{name:'智能领取'}).click()
  await p.evaluate(()=>{const original=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(value,key) {
      if(this.name==='saves'&&key==='current'){
        IDBObjectStore.prototype.put=original;throw new DOMException('审计写盘失败','QuotaExceededError')
      }return original.call(this,value,key)
    }
  })
  await click(p,'[data-action=collect-batch]')
  await p.getByText('审计写盘失败',{exact:false}).first().waitFor()
  assert.deepEqual(await record(p,'failed-write'),left)
  await click(p,'[data-action=collect-batch]');await p.waitForFunction(()=>window.__shelterSnapshot().resources.credits===91)
  const paid=await record(p,'retry-committed');assert.equal(paid.rooms.find(r=>r.kind==='power').progress,0)
  await click(p,'[data-action=close]:visible')
  const second=await open()
  assert.deepEqual(await snap(second),paid)
  for(const [i,tab] of [p,second].entries()) await profile(tab,paid.residents[i].id)
  await Promise.all([p,second].map(tab=>tab.locator('[data-action=revive]').dispatchEvent('click')))
  const probes=await Promise.all([p,second].map(tab=>tab.getByRole('button',{name:'读取最新存档'}).waitFor({timeout:8000}).then(()=>tab).catch(()=>null)))
  assert.equal(probes.filter(Boolean).length,1)
  await probes.find(Boolean).getByRole('button',{name:'读取最新存档'}).click()
  await probes.find(Boolean).waitForFunction(()=>typeof window.__shelterSnapshot==='function' && window.__shelterSnapshot().resources.credits===1)
  const durable=await open()
  const restored=await record(durable,'third-client-final')
  assert.equal(restored.resources.credits,1);assert.equal(restored.residents.filter(r=>r.hp>0).length,1)
  assert.equal(restored.rooms.find(r=>r.kind==='power').progress,0)
  report.pass=true
} catch(e) {report.pass=false;report.error=String(e.stack);process.exitCode=1}
finally {
  await b.close();await server.close()
  writeFileSync(join(out,engine+'-rescue.json'),JSON.stringify(report,null,2)+'\n')
}

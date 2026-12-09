import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const [model, fakeIDB, label, directory] = process.argv.slice(2)
await import(pathToFileURL(fakeIDB))
const g = await import(pathToFileURL(model))
const cases = []
const hash = state => createHash('sha256').update(g.encodeSave(state)).digest('hex')
const alive = s => s.residents.filter(p => p.hp > 0).length
const generator = s => s.rooms.find(r => r.kind === 'power')
const rescue = (s, i=0) => ({type:'emergencyRescue',residentId:s.residents[i].id})
const revive = (s, i=0) => ({type:'revive',residentId:s.residents[i].id})
const take = s => ({type:'collect',roomId:generator(s).id})
const batch = {type:'collectBatch',products:['power']}
function ok(s,a) { const r = g.perform(s,a); assert.ok(r.ok, a.type + ' ' + r.message); return r }
function reject(s,a) {
  const initial = hash(s)
  const result=g.perform(s,a)
  assert.equal(result.ok,false,JSON.stringify({action:a,message:result.message,credits:s.resources.credits,
    living:s.residents.filter(p=>p.hp>0).map(p=>p.id),before:initial,after:hash(s)}))
  assert.equal(hash(s),initial,'rejected action changed state')
}
function occupied() {
  const s = g.createGame(2**40+731)
  assert.equal(s.version,6)
  while(s.residents.length<g.populationCap(s)) s.residents.push(g.makeResident(s))
  // A previously eligible shelter can lose residents. Bodies still occupy all eight beds.
  s.peakPopulation=10
  for(const p of s.residents) g.defeatResident(s,p)
  for(const r of s.rooms) r.progress=0
  s.resources.credits=83
  generator(s).progress=1
  assert.equal(g.populationCap(s),8)
  assert.equal(s.residents.length,8)
  assert.equal(alive(s),0)
  assert.ok(g.startRaid(s,2).ok)
  for(let i=0;i<240;i++) {
    if(s.raid?.phase==='combat' && s.raid.roomId===generator(s).id) {
      const decoded=g.decodeSave(g.encodeSave(s))
      assert.deepEqual(decoded,s)
      return decoded
    }
    g.advance(s,s.lastTick+1000)
  }
  throw Error('raiders did not enter generator')
}
function departed() {
  const s=occupied()
  for(let i=0;i<360 && s.raid;i++) g.advance(s,s.lastTick+1000)
  assert.equal(s.raid,null)
  assert.equal(s.resources.credits,83)
  assert.equal(generator(s).progress,1)
  return s
}
async function check(id, fn) {
  const row={id}
  try { row.observed=await fn(); row.result='pass' }
  catch(e) { row.result='fail'; row.error=String(e.stack) }
  cases.push(row)
}
const blocked=occupied()
writeFileSync(directory+'/occupied-save.json',g.encodeSave(blocked))
await check('R1-quote-occupied',()=>{
  const s=occupied(), before=hash(s), q=g.emergencyRescueStatus(s,s.residents[0].id)
  assert.equal(hash(s),before)
  assert.equal(q.eligible,false,JSON.stringify(q))
  return q
})
await check('R2-action-occupied',()=>reject(occupied(),rescue(blocked)))
await check('R3-denied-collect-and-cold-open',async()=>{
  const s=occupied(); reject(s,take(s)); reject(s,batch)
  const store=g.createSaveStore('occupied'); await store.loadGame(); await store.saveGame(s)
  const fresh=(await g.createSaveStore('occupied').loadGame()).state
  assert.deepEqual(fresh,s); const raid=structuredClone(fresh.raid)
  g.advance(fresh,fresh.lastTick+86400000,true)
  assert.deepEqual(fresh.raid,raid); assert.equal(fresh.resources.credits,83)
  return {frozen:true, credits:fresh.resources.credits, phase:fresh.raid.phase}
})
await check('R3b-occupied-rescue-after-reload',async()=>{
  const s=occupied(), store=g.createSaveStore('resume-reject'); await store.loadGame(); await store.saveGame(s)
  const restored=(await g.createSaveStore('resume-reject').loadGame()).state
  g.advance(restored,restored.lastTick+86400000,true); reject(restored,rescue(restored))
})
await check('R4-release-claim-and-revive-once',()=>{
  const s=departed(); reject(s,rescue(s)); ok(s,take(s)); assert.equal(s.resources.credits,91)
  reject(s,take(s)); reject(s,batch); reject(s,rescue(s))
  const id=s.residents[1].id; ok(s,revive(s,1)); assert.equal(s.resources.credits,1)
  // Another resident already spent those credits. Reject the old first-person quote as well.
  reject(s,revive(s)); reject(s,rescue(s)); reject(s,revive(s,1)); assert.equal(alive(s),1)
  return {credited:8,paid:90,remaining:1,revived:id}
})
await check('R5-legal-alternate-spending',()=>{
  const s=departed(); ok(s,take(s))
  const cost=g.buildCost(s,'lift')
  const a={type:'build',kind:'lift',x:3,y:0}
  ok(s,a); assert.equal(s.resources.credits,91-cost); reject(s,revive(s))
  reject(s,take(s)); assert.equal(alive(s),0)
  const q=g.emergencyRescueStatus(s,s.residents[0].id)
  // If ordinary salvage is sufficient, exercise it and require refusal beforehand.
  for(const room of s.rooms) {
    const copy=structuredClone(s)
    if(g.perform(copy,{type:'demolish',roomId:room.id}).ok && copy.resources.credits>=90) {
      assert.equal(q.eligible,false); ok(copy,revive(copy))
      return {cost,route:'demolish',roomId:room.id}
    }
  }
  assert.equal(s.resources.credits,42); assert.equal(q.eligible,true)
  ok(s,rescue(s)); assert.equal(alive(s),1); assert.equal(s.resources.credits,0); reject(s,rescue(s,1))
  return {cost,remainingBeforeRescue:42,subsequentQuote:q}
})
async function transactionRace(kind) {
  const s=departed(), id='race-'+kind
  if(kind!=='batch') ok(s,take(s))
  if(kind==='rescue') ok(s,{type:'build',kind:'lift',x:3,y:0})
  const clients=[g.createSaveStore(id),g.createSaveStore(id)]
  await clients[0].loadGame(); await clients[0].saveGame(s)
  const values=await Promise.all(clients.map(c=>c.loadGame().then(r=>r.state)))
  const cmd=kind==='batch'?batch:kind==='rescue'?rescue(s):revive(s)
  for(const copy of values) ok(copy,cmd)
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(value,key) {
    if(key==='current') throw new DOMException('injected','QuotaExceededError')
    return put.call(this,value,key)
  }
  try {await assert.rejects(clients[0].saveGame(values[0]),{name:'QuotaExceededError'})}
  finally {IDBObjectStore.prototype.put=put}
  const read=async()=> (await g.createSaveStore(id).loadGame()).state
  assert.deepEqual(await read(),s,'aborted transaction altered current')
  const results=await Promise.allSettled(clients.map((c,i)=>c.saveGame(values[i])))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(results.find(x=>x.status==='rejected')?.reason.name,'SaveConflictError')
  const committed=await read()
  assert.deepEqual(committed,values[0]); reject(committed,cmd)
  assert.equal(committed.resources.credits,kind==='batch'?91:kind==='rescue'?0:1)
  assert.equal(alive(committed),kind==='batch'?0:1)
  return {committers:1,readback:hash(committed)}
}
for(const action of ['batch','revive','rescue']) await check('R6-rollback-CAS-'+action,()=>transactionRace(action))
await check('E1-actual-capacity-boundaries',()=>{
  const rows=[]
  for(const gap of [0,.125,1,8,100]) {
    const s=g.createGame(2**40+731), power=generator(s), cap=g.capacity(s)
    power.progress=1; s.resources.power=cap.power-gap
    const before=hash(s), wallet=s.resources.credits, preview=g.previewBatch(s,['power'])
    assert.equal(hash(s),before)
    const manual=structuredClone(s); ok(manual,take(manual))
    if(!gap) { reject(s,batch); assert.equal(generator(s).progress,1); assert.equal(manual.resources.credits,wallet) }
    else {
      const result=ok(s,batch)
      assert.equal(result.batch.rooms.length,1); assert.equal(preview.credits,result.batch.credits)
      assert.equal(s.resources.credits,manual.resources.credits)
      assert.equal(result.batch.received.power,Math.min(g.output(power),gap)); reject(s,batch)
    }
    rows.push({gap,credits:manual.resources.credits-wallet})
  }
  assert.ok(rows[4].credits>0); for(const r of rows.slice(1)) assert.equal(r.credits,rows[4].credits)
  return rows
})
await check('E2-raid-cash-separate-from-batches',()=>{
  const s=departed(), rid='a'+s.nextId++
  s.raidRewards.push({raidId:rid,credits:35,item:null})
  const a=structuredClone(s),b=structuredClone(s),claim={type:'claimRaidReward',raidId:rid}
  ok(a,claim); assert.equal(generator(a).progress,1); ok(a,batch)
  ok(b,batch); assert.deepEqual(b.raidRewards,s.raidRewards); ok(b,claim)
  for(const v of [a,b]) { assert.equal(v.resources.credits,126); reject(v,claim); reject(v,batch) }
  assert.deepEqual(a.resources,b.resources); assert.deepEqual(a.residents,b.residents)
})
await check('E3-shortage-nonnegative',()=>{
  const s=g.createGame(2**40+731); for(const k of Object.keys(s.resources)) s.resources[k]=0
  const p=s.residents[0]; g.defeatResident(s,p); reject(s,revive(s))
  for(const off of [false,true]) {
    g.advance(s,s.lastTick+(off?86400000:120000),off)
    for(const x of [...Object.values(s.resources),s.medical.kits]) assert.ok(Number.isFinite(x)&&x>=0)
  }
  return s.resources
})
await check('D1-shipped-settings',()=>{
  assert.deepEqual(g.ENTRANCE_LEVELS.map(x=>[x.capacity,x.hp,x.cost]),[[2,100,0],[4,200,300],[6,350,900]])
  const r=g.RAID
  assert.deepEqual([r.minPopulation,r.cooldownSeconds,r.checkSeconds,r.chance,r.maxEnemies,r.enemy.maxHP,r.enemy.damage.min,r.enemy.damage.max],[10,600,60,.12,3,16,2,4])
  return {entrance:g.ENTRANCE_LEVELS,raid:r}
})
writeFileSync(directory+'/model-tests.json',JSON.stringify({label,cases},null,2)+'\n')
console.log(cases.map(c=>c.result+' '+c.id).join('\n'))
if(cases.some(c=>c.result==='fail')) process.exitCode=1

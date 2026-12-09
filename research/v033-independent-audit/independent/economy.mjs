// Compare like-for-like normal production receipts with the exact #35 model.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/model.mjs'
const results=[]
for(const headroom of [0,0.125,1,8,100]) for(const type of ['collect','collectBatch']) {
  const s=g.createGame(2**40+731), power=s.rooms.find(r=>r.kind==='power')
  power.progress=1; const cap=g.capacity(s); s.resources.power=cap.power-headroom
  const before=structuredClone(s), command=type==='collect'?{type,roomId:power.id}:{type,products:['power']}
  const result=g.perform(s,command); assert.equal(result.ok,headroom>0||type==='collect')
  const paid=s.resources.credits-before.resources.credits
  assert.equal(paid,headroom?10:0)
  assert.equal(s.resources.power-before.resources.power,Math.min(g.output(power),headroom))
  const after=structuredClone(s); assert.equal(g.perform(s,command).ok,false)
  assert.deepEqual(s,after)
  results.push({type,headroom,paid,received:s.resources.power-before.resources.power,
    progress:power.progress,workers:s.residents.map(p=>[p.id,p.level,p.xp])})
}
const s=g.createGame(2**40+731)
s.peakPopulation=10
let built=false
for(let y=0; y<g.RULES.grid.floors&&!built;y++) for(let x=g.RULES.grid.minX;x<g.RULES.grid.endX&&!built;x++) {
  if(!g.buildReason(s,'medbay',x,y)) built=g.perform(s,{type:'build',kind:'medbay',x,y}).ok
}
assert.ok(built)
const bay=s.rooms.find(r=>r.kind==='medbay')
const shelves=g.medicalStorage(s).capacity
for(const kits of [shelves,shelves-1]) {
  const copy=structuredClone(s)
  const room=copy.rooms.find(r=>r.id===bay.id);room.progress=1;copy.medical.kits=kits
  const wallet=copy.resources.credits
  const r=g.perform(copy,{type:'collectBatch',products:['kits']})
  assert.equal(r.ok,kits<shelves); assert.equal(copy.medical.kits,shelves)
  assert.equal(room.progress,kits<shelves?0:1)
  const paid=copy.resources.credits-wallet
  results.push({type:'medical',starting:kits,received:shelves-kits,paid,progress:room.progress})
}
writeFileSync(process.argv[2],JSON.stringify(results,null,2)+'\n')

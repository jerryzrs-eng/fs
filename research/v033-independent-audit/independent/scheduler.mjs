// Short, naturally triggered defense tapes. The ordinary game clock advances each second.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/model.mjs'
import { fixture } from './.cache/fixture.mjs'
assert.deepEqual(g.ENTRANCE_LEVELS.map(x=>[x.capacity,x.hp,x.cost]),[[2,100,0],[4,200,300],[6,350,900]])
const r=g.RAID
assert.deepEqual([r.minPopulation,r.cooldownSeconds,r.checkSeconds,r.chance,r.maxEnemies,r.enemy.maxHP,r.enemy.damage.min,r.enemy.damage.max],[10,600,60,.12,3,16,2,4])
const rows=[]
for(const population of [8,10,96]) for(const seed of [731,7331]) {
  const s=fixture(population);s.seed=seed
  assert.equal(s.raid,null);assert.equal(s.raidCooldown,600)
  const cooldown=s.raidCooldown
  g.advance(s,s.lastTick+86400000,true)
  assert.equal(s.raidCooldown,cooldown);assert.equal(s.raid,null)
  let lastPhase='idle',lastEnd=null
  const events=[],starts=[]
  for(let second=1;second<=2400;second++) {
    g.advance(s,s.lastTick+1000)
    const r=s.raid,phase=r?.phase??'idle'
    if(phase!==lastPhase){
      events.push([second,phase,r?.roomId,r?.targetId,r?.outcome])
      if(phase==='warning') {
        assert.ok(second>600)
        if(lastEnd!==null) assert.ok(second-lastEnd>=600)
        assert.ok(r.enemies.length>=1&&r.enemies.length<=3)
        assert.ok(r.enemies.every(e=>e.hp===16))
        starts.push([second,r.enemies.length])
      }
      if(phase==='resolved') lastEnd=second
      lastPhase=phase
    }
  }
  if(population<10) assert.equal(starts.length,0)
  rows.push({population,seed,starts,events})
}
assert.ok(rows.some(r=>r.population===10&&r.starts.length))
assert.ok(rows.some(r=>r.population===96&&r.starts.length))
writeFileSync(process.argv[2],JSON.stringify(rows,null,2)+'\n')

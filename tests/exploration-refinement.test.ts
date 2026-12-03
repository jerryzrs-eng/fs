import { describe, it, expect } from 'vitest'
import { EXPLORATION } from '../src/config/balance'
import { advance, createGame, dispatchQuote, entranceStatus, expeditionStatus, gateDefenseStatus, perform } from '../src/systems/game'
import { startRaid } from '../src/systems/raids'
import { decodeSave, encodeSave } from '../src/storage/codec'
import type { State } from '../src/core/types'
const origin = 1_800_000_000_000
const reload = (state: State) => decodeSave(encodeSave(state))
function dispatch(s: State, index: number, kits = 0) {
  expect(perform(s,{type:'dispatchExpedition',residentId:s.residents[index].id,durationSeconds:28800,kits}).ok).toBe(true)
  return s.expeditions.at(-1)!
}

describe('schema 7 离线外勤边界', () => {
  it.each([1,6,12,24,72])('%i 小时，多人存读档、倒退与重放只结算同一份行囊', hours => {
    const s = createGame(origin)
    s.peakPopulation=10
    expect(perform(s,{type:'build',kind:'medbay',x:3,y:0}).ok).toBe(true)
    s.medical.kits=1
    s.seed=2
    dispatch(s,0,1)
    dispatch(s,1)
    const base=encodeSave(s)
    advance(s,origin+hours*3600_000,true)
    let segmented=decodeSave(base)
    for(let step=1;step<=8;step++){
      const at=origin+hours*3600_000*step/8
      advance(segmented,at,true)
      segmented=reload(segmented)
      advance(segmented,at-600_000,true)
    }
    expect(segmented.expeditions).toEqual(s.expeditions)
    expect(segmented.medical).toEqual(s.medical)
    expect(s.expeditions.every(t=>t.events<=EXPLORATION.maxEvents)).toBe(true)
    const final=encodeSave(s)
    advance(s,origin+hours*3600_000,true)
    expect(encodeSave(s)).toBe(final)
    if(hours>=24) expect(s.expeditions.every(t=>['arrived','dead'].includes(t.phase))).toBe(true)
  })

  it('归队到正在交战的入口时保持普通待命，不成为守卫或敌人目标',()=>{
    const s=createGame(origin),p=s.residents[0],trip=dispatch(s,0)
    expect(startRaid(s,1).ok).toBe(true)
    for(let i=0;i<180 && s.raid?.phase!=='combat';i++) advance(s,s.lastTick+1000)
    expect(s.raid?.phase).toBe('combat')
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(true)
    advance(s,s.lastTick+trip.remainingSeconds*1000,true)
    const saved=reload(s)
    expect(saved.expeditions[0].phase).toBe('arrived')
    expect(saved.residents[0].roomId).toBeNull()
    expect(entranceStatus(saved).guardIds).not.toContain(p.id)
    expect(gateDefenseStatus(saved).defenderIds).not.toContain(p.id)
  })
})

it('离开唯一电站、带走最后一包药和满仓行囊的查询保持只读',()=>{
  const s=createGame(origin)
  perform(s,{type:'assign',residentId:s.residents[1].id,roomId:null})
  s.peakPopulation=10
  expect(perform(s,{type:'build',kind:'medbay',x:3,y:0}).ok).toBe(true)
  s.medical.kits=1
  const p=s.residents[0]
  const before=encodeSave(s)
  expect(dispatchQuote(s,p.id,3600,1)).toMatchObject({homeKits:1,post:{workers:1,production:true}})
  expect(encodeSave(s)).toBe(before)
  const trip=dispatch(s,0,1)
  perform(s,{type:'recallExpedition',tripId:trip.id})
  trip.credits=2
  trip.loot=['workGloves']
  const status=()=>expeditionStatus(s,trip.id)?.intake
  expect(status()).toMatchObject({credits:2,kits:1,items:0,partial:true,blocked:false})
  expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(true)
  expect(status()).toMatchObject({credits:0,kits:0,items:0,blocked:true})
  const blocked=encodeSave(s)
  expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(false)
  expect(encodeSave(s)).toBe(blocked)
})

it('同一地点和骰子下，智力能修复中继箱、敏捷能通过碎石坡；等级与装备沿用正式查询',()=>{
  const seen=new Set<string>()
  for(let k=1;k<=600 && seen.size<2;k++){
    const s=createGame(origin),p=s.residents[0],t=dispatch(s,0)
    for(const stat of ['I','A'] as const)p.stats[stat]=1
    t.seed=(Math.imul(k,2654435761)+731)>>>0
    // Start from a legal encounter boundary in a schema-7 save.
    t.phase='encounter';t.events=1;t.elapsedSeconds=900;t.remainingSeconds=2;s.lastTick+=900000
    const high=reload(s);high.residents[0].stats.I=10;high.residents[0].stats.A=10
    advance(s,s.lastTick+2000,true);advance(high,high.lastTick+2000,true)
    const text=t.log.map(e=>e.text).join(' '),other=high.expeditions[0].log.map(e=>e.text).join(' ')
    if(text.includes('线路烧断') && other.includes('修复中继箱')) seen.add('I')
    if(text.includes('滑坠') && other.includes('穿过碎石坡')){
      expect(high.residents[0].hp).toBeGreaterThan(p.hp);seen.add('A')
    }
  }
  expect([...seen].sort()).toEqual(['A','I'])
})

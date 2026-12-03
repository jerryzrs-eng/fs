import { expect, it } from 'vitest'
import { EXPLORATION } from '../src/config/balance'
import type { Action } from '../src/core/types'
import { createGame, perform, advance, consumption, dispatchQuote, populationCap, equipmentOf, careStatus, lifeStatus, expeditionStatus, receiveItem } from '../src/systems/game'
import { incidentStatus, startInfestation } from '../src/systems/combat'
import { startRaid } from '../src/systems/raids'
import { expeditionCommits } from '../src/systems/expedition'

function setup() {
  const s = createGame(1_800_000_000_000)
  const p = s.residents[0]
  const cmd = {type:'dispatchExpedition' as const,residentId:p.id,durationSeconds:3600,kits:0}
  return {s,p,cmd}
}

it('prepares with explicit sealable gear, reserves beds and rations, and locks all home routes while away', () => {
  const {s,p,cmd} = setup()
  const other = s.residents[1]
  const gloves = s.items[0]
  expect(perform(s,{type:'equipItem',residentId:p.id,itemId:gloves.id}).ok).toBe(true)
  expect(receiveItem(s,'signalPistol').ok).toBe(true)
  const weapon=s.items[1]
  expect(perform(s,{type:'equipItem',residentId:p.id,itemId:weapon.id}).ok).toBe(true)
  const beds=populationCap(s), demand=consumption(s), balance=s.resources.credits
  const origin=p.roomId!
  const before=structuredClone(s)
  expect(dispatchQuote(s,p.id,3600,0)).toMatchObject({reason:null,equipment:{weapon:{id:weapon.id}},damage:{min:2,max:4}})
  expect(perform(s,cmd).ok).toBe(true)
  const trip=s.expeditions[0]
  expect(expeditionCommits(before,s)[0]).toMatchObject({previousPhase:null,phase:'exploring'})
  expect(p.roomId).toBeNull()
  expect(populationCap(s)).toBe(beds)
  expect(s.resources.credits).toBe(balance-EXPLORATION.cost)
  expect(consumption(s).food).toBeCloseTo(demand.food*5/6)
  expect(consumption(s).water).toBeCloseTo(demand.water*5/6)
  expect(lifeStatus(s,p.id)).toMatchObject({canAssign:false,canRescue:false})
  expect(careStatus(s,p.id)?.healReason).toBeTruthy()
  const blocked:Action[]=[cmd,{type:'assign',residentId:p.id,roomId:origin},{type:'unequip',residentId:p.id},
    {type:'unequipItem',residentId:p.id,slot:'weapon'},{type:'transferItem',itemId:weapon.id,fromId:p.id,toId:other.id},
    {type:'revive',residentId:p.id},{type:'heal',residentId:p.id}]
  for (const a of blocked) {
    const snapshot=structuredClone(s)
    expect(perform(s,a).ok).toBe(false)
    expect(s).toEqual(snapshot)
  }
  const room=s.rooms.find(r=>r.kind==='diner')!
  startInfestation(s,room,'shaleMite',1)
  expect(incidentStatus(s,room.id)?.supportIds).not.toContain(p.id)
  startRaid(s,1)
  p.hp=90
  advance(s,s.lastTick+2000)
  expect(p.hp).toBe(90)
  expect(s.raid?.remaining).toBeLessThan(30)
  expect(equipmentOf(s,p.id)?.weapon?.id).toBe(weapon.id)
  expect(expeditionStatus(s,trip.id)?.elapsedSeconds).toBe(2)
})

it('rejects invalid preparation and keeps four home adults, counts immediate recalls in rolling quota', () => {
  const {s,p,cmd}=setup()
  for (const patch of [{hp:0},{hp:20},{adultAt:s.lastTick+1000},{pregnancy:{fatherId:s.residents[1].id,dueAt:s.lastTick+1000}}]) {
    const x=structuredClone(s)
    Object.assign(x.residents[0],patch)
    const before=structuredClone(x)
    expect(perform(x,cmd).ok).toBe(false)
    expect(x).toEqual(before)
  }
  for(const change of [{kits:-1},{kits:1},{kits:0.5},{durationSeconds:1}])
    expect(perform(s,{...cmd,...change}).ok).toBe(false)
  s.pairs=[{motherId:p.id,fatherId:s.residents[1].id,elapsedSeconds:0}]
  expect(perform(s,cmd).ok).toBe(false)
  s.pairs=[]
  const funded=s.resources.credits
  s.resources.credits=0
  expect(perform(s,cmd).ok).toBe(false)
  s.resources.credits=funded
  for (let i=0;i<2;i++) expect(perform(s,{...cmd,residentId:s.residents[i].id}).ok).toBe(true)
  expect(perform(s,{...cmd,residentId:s.residents[2].id}).ok).toBe(false)
  for (const trip of [...s.expeditions]) {
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(true)
    expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(true)
  }
  for (let i=2;i<EXPLORATION.maxDepartures;i++) {
    expect(perform(s,cmd).ok).toBe(true)
    const tripId=s.expeditions[0].id
    perform(s,{type:'recallExpedition',tripId})
    perform(s,{type:'claimExpedition',tripId})
  }
  expect(perform(s,cmd).ok).toBe(false)
  advance(s,s.lastTick+EXPLORATION.windowSeconds*1000,true)
  expect(perform(s,cmd).ok).toBe(true)
  expect(s.expeditionDepartures.length).toBe(1)
})

it('settles independent trip events on a bounded offline clock and freezes the external raid', () => {
  const {s,cmd}=setup()
  perform(s,cmd)
  startRaid(s,1)
  const baseSeed=s.seed
  const raid=structuredClone(s.raid)
  const copy=structuredClone(s)
  const start=s.lastTick
  advance(s,start+30*86400000,true)
  for(let day=1;day<=30;day++) advance(copy,start+day*86400000,true)
  expect(s.expeditions).toEqual(copy.expeditions)
  expect(s.raid).toEqual(raid)
  expect(s.seed).toBe(baseSeed)
  expect(['arrived','dead']).toContain(s.expeditions[0].phase)
  expect(s.expeditions[0].events).toBeLessThanOrEqual(4)
  const settled=structuredClone(s)
  advance(s,start,true)
  advance(s,s.lastTick,true)
  expect(s).toEqual(settled)
})

it('counts the three concurrent slots independently of the rolling departure quota and home population', () => {
  const {s,cmd} = setup()
  expect(perform(s,{type:'recruit'}).ok).toBe(true)
  advance(s,s.lastTick + 180000,true)
  expect(perform(s,{type:'recruit'}).ok).toBe(true)
  const guards = s.residents.slice(0,4)
  for (const person of guards.slice(0,3))
    expect(perform(s,{...cmd,residentId:person.id}).ok).toBe(true)
  const next = {...cmd,residentId:guards[3].id}
  const first = s.expeditions[0].id
  expect(perform(s,next).ok).toBe(false)
  expect(perform(s,{type:'recallExpedition',tripId:first}).ok).toBe(true)
  expect(perform(s,next).ok).toBe(false)
  expect(perform(s,{type:'claimExpedition',tripId:first}).ok).toBe(true)
  expect(perform(s,next).ok).toBe(true)
  expect(s.expeditions).toHaveLength(3)
  expect(s.expeditionDepartures).toHaveLength(4)
})

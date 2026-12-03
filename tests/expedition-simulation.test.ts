import { describe, expect, it } from 'vitest'
import { EXPLORATION, RULES } from '../src/config/balance'
import type { State } from '../src/core/types'
import { advance, createGame, perform } from '../src/systems/game'
import { advanceExpeditions } from '../src/systems/expedition-simulation'
import { capacity, maxHP } from '../src/systems/metrics'

const start = 1_800_000_000_000

function dispatch(state: State, index = 0, durationSeconds = 3600, kits = 0) {
  const residentId = state.residents[index].id
  const result = perform(state, {type:'dispatchExpedition',residentId,durationSeconds,kits})
  if (!result.ok) throw new Error(result.message)
  return state.expeditions.at(-1)!
}

function settle(state: State, seconds: number) {
  advanceExpeditions(state, seconds, state.lastTick)
  state.lastTick += seconds * 1000
}

function kitRoom(state: State) {
  state.rooms.push({id:'med',kind:'medbay',x:3,y:0,level:1,size:1,heat:0,progress:0})
}

describe('废土行程的正式模型时间', () => {
  it('正常派遣后以固定种子遭遇致命战斗，遗体接回、清点和复活分开提交', () => {
    const s = createGame(start)
    const person = s.residents[0]
    s.seed = 2
    person.hp = 26
    s.items[0].holderId = person.id
    const trip = dispatch(s)
    const equipmentId = s.items[0].id
    advance(s,start + 899_000,true)
    expect(trip.phase).toBe('exploring')
    advance(s,start + 900_000,true)
    expect(trip.phase).toBe('encounter')
    advance(s,start + 902_000,true)
    expect(trip.phase).toBe('combat')
    expect(trip.enemy?.id).toBe('enemy')
    advance(s,start + 922_000,true)
    expect(trip.phase).toBe('dead')
    expect(trip.elapsedSeconds).toBe(922)
    expect(person.hp).toBe(0)
    expect(trip.credits).toBe(0)
    expect(trip.loot).toEqual([])
    expect(perform(s,{type:'revive',residentId:person.id}).ok).toBe(false)
    expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(false)
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(false)
    expect(perform(s,{type:'recoverExpedition',tripId:trip.id}).ok).toBe(true)
    const afterRecovery = structuredClone(trip)
    expect(perform(s,{type:'recoverExpedition',tripId:trip.id}).ok).toBe(false)
    expect(trip).toEqual(afterRecovery)
    advance(s,s.lastTick + EXPLORATION.recoverySeconds * 1000,true)
    expect(trip.phase).toBe('arrived')
    expect(person.hp).toBe(0)
    expect(s.items.find(i => i.id === equipmentId)?.holderId).toBe(person.id)
    const balance = s.resources.credits
    expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(true)
    expect(perform(s,{type:'revive',residentId:person.id}).ok).toBe(true)
    expect(s.resources.credits).toBe(balance - RULES.medical.reviveCost)
    expect(perform(s,{type:'revive',residentId:person.id}).ok).toBe(false)
  })

  it('相同战斗使用携带的医疗包，返程停止伤害和随机抽取', () => {
    const s = createGame(start)
    const person = s.residents[0]
    person.hp = 26
    s.seed = 2
    kitRoom(s)
    s.medical.kits = 2
    const trip = dispatch(s,0,3600,1)
    expect(s.medical.kits).toBe(1)
    settle(s,904)
    expect(trip.phase).toBe('combat')
    expect(trip.kits).toBe(0)
    expect(person.hp).toBeGreaterThan(26)
    expect(person.hp).toBeLessThanOrEqual(maxHP(person))
    expect(s.medical.kits).toBe(1)
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(true)
    const remaining = Math.ceil(904 * EXPLORATION.returnFraction)
    expect(trip.remainingSeconds).toBe(remaining)
    expect(trip.enemy).toBeNull()
    const frozen = [trip.seed, trip.events, trip.kits, person.hp]
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(false)
    settle(s,remaining - 1)
    expect(trip.phase).toBe('returning')
    settle(s,1)
    expect(trip.phase).toBe('arrived')
    expect([trip.seed, trip.events, trip.kits, person.hp]).toEqual(frozen)
  })

  it('分段、整段与多居民逆序均保持各行程的事件、战斗和伤亡一致', () => {
    const s = createGame(start)
    s.seed = 2
    s.residents[0].hp = 26
    dispatch(s,0,7200)
    dispatch(s,1,7200)
    const baseSeed = s.seed
    const split = structuredClone(s)
    const reversed = structuredClone(s)
    reversed.expeditions.reverse()
    const total = 11000
    settle(s, total)
    for (let left = total; left > 0; left -= 7) settle(split, Math.min(7,left))
    settle(reversed,total)
    expect(s).toEqual(split)
    expect(s.expeditions).toEqual(reversed.expeditions.reverse())
    expect(s.residents).toEqual(reversed.residents)
    expect(s.seed).toBe(baseSeed)
    expect(s.expeditions.every(t => t.log.length <= EXPLORATION.logLimit)).toBe(true)
  })

  it('最长八小时结清第 32 次事件后折返，长时间离线不循环生成行程', () => {
    const s = createGame(start)
    s.items.push({id:'w1',kind:'beaconCaster',holderId:s.residents[0].id})
    s.seed = 12
    const longest = Math.max(...EXPLORATION.durations)
    const trip = dispatch(s,0,longest)
    advance(s,start + longest * 1000,true)
    expect(trip.events).toBe(EXPLORATION.maxEvents)
    expect(trip.phase).toBe('encounter')
    expect(trip.elapsedSeconds).toBe(longest)
    advance(s,s.lastTick + 30 * 86400_000,true)
    expect(trip.phase).toBe('arrived')
    expect(trip.events).toBe(32)
    expect(trip.remainingSeconds).toBe(0)
    expect(trip.credits).toBeLessThanOrEqual(EXPLORATION.maxCredits)
    expect(trip.loot.length).toBeLessThanOrEqual(EXPLORATION.baseSlots + Math.floor(12 / EXPLORATION.strengthPerSlot))
    const settled = structuredClone(trip)
    advance(s,s.lastTick + 30 * 86400_000,true)
    expect(trip).toEqual(settled)
  })
})

describe('待领行囊', () => {
  it('超过离线事件预算后只结清安全返程，不多生成一次末次遭遇', () => {
    const s = createGame(start)
    s.items.push({id:'w1',kind:'beaconCaster',holderId:s.residents[0].id})
    s.seed = 12
    dispatch(s,0,Math.max(...EXPLORATION.durations))
    const capped = structuredClone(s)
    advance(capped,start + EXPLORATION.offlineSeconds * 1000,true)
    expect(capped.expeditions[0].phase).toBe('returning')
    const before = capped.expeditions[0]
    advance(s,start + 86400_000,true)
    const after = s.expeditions[0]
    expect(after.phase).toBe('arrived')
    expect([after.seed,after.events,after.kits,after.credits,after.loot]).toEqual(
      [before.seed,before.events,before.kits,before.credits,before.loot])
  })

  it('立即召回空行囊只结清一次，滚动名额和整备费保持已消耗', () => {
    const s = createGame(start)
    const initial = s.resources.credits
    const trip = dispatch(s)
    expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(true)
    expect(trip.phase).toBe('arrived')
    expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(true)
    expect(perform(s,{type:'claimExpedition',tripId:trip.id}).ok).toBe(false)
    expect(s.expeditionDepartures).toEqual([start])
    expect(s.resources.credits).toBe(initial - EXPLORATION.cost)
  })

  it('券、药与装备分别按剩余容量领取，原顺序保留待领物，重复点击不增发', () => {
    const s = createGame(start)
    const trip = dispatch(s)
    perform(s,{type:'recallExpedition',tripId:trip.id})
    trip.loot.push('signalPistol','surveyCoat')
    trip.credits = 8
    trip.kits = 2
    kitRoom(s)
    s.medical.kits = RULES.medical.kitsPerLevel - 1
    s.resources.credits = capacity(s).credits - 3
    const claim = () => perform(s,{type:'claimExpedition',tripId:trip.id})
    expect(claim().ok).toBe(true)
    expect(trip).toMatchObject({kits:1,credits:5,loot:['signalPistol','surveyCoat']})
    const full = structuredClone(s)
    expect(claim().ok).toBe(false)
    expect(s).toEqual(full)
    s.resources.credits -= 10
    s.medical.kits--
    const baseItem = s.items.find(i=>i.holderId === null)!
    expect(perform(s,{type:'equipItem',residentId:s.residents[1].id,itemId:baseItem.id}).ok).toBe(true)
    expect(claim().ok).toBe(true)
    expect(trip).toMatchObject({kits:0,credits:0,loot:['surveyCoat']})
    const found = s.items.find(i=>i.kind==='signalPistol')!
    expect(perform(s,{type:'equipItem',residentId:s.residents[1].id,itemId:found.id}).ok).toBe(true)
    expect(claim().ok).toBe(true)
    expect(s.expeditions).toEqual([])
    expect(claim().ok).toBe(false)
    expect(s.items.filter(i=>i.kind==='surveyCoat')).toHaveLength(1)
  })
})

import { describe, expect, it } from 'vitest'
import { ENTRANCE_LEVELS, RAID, RULES } from '../src/config/balance'
import type { Room, State } from '../src/core/types'
import { createGame, entranceStatus, entranceUpgradeQuote, perform, populationCap, recruitWait, weaponDamage } from '../src/systems/game'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { connected } from '../src/systems/layout'
import { capacity } from '../src/systems/metrics'
import { claimRaidReward, gateDefenseStatus, raidRoute, startRaid, stepRaid } from '../src/systems/raids'

function tick(state: State, seconds: number) {
  for (let i = 0; i < seconds; i++) stepRaid(state)
}

function invasion(count = 1) {
  const state = createGame(1_800_000_000_000)
  expect(startRaid(state, count).ok).toBe(true)
  return state
}

function reach(state: State, phase: NonNullable<State['raid']>['phase']) {
  for (let i = 0; state.raid?.phase !== phase && i < 2000; i++) stepRaid(state)
  expect(state.raid?.phase).toBe(phase)
}

function room(kind: Room['kind'], id: string, x: number, y: number, size = 1): Room {
  return { kind, id, x, y, size, level: 1, heat: 0, progress: 0 }
}

describe('外袭调度与攻门', () => {
  it('人口、间隔与战果积压保护；固定种子生成稳定敌群，拒绝并行和非法数量', () => {
    const s = createGame(1000)
    s.raidCooldown = 0
    s.seed = 1972
    const seed = s.seed
    tick(s, RAID.checkSeconds * 2)
    expect(s.seed).toBe(seed)
    expect(s.raid).toBeNull()
    s.peakPopulation = RAID.minPopulation
    s.raidCooldown = 3
    tick(s, 3)
    expect(s.seed).toBe(seed)
    const fork = structuredClone(s)
    reach(s, 'warning')
    reach(fork, 'warning')
    expect(s).toEqual(fork)
    expect(new Set(s.raid!.enemies.map(e => e.id)).size).toBe(s.raid!.enemies.length)
    expect(startRaid(s, 1).ok).toBe(false)
    expect(s).toEqual(fork)
    s.raid = null
    for (const count of [0, -1, NaN, 1.5, RAID.maxEnemies + 1]) expect(startRaid(s, count).ok).toBe(false)
    s.raidRewards = Array.from({length: RAID.maxPendingRewards}, (_,i) => ({raidId: 'a'+i, credits: 1, item: null}))
    s.raidCooldown = 0
    const blocked = structuredClone(s)
    tick(s, RAID.checkSeconds * 3)
    expect(s).toEqual(blocked)
  })

  it.each([1, 2, 3])('E05 等级 %i 的预警与攻门严格按秒推进，不受画面影响', level => {
    const s = createGame(1000)
    const door = s.rooms.find(r => r.kind === 'entrance')!
    door.level = level
    startRaid(s, 3)
    const hp = ENTRANCE_LEVELS[level - 1].hp
    const seconds = Math.ceil(hp / (3 * RAID.gateDamage))
    expect(gateDefenseStatus(s).estimatedBreachSeconds).toBe(RAID.warningSeconds + seconds)
    const crew = structuredClone(s.residents)
    tick(s, RAID.warningSeconds - 1)
    expect(gateDefenseStatus(s)).toMatchObject({ phase: 'warning', warningSecondsLeft: 1, hp })
    stepRaid(s)
    expect(gateDefenseStatus(s)).toMatchObject({ phase: 'breaching', hp })
    tick(s, seconds - 1)
    expect(s.raid!.gateHp).toBeGreaterThan(0)
    stepRaid(s)
    expect(gateDefenseStatus(s)).toMatchObject({ phase: 'combat', roomId: door.id, hp: 0 })
    expect(s.residents).toEqual(crew)
    expect(s.log.filter(entry => entry.text.includes('大门已突破'))).toHaveLength(1)
  })

  it('E05 零攻门压力不提供虚假倒计时，恢复正压力后仍可正常突破', () => {
    const s = invasion(1)
    reach(s, 'breaching')
    const hp = s.raid!.gateHp
    const gateDamage = RAID.gateDamage
    try {
      Object.assign(RAID, {gateDamage:0})
      tick(s, 20)
      expect(gateDefenseStatus(s)).toMatchObject({phase:'breaching',hp,estimatedBreachSeconds:null})
    } finally {
      Object.assign(RAID, {gateDamage})
    }
    reach(s, 'combat')
    expect(s.raid!.gateHp).toBe(0)
  })

  it('E06 预警时支援、攻门中调岗，只有正式且可战的居民参战；撤离即时生效', () => {
    const s = invasion()
    const door = s.raid!.roomId
    const [first, child, pregnant, arrival, dead] = s.residents
    for (const p of s.residents) p.roomId = null
    arrival.awaitingAssignment = true
    child.adultAt = s.lastTick + 1000
    pregnant.roomId = door
    pregnant.pregnancy = {fatherId: first.id, dueAt: s.lastTick + 1000}
    dead.hp = 0
    reach(s, 'breaching')
    expect(perform(s,{type:"assign",residentId:first.id,roomId:door}).ok).toBe(true)
    s.items.push({id:"armed",kind:"signalPistol",holderId:first.id})
    reach(s, 'combat')
    expect(gateDefenseStatus(s).defenderIds).toEqual([first.id])
    const enemy = s.raid!.enemies[0]
    const hp = enemy.hp
    const others = s.residents.filter(p => p !== first).map(p => p.hp)
    tick(s, RULES.combat.roundSeconds)
    expect(enemy.hp).toBeLessThan(hp)
    expect(s.residents.filter(p => p !== first).map(p => p.hp)).toEqual(others)
    expect(perform(s, {type:'assign', residentId:first.id, roomId:null}).ok).toBe(true)
    const after = [first.hp, enemy.hp]
    tick(s, RULES.combat.roundSeconds)
    expect([first.hp, enemy.hp]).toEqual(after)
  })
})

describe('房间推进与真实布局', () => {
  it('双梯井构成环路，逐个相邻边穿过同井电梯，合并房间仅战斗一次', () => {
    const s = invasion()
    const entry = s.rooms.find(r => r.kind === 'entrance')!
    const leftTop = room('lift','lt',0,0)
    const upper = room('power','upper',1,0,2)
    const rightTop = room('lift','rt',5,0)
    const leftLower = room('lift','ll',0,1)
    const lower = room('diner','lower',1,1,2)
    const rightLower = room('lift','rl',5,1)
    const far = room('quarters','far',6,1)
    s.rooms = [entry, leftTop, upper, rightTop, leftLower, lower, rightLower, far]
    s.residents.forEach(p => p.roomId = null)
    const group = structuredClone(s.raid!.enemies)
    const rooms: string[] = []
    reach(s, 'combat')
    while (s.raid!.phase !== 'resolved') {
      const previous = s.raid!.roomId
      const first = s.rooms.find(r => r.id === previous)!
      if (s.raid!.phase === 'combat' && !rooms.includes(previous)) rooms.push(previous)
      stepRaid(s)
      const next = s.rooms.find(r => r.id === s.raid!.roomId)!
      if (!s.raid!.outcome && first !== next) expect(connected(first, next)).toBe(true)
      expect(s.raid!.moves).toBeLessThanOrEqual(RAID.maxMoves)
    }
    expect(rooms.sort()).toEqual([entry.id, 'upper', 'lower', 'far'].sort())
    expect(new Set(s.raid!.visited).size).toBe(4)
    expect(s.raid!.outcome).toBe('escaped')
    expect(s.raid!.enemies).toEqual(group)
    expect(s.raidRewards).toEqual([])
    expect(gateDefenseStatus(s).hp).toBe(gateDefenseStatus(s).maxHp)
  })

  it('施工或事故挡住下一跳后在原地改道；断开的目标和孤立房间不能进入', () => {
    const s = invasion()
    s.residents.forEach(p => p.roomId = null)
    reach(s, 'moving')
    const raid = s.raid!
    const current = raid.roomId
    const target = raid.targetId!
    s.incidents.push({type:'fire', roomId:target, strength:1, age:1, spread:false})
    stepRaid(s)
    expect(raid.roomId).toBe(current)
    expect(raid.targetId).not.toBe(target)
    s.rooms = s.rooms.filter(r => r.id === current || r.id === target || r.kind === 'water')
    expect(raidRoute(s)).toEqual([])
    stepRaid(s)
    expect(raid.phase).toBe('resolved')
    expect(raid.visited).toEqual([current])
    expect(s.incidents).toHaveLength(1)
  })

  it('反复施工中断移动也会用尽路径预算，敌群不会永久占用前哨', () => {
    const s = invasion()
    s.residents.forEach(p => p.roomId = null)
    reach(s, 'moving')
    const raid = s.raid!
    const at = raid.roomId
    while (raid.phase === 'moving') {
      // A new fire invalidates the chosen edge as the previous fire is extinguished.
      s.incidents = [{type:'fire', roomId:raid.targetId!, strength:1, age:0, spread:false}]
      stepRaid(s)
      expect(raid.roomId).toBe(at)
      expect(raid.moves).toBeLessThanOrEqual(RAID.maxMoves)
    }
    expect(raid.moves).toBe(RAID.maxMoves)
    expect(raid.outcome).toBe('escaped')
  })

  it('沿路保留敌人 ID 和残血，模型记录两房伤亡；同一队列按种子可重放', () => {
    const s = invasion(2)
    const raid = s.raid!
    const current = raid.roomId
    const power = s.rooms.find(r => r.kind === 'power')!
    s.residents.forEach(p => p.roomId = null)
    const [first, second] = s.residents
    s.items.push({id:"armed",kind:"signalPistol",holderId:first.id})
    first.roomId = current
    second.roomId = power.id
    first.hp = second.hp = 1
    reach(s,'combat')
    const fork = structuredClone(s)
    for (const sim of [s, fork]) {
      const group = sim.raid!.enemies.map(e => e.id)
      reach(sim, 'moving')
      const wounds = structuredClone(sim.raid!.enemies)
      expect(wounds[0].hp).toBeLessThan(RAID.enemy.maxHP)
      reach(sim, 'combat')
      expect(sim.raid!.roomId).toBe(power.id)
      expect(sim.raid!.enemies).toEqual(wounds)
      reach(sim, 'resolved')
      expect(sim.raid!.deadIds).toEqual([first.id, second.id])
      expect(sim.raid!.enemies.map(e => e.id)).toEqual(group)
    }
    expect(s).toEqual(fork)
  })
})

describe('建设券与独立装备战果', () => {
  it('入口击退，先领建设券、满仓留件；再次操作与下一场奖励相互隔离', () => {
    const s = invasion()
    reach(s,'combat')
    const raid = s.raid!
    const guard = s.residents.find(p => p.roomId === raid.roomId)!
    s.items.push({id:'gun',kind:'signalPistol',holderId:guard.id})
    raid.enemies[0].hp = 1
    // After the guaranteed last hit, the drop roll with this seed is below itemChance.
    s.seed = 8
    reach(s,'resolved')
    const first = raid.id
    expect(raid.outcome).toBe('repelled')
    expect(s.raidRewards).toEqual([{raidId:first,credits:RAID.credits,item:RAID.itemKind}])
    const before = s.resources.credits
    expect(claimRaidReward(s,first).ok).toBe(true)
    expect(s.resources.credits).toBe(before + RAID.credits)
    expect(s.raidRewards[0].item).toBe(RAID.itemKind)
    const full = structuredClone(s)
    expect(claimRaidReward(s,first).ok).toBe(false)
    expect(s).toEqual(full)
    stepRaid(s)
    startRaid(s,1)
    expect(s.raid!.id).not.toBe(first)
    const inStorage = s.items.find(item => item.holderId === null)!
    expect(perform(s,{type:'equipItem',residentId:guard.id,itemId:inStorage.id}).ok).toBe(true)
    expect(claimRaidReward(s,first).ok).toBe(true)
    expect(s.raidRewards).toEqual([])
    expect(s.resources.credits).toBe(before + RAID.credits)
    const paid = structuredClone(s)
    expect(claimRaidReward(s,first).ok).toBe(false)
    expect(s).toEqual(paid)
  })

  it('建设券接近上限时只扣除实际到账部分，未领余额保持整数', () => {
    const s = createGame(1000)
    const max = capacity(s).credits
    s.resources.credits = max - 5
    s.raidRewards.push({raidId:'a123',credits:35,item:null})
    expect(claimRaidReward(s,'a123').ok).toBe(true)
    expect(s.resources.credits).toBe(max)
    expect(s.raidRewards[0].credits).toBe(30)
    expect(claimRaidReward(s,'a123').ok).toBe(false)
    s.resources.credits -= 30
    expect(claimRaidReward(s,'a123').ok).toBe(true)
    expect(s.resources.credits).toBe(max)
    expect(s.raidRewards).toEqual([])
  })
})

describe('正式经营命令与外袭联动', () => {
  it.each([1, 2, 3])('E01/E03/E04 等级 %i 满岗接待、满床和冷却拒绝均保持原有计数', level => {
    const s = createGame(10_000)
    const entrance = s.rooms.find(r => r.kind === 'entrance')!
    s.resources.credits = 1200
    const beds = populationCap(s)
    for (let expectedLevel = 1; expectedLevel < level; expectedLevel++) {
      expect(perform(s,{type:'upgrade',roomId:entrance.id,expectedLevel}).ok).toBe(true)
    }
    expect(populationCap(s)).toBe(beds)
    const seats = ENTRANCE_LEVELS[level - 1].capacity
    for (const p of s.residents) {
      if (entranceStatus(s).guardIds.length === seats) break
      perform(s,{type:'assign',residentId:p.id,roomId:entrance.id})
    }
    expect(entranceStatus(s).guardIds.length).toBe(seats)
    expect(perform(s,{type:'recruit'}).ok).toBe(true)
    const wait = recruitWait(s)
    const first = s.residents.at(-1)!
    first.stats.C = 10
    expect(recruitWait(s)).toBe(wait)
    const locked = structuredClone(s)
    expect(perform(s,{type:'recruit'}).ok).toBe(false)
    expect(s).toEqual(locked)
    s.lastTick += wait * 1000
    expect(perform(s,{type:'recruit'}).ok).toBe(true)
    expect(entranceStatus(s).waitingArrivalIds.length).toBe(2)
    expect(entranceStatus(s).guardIds.length).toBe(seats)
    s.lastTick += recruitWait(s) * 1000
    const full = structuredClone(s)
    expect(perform(s,{type:'recruit'}).ok).toBe(false)
    expect(perform(s,{type:'assign',residentId:first.id,roomId:entrance.id}).ok).toBe(false)
    expect(perform(s,{type:'demolish',roomId:entrance.id}).ok).toBe(false)
    expect(perform(s,{type:'build',kind:'entrance',x:1,y:2}).ok).toBe(false)
    expect(s).toEqual(full)
  })

  it('E07 从预警至跨楼层全部禁止升级，结束时重新开放；各阶段可招募及调配', () => {
    const s = invasion()
    const door = s.raid!.roomId
    s.residents.forEach(p => p.roomId = null)
    for (const phase of ['warning','breaching','combat','moving'] as const) {
      reach(s,phase)
      const before = structuredClone(s)
      expect(entranceUpgradeQuote(s).canUpgrade).toBe(false)
      expect(perform(s,{type:'upgrade',roomId:door,expectedLevel:1}).ok).toBe(false)
      expect(s).toEqual(before)
      expect(perform(s,{type:'assign',residentId:s.residents[0].id,roomId:door}).ok).toBe(true)
      expect(perform(s,{type:'assign',residentId:s.residents[0].id,roomId:null}).ok).toBe(true)
      if (phase === 'combat') expect(perform(s,{type:'recruit'}).ok).toBe(true)
    }
    reach(s,'resolved')
    expect(entranceUpgradeQuote(s).canUpgrade).toBe(true)
    expect(perform(s,{type:'upgrade',roomId:door,expectedLevel:1}).ok).toBe(true)
    expect(gateDefenseStatus(s).hp).toBe(ENTRANCE_LEVELS[1].hp)
  })

  it('交战中移交武器影响下回合，战场内可治疗，复活后须重新派岗', () => {
    const s = invasion(2)
    const door = s.raid!.roomId
    const guard = s.residents.find(p => p.roomId === door)!
    const reserve = s.residents.find(p => p.roomId !== door)!
    s.items.push({id:'w1',kind:'arcCarbine',holderId:reserve.id})
    reach(s,'combat')
    const enemy = s.raid!.enemies[0]
    const hp = enemy.hp
    expect(perform(s,{type:'transferItem',itemId:'w1',fromId:reserve.id,toId:guard.id}).ok).toBe(true)
    const damage = weaponDamage(s,guard.id)!
    tick(s,RULES.combat.roundSeconds)
    expect(hp - enemy.hp).toBeGreaterThanOrEqual(damage.min)
    expect(hp - enemy.hp).toBeLessThanOrEqual(damage.max)
    s.medical.kits = 1
    const before = guard.hp
    expect(perform(s,{type:'heal',residentId:guard.id,expectedHp:before}).ok).toBe(true)
    expect(guard.hp).toBeGreaterThan(before)
    guard.hp = 1
    tick(s,RULES.combat.roundSeconds)
    expect(guard.hp).toBe(0)
    expect(perform(s,{type:'revive',residentId:guard.id}).ok).toBe(true)
    expect(gateDefenseStatus(s).defenderIds).not.toContain(guard.id)
    expect(perform(s,{type:'assign',residentId:guard.id,roomId:door}).ok).toBe(true)
    expect(s.raid!.deadIds).toContain(guard.id)
  })
})

describe('施工期间移动目标的稳定引用', () => {
  it.each(['build','upgrade'] as const)('%s 触发左侧合并、重定向、拆除及续档后依法改道', operation => {
    let s = createGame(1_800_000_000_000)
    s.resources.credits = 9000
    const oldPower = s.rooms.find(r => r.kind === 'power')!
    // A second power station on another branch makes later demolition legal.
    expect(perform(s,{type:'build',kind:'power',x:3,y:0}).ok).toBe(true)
    let leftId: string | undefined
    if (operation === 'upgrade') {
      expect(perform(s,{type:'upgrade',roomId:oldPower.id}).ok).toBe(true)
      const built = perform(s,{type:'build',kind:'power',x:-6,y:0})
      expect(built.ok).toBe(true)
      leftId = built.roomId
    }
    for (const p of s.residents) expect(perform(s,{type:'assign',residentId:p.id,roomId:null}).ok).toBe(true)
    startRaid(s,1)
    reach(s,'moving')
    expect(s.raid!.targetId).toBe(oldPower.id)
    const origin = s.raid!.roomId
    const group = structuredClone(s.raid!.enemies)
    const merged = operation === 'build'
      ? perform(s,{type:'build',kind:'power',x:-6,y:0})
      : perform(s,{type:'upgrade',roomId:leftId!})
    expect(merged.ok).toBe(true)
    expect(merged.roomId).not.toBe(oldPower.id)
    expect(s.rooms.find(r => r.id === merged.roomId)).toMatchObject({size:2,x:-6})
    expect(s.raid).toMatchObject({phase:'moving',roomId:origin,targetId:merged.roomId})
    s = decodeSave(encodeSave(s))
    expect(s.rooms.some(r => r.id === oldPower.id)).toBe(false)
    expect(perform(s,{type:'demolish',roomId:merged.roomId!}).ok).toBe(true)
    expect(s.raid).toMatchObject({phase:'moving',roomId:origin,targetId:null})
    s = decodeSave(encodeSave(s))
    stepRaid(s)
    const next = s.rooms.find(r => r.id === s.raid!.targetId)!
    expect(connected(s.rooms.find(r => r.id === origin)!,next)).toBe(true)
    expect(s.raid!.roomId).toBe(origin)
    expect(s.raid!.remaining).toBe(RAID.moveSeconds)
    reach(s, 'resolved')
    expect(s.raid!.visited).not.toContain(oldPower.id)
    expect(s.raid!.visited).not.toContain(merged.roomId)
    expect(s.raid!.enemies).toEqual(group)
    expect(decodeSave(encodeSave(s)).raid!.outcome).toBe('escaped')
  })
})

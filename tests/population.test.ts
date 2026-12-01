import { describe, expect, it } from 'vitest'
import { RULES } from '../src/config/balance'
import type { Action, Kind, Stat, State } from '../src/core/types'
import {
  advance, buildingUnlock, buildReason, consumption, createGame, lifeStatus, pairReason,
  perform, populationStatus, trainingStatus,
} from '../src/systems/game'

const start = 1_750_000_000_000
const threeHours = 10_800_000

function act(state: State, action: Action) {
  const result = perform(state, action)
  expect(result.ok, result.message).toBe(true)
  return result
}

function reject(state: State, action: Action) {
  const before = structuredClone(state)
  expect(perform(state, action).ok).toBe(false)
  expect(state).toEqual(before)
}

function preparedHousehold() {
  const state = createGame(start)
  const mother = state.residents[4]
  const father = state.residents[5]
  const quarters = state.rooms.find(r => r.kind === 'quarters')!
  act(state, { type: 'assign', residentId: father.id, roomId: quarters.id })
  const pair = { type: 'startPair', motherId: mother.id, fatherId: father.id } as const
  return { state, mother, father, quarters, pair }
}

describe('P1 配对与亲属关系', () => {
  it('核对拒绝优先级并拒绝祖孙和半同胞，均不改档', () => {
    const { state, mother, father, quarters, pair } = preparedHousehold()
    const [first, second, third, fourth] = state.residents
    expect(state.residents.map(p => p.sex)).toEqual(['female', 'male', 'female', 'male', 'female', 'male'])
    expect(state.residents.every(p => p.adultAt === null && p.pregnancy === null && p.parents === null)).toBe(true)
    expect(lifeStatus(state, 'missing')).toBeNull()
    function check(reason: string, motherId = mother.id, fatherId = father.id) {
      expect(pairReason(state, motherId, fatherId)).toBe(reason)
      reject(state, { ...pair, motherId, fatherId })
    }
    check('missing', 'absent')
    check('sameResident', mother.id, mother.id)
    check('sex', mother.id, first.id)
    father.adultAt = start + 1000
    check('child')
    father.adultAt = null
    mother.parents = [third.id, fourth.id]
    third.parents = [first.id, father.id]
    check('kin')
    third.parents = null
    mother.parents = [first.id, second.id]
    father.parents = [third.id, second.id]
    check('kin')
    mother.parents = father.parents = null
    act(state, { type: 'assign', residentId: father.id, roomId: null })
    check('quarters')
    act(state, { type: 'assign', residentId: father.id, roomId: quarters.id })
    state.resources.power = 0
    state.incidents.push({ type: 'fire', roomId: quarters.id, strength: 1, age: 0, spread: false })
    check('fire')
    state.incidents = []
    check('noPower')
    state.resources.power = 76
    act(state, pair)
    check('busy')
  })

  it('断电与灭火暂停配对，合并重定向；另一个家庭可独立开始和取消', () => {
    const { state, mother, father, pair, quarters } = preparedHousehold()
    act(state, pair)
    advance(state, start + 58_000)
    state.resources.power = 0
    advance(state, start + 59_000)
    state.resources.power = 76
    state.incidents.push({ type: 'fire', roomId: quarters.id, strength: 1, age: 0, spread: false })
    advance(state, start + 60_000)
    expect(state.pairs[0].elapsedSeconds).toBe(58)
    const joined = act(state, { type: 'build', kind: 'quarters', x: -4, y: 1 }).roomId!
    expect(joined).not.toBe(quarters.id)
    expect([mother.roomId, father.roomId]).toEqual([joined, joined])
    const [otherMother, otherFather] = state.residents
    for (const resident of [otherMother, otherFather])
      act(state, { type: 'assign', residentId: resident.id, roomId: joined })
    act(state, { type: 'startPair', motherId: otherMother.id, fatherId: otherFather.id })
    act(state, { type: 'assign', residentId: mother.id, roomId: joined })
    advance(state, start + 61_000)
    expect(state.pairs.map(p => p.elapsedSeconds)).toEqual([59, 1])
    expect(lifeStatus(state, mother.id)).toMatchObject({ phase: 'pairing', remainingSeconds: 1, partnerId: father.id })
    act(state, { type: 'cancelPair', residentId: otherFather.id })
    reject(state, { type: 'cancelPair', residentId: otherMother.id })
    advance(state, start + 62_000)
    expect(state.pairs).toEqual([])
    expect(mother.pregnancy).toEqual({ fatherId: father.id, dueAt: state.lastTick + threeHours })
    for (const resident of [mother, father]) act(state, { type: 'assign', residentId: resident.id, roomId: null })
    expect(lifeStatus(state, mother.id)).toMatchObject({ phase: 'pregnant', canAssign: true, canRescue: false })
    expect(lifeStatus(state, father.id)?.phase).toBe('adult')
  })

  it('换岗及拆除会取消当前配对并清掉进度', () => {
    const { state, mother, pair, quarters } = preparedHousehold()
    act(state, pair)
    advance(state, start + 17_000)
    act(state, { type: 'assign', residentId: mother.id, roomId: null })
    expect(state.pairs).toEqual([])
    act(state, { type: 'assign', residentId: mother.id, roomId: quarters.id })
    act(state, pair)
    expect(state.pairs[0].elapsedSeconds).toBe(0)
    // Another wing supplies enough beds to remove the original quarters.
    act(state, { type: 'build', kind: 'quarters', x: 3, y: 0 })
    act(state, { type: 'demolish', roomId: quarters.id })
    expect(state.pairs).toEqual([])
    expect(mother.roomId).toBeNull()
  })
})

describe('P2/P3 出生、成年和离线时间', () => {
  it('到期和空床共同决定接生，最后一床的两种提交顺序各只接收一个居民', () => {
    const { state, mother, father, pair, quarters } = preparedHousehold()
    act(state, { type: 'recruit' })
    act(state, pair)
    advance(state, start + 60_000)
    const due = state.lastTick + threeHours
    const birth = { type: 'giveBirth', motherId: mother.id } as const
    advance(state, due - 1000, true)
    reject(state, birth)
    expect(lifeStatus(state, mother.id)?.remainingSeconds).toBe(1)
    advance(state, due, true)
    expect(lifeStatus(state, mother.id)).toMatchObject({ phase: 'birthReady', birthBlock: null })
    const birthFirst = structuredClone(state)
    act(birthFirst, birth)
    reject(birthFirst, { type: 'recruit' })
    expect(populationStatus(birthFirst)).toEqual({ count: 8, capacity: 8, peak: 8 })
    act(state, { type: 'recruit' })
    expect(lifeStatus(state, mother.id)?.birthBlock).toBe('full')
    reject(state, birth)
    state.incidents.push({ type: 'fire', roomId: quarters.id, strength: 1, age: 0, spread: false })
    expect(lifeStatus(state, mother.id)?.birthBlock).toBe('fire')
    reject(state, birth)
    advance(state, due + 2_000)
    act(state, { type: 'build', kind: 'quarters', x: -4, y: 1 })
    const oldUse = consumption(state)
    const next = state.nextId
    act(state, birth)
    const child = state.residents.at(-1)!
    expect(child).toMatchObject({
      id: 'p' + next, parents: [mother.id, father.id], adultAt: state.lastTick + threeHours,
      roomId: null, level: 1, xp: 0, pregnancy: null, trainingSeconds: 0,
    })
    expect(consumption(state).water - oldUse.water).toBeCloseTo(RULES.economy.waterPerPerson)
    expect(consumption(state).food - oldUse.food).toBeCloseTo(RULES.economy.foodPerPerson)
    expect(populationStatus(state)).toEqual({ count: 9, capacity: 14, peak: 9 })
    expect(mother.pregnancy).toBeNull()
    reject(state, birth)
  })

  it.each([[179, false, true], [180, false, true], [181, false, false], [179, true, false]] as const)(
    '%i 秒，显式离线 %s，配对完成 %s', (seconds, offline, complete) => {
      const { state, mother, pair } = preparedHousehold()
      act(state, pair)
      advance(state, start + 999, offline)
      expect(state.lastTick).toBe(start)
      advance(state, start + seconds * 1000, offline)
      expect(Boolean(mother.pregnancy)).toBe(complete)
      expect(state.pairs.length).toBe(complete ? 0 : 1)
      if (!complete) expect(state.pairs[0].elapsedSeconds).toBe(0)
    }
  )

  it('三天后到期和成年各记一次期限，配对仍为零，消耗与前 180 秒相同', () => {
    const { state, mother, father, pair } = preparedHousehold()
    act(state, pair)
    const [pregnant, sire, child] = state.residents
    pregnant.pregnancy = { fatherId: sire.id, dueAt: start + threeHours }
    child.adultAt = start + threeHours - 1000
    child.roomId = null
    child.parents = [mother.id, father.id]
    const short = structuredClone(state)
    advance(short, start + 180_000, true)
    const end = start + 3 * 86_400_000
    advance(state, end, true)
    expect(state.lastTick).toBe(end)
    expect(state.resources).toEqual(short.resources)
    expect(state.pairs[0].elapsedSeconds).toBe(0)
    expect(state.residents).toHaveLength(6)
    expect(state.seed).toBe(short.seed)
    expect(state.incidents).toEqual([])
    expect(lifeStatus(state, pregnant.id)?.phase).toBe('birthReady')
    expect(lifeStatus(state, child.id)?.phase).toBe('adult')
    expect(state.log.filter(entry => entry.time > start).map(entry => entry.time)).toEqual([
      start + threeHours, start + threeHours - 1000,
    ])
    const settled = structuredClone(state)
    for (const repeat of [end, start, end + 999]) advance(state, repeat, true)
    expect(state).toEqual(settled)
    act(state, { type: 'assign', residentId: child.id, roomId: state.rooms.find(r => r.kind === 'diner')!.id })
  })
})

describe('P4 岗位占用与救援资格', () => {
  it('孕妇独守时火势按无人处理，支援者可灭火；孕妇保留岗位且可继续生产', () => {
    const { state, mother, father } = preparedHousehold()
    const diner = state.rooms.find(r => r.kind === 'diner')!
    act(state, { type: 'assign', residentId: state.residents[2].id, roomId: null })
    act(state, { type: 'assign', residentId: mother.id, roomId: diner.id })
    mother.pregnancy = { fatherId: father.id, dueAt: start + threeHours }
    state.incidents.push({ type: 'fire', roomId: diner.id, age: 0, spread: false, strength: 2 })
    const { hp, xp } = mother
    const progress = diner.progress
    advance(state, start + 1000)
    expect(state.incidents.find(i => i.type === 'fire')!.strength).toBeCloseTo(2 - RULES.fire.fuelLoss)
    const unguarded = structuredClone(state)
    const fire = unguarded.incidents.find(i => i.type === 'fire')!
    fire.strength = 20
    fire.age = RULES.fire.spreadAge - 1
    unguarded.seed = 1
    advance(unguarded, unguarded.lastTick + 1000)
    expect(fire.spread).toBe(true)
    expect(unguarded.incidents.some(i => i.roomId !== diner.id)).toBe(true)
    expect(mother).toMatchObject({ hp, xp, roomId: diner.id })
    expect(diner.progress).toBe(progress)
    act(state, { type: 'assign', residentId: father.id, roomId: diner.id })
    advance(state, start + 2000)
    expect(state.incidents).toEqual([])
    expect(mother).toMatchObject({ hp, xp })
    expect(father.hp).toBeLessThan(hp)
    expect(father.xp).toBe(RULES.fire.xp)
    advance(state, start + 3000)
    expect(diner.progress).toBeGreaterThan(progress)
    act(state, { type: 'assign', residentId: mother.id, roomId: null })
    state.incidents.push({ type: 'fire', roomId: diner.id, age: 0, spread: false, strength: 1 })
    reject(state, { type: 'assign', residentId: mother.id, roomId: diner.id })
    const child = state.residents[2]
    child.adultAt = state.lastTick + threeHours
    expect(lifeStatus(state, child.id)).toMatchObject({ phase: 'child', canAssign: false, canRescue: false })
    reject(state, { type: 'assign', residentId: child.id, roomId: diner.id })
    reject(state, { type: 'equip', residentId: child.id })
    reject(state, { type: 'claimTraining', residentId: child.id })
  })
})

const courses: [Kind, Stat, number][] = [
  ['strengthRoom', 'S', 6], ['perceptionRoom', 'P', 8], ['agilityRoom', 'A', 10],
  ['intelligenceRoom', 'I', 12], ['enduranceRoom', 'E', 14], ['charismaRoom', 'C', 16], ['luckRoom', 'L', 18],
]

describe('P5 人口解锁与七维训练', () => {
  it('从七人到八人的出生立即解锁感知训练室', () => {
    const { state, mother, father } = preparedHousehold()
    act(state, { type: 'recruit' })
    const build = { type: 'build', kind: 'perceptionRoom', x: 3, y: 0 } as const
    expect(buildingUnlock(state, 'entrance')).toBeNull()
    expect(buildingUnlock(state, build.kind)).toEqual({ required: 8, peak: 7, unlocked: false })
    expect(buildReason(state, build.kind, build.x, build.y)).toBeTruthy()
    reject(state, build)
    mother.pregnancy = { fatherId: father.id, dueAt: state.lastTick }
    act(state, { type: 'giveBirth', motherId: mother.id })
    expect(buildingUnlock(state, build.kind)).toEqual({ required: 8, peak: 8, unlocked: true })
    expect(buildReason(state, build.kind, build.x, build.y)).toBeNull()
    act(state, build)
  })

  it('感知室合并保留个人进度，不同训练房换岗与拆房清除进度', () => {
    const state = createGame(start)
    state.peakPopulation = 10
    state.resources.credits = 2_000
    const trainee = state.residents[0]
    const initial = act(state, { type: 'build', kind: 'perceptionRoom', x: -6, y: 0 }).roomId!
    act(state, { type: 'assign', residentId: trainee.id, roomId: initial })
    advance(state, start + 11_000)
    const joined = act(state, { type: 'build', kind: 'perceptionRoom', x: -8, y: 0 }).roomId!
    expect(joined).not.toBe(initial)
    expect(trainee).toMatchObject({ roomId: joined, trainingSeconds: 11 })
    const agility = act(state, { type: 'build', kind: 'agilityRoom', x: 3, y: 0 }).roomId!
    act(state, { type: 'assign', residentId: trainee.id, roomId: agility })
    expect(trainingStatus(state, trainee.id)).toMatchObject({ stat: 'A', elapsedSeconds: 0 })
    advance(state, start + 18_000)
    expect(trainee.trainingSeconds).toBe(7)
    act(state, { type: 'demolish', roomId: agility })
    expect(trainee).toMatchObject({ roomId: null, trainingSeconds: 0 })
  })

  it.each(courses)('%s 达到峰值后可建，训练基础 %s', (kind, stat, threshold) => {
    const state = createGame(start)
    state.peakPopulation = threshold
    expect(buildingUnlock(state, kind)).toEqual({ required: threshold, peak: threshold, unlocked: true })
    const roomId = act(state, { type: 'build', kind, x: 3, y: 0 }).roomId!
    const resident = state.residents[0]
    resident.stats[stat] = 4
    act(state, { type: 'assign', residentId: resident.id, roomId })
    act(state, { type: 'equip', residentId: resident.id })
    const before = { ...resident.stats }
    advance(state, start + 150_000, true)
    state.resources.power = 0
    advance(state, start + 160_000, true)
    expect(trainingStatus(state, resident.id)).toEqual({ stat, status: 'noPower', elapsedSeconds: 150, requiredSeconds: 300 })
    state.resources.power = 76
    advance(state, start + 310_000, true)
    expect(trainingStatus(state, resident.id)?.status).toBe('ready')
    const claim = { type: 'claimTraining', residentId: resident.id } as const
    const oldHP = resident.hp
    act(state, claim)
    expect(resident.stats).toEqual({ ...before, [stat]: 5 })
    expect(resident.hp).toBe(oldHP)
    reject(state, claim)
    for (const type of ['collect', 'upgrade', 'rush'] as const)
      reject(state, { type, roomId })
  })
})

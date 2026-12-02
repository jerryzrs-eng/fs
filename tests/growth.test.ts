import { describe, expect, it } from 'vitest'
import type { Action, State } from '../src/core/types'
import {
  advance, buildCost, capacity, consumption, createGame, isPowered, maxHP, perform, reserves,
  recruitWait, roomSeconds, roomStatus, roomWidth, rushRisk, statBreakdown, trainingStatus, workerCap,
} from '../src/systems/game'

const start = 1_750_000_000_000
const day = 86_400_000

function act(state: State, action: Action) {
  const result = perform(state, action)
  expect(result.ok, result.message).toBe(true)
  return result
}

function rejectsWithoutChanges(state: State, action: Action) {
  const before = structuredClone(state)
  expect(perform(state, action).ok).toBe(false)
  expect(state).toEqual(before)
}

function buildGym(state: State, x = 3, y = 0) {
  const { roomId } = act(state, { type: 'build', kind: 'strengthRoom', x, y })
  return state.rooms.find(room => room.id === roomId)!
}

function trainingGame(x = 3) {
  const state = createGame(start)
  state.resources.credits = 2_000
  const gym = buildGym(state, x)
  const person = state.residents[0]
  person.stats.S = 4
  act(state, { type: 'assign', residentId: person.id, roomId: gym.id })
  return { state, gym, person }
}

describe('work gloves and effective SPECIAL', () => {
  it('starts and recruits with legal growth state, and queries have no side effects', () => {
    const state = createGame(start)
    expect(state.version).toBe(7)
    expect(state.items).toEqual([{ id: expect.any(String), kind: 'workGloves', holderId: null }])
    expect(state.residents.every(person => person.trainingSeconds === 0)).toBe(true)
    const wearer = state.residents[0]
    act(state, { type: 'equip', residentId: wearer.id })
    const count = state.residents.length
    act(state, { type: 'recruit' })
    expect(state.residents).toHaveLength(count + 1)
    const newcomer = state.residents[count]
    expect(newcomer).toMatchObject({ trainingSeconds: 0, roomId: null })
    expect(state.items.find(item => item.kind === 'workGloves')!.holderId).toBe(wearer.id)
    const before = structuredClone(state)
    expect(trainingStatus(state, newcomer.id)).toEqual({ stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 })
    expect(statBreakdown(state, newcomer.id, 'S')).toEqual({ base: newcomer.stats.S, bonus: 0, effective: newcomer.stats.S })
    expect(trainingStatus(state, 'missing')).toBeNull()
    expect(statBreakdown(state, 'missing', 'S')).toBeNull()
    expect(state).toEqual(before)
  })

  it('requires the sole holder to release the gloves before another resident can take them', () => {
    const state = createGame(start)
    const [first, second] = state.residents
    first.stats.S = 4
    second.stats.S = 10
    expect(statBreakdown(state, first.id, 'S')).toEqual({ base: 4, bonus: 0, effective: 4 })
    const baseStats = structuredClone(first.stats)
    const credits = state.resources.credits
    for (const type of ['equip', 'unequip', 'claimTraining'] as const)
      rejectsWithoutChanges(state, { type, residentId: 'missing' })
    rejectsWithoutChanges(state, { type: 'unequip', residentId: first.id })
    act(state, { type: 'equip', residentId: first.id })
    expect(statBreakdown(state, first.id, 'S')).toEqual({ base: 4, bonus: 2, effective: 6 })
    expect(statBreakdown(state, first.id, 'A')).toEqual({ base: first.stats.A, bonus: 0, effective: first.stats.A })
    rejectsWithoutChanges(state, { type: 'equip', residentId: first.id })
    rejectsWithoutChanges(state, { type: 'equip', residentId: second.id })
    rejectsWithoutChanges(state, { type: 'unequip', residentId: second.id })
    act(state, { type: 'unequip', residentId: first.id })
    act(state, { type: 'equip', residentId: second.id })
    expect(statBreakdown(state, first.id, 'S')?.effective).toBe(4)
    expect(statBreakdown(state, second.id, 'S')).toEqual({ base: 10, bonus: 2, effective: 12 })
    expect(first.stats).toEqual(baseStats)
    expect(state.resources.credits).toBe(credits)
  })

  it('applies the current effective strength only to subsequent generator work and risk', () => {
    const state = createGame(start)
    const person = state.residents[0]
    const generator = state.rooms.find(room => room.kind === 'power')!
    const diner = state.rooms.find(room => room.kind === 'diner')!
    person.stats.S = 4
    const oldRisk = rushRisk(state, generator)
    act(state, { type: 'equip', residentId: person.id })
    expect(generator.progress).toBe(1)
    act(state, { type: 'unequip', residentId: person.id })
    act(state, { type: 'collect', roomId: generator.id })
    for (const worker of state.residents) worker.happiness = 85
    const oldCycle = roomSeconds(state, generator)
    const diningCycle = roomSeconds(state, diner)
    const maxHealth = maxHP(person)
    advance(state, start + 2_000)
    const beforeEquip = generator.progress
    expect(beforeEquip).toBeCloseTo(2 / oldCycle)
    act(state, { type: 'equip', residentId: person.id })
    expect(generator.progress).toBe(beforeEquip)
    const newCycle = roomSeconds(state, generator)
    expect(newCycle).toBeLessThan(oldCycle)
    expect(rushRisk(state, generator)).toBeLessThan(oldRisk)
    expect(roomSeconds(state, diner)).toBe(diningCycle)
    expect(maxHP(person)).toBe(maxHealth)
    advance(state, start + 5_000)
    expect(generator.progress).toBeCloseTo(beforeEquip + 3 / newCycle)
    act(state, { type: 'unequip', residentId: person.id })
    expect(roomSeconds(state, generator)).toBe(oldCycle)
    expect(rushRisk(state, generator)).toBe(oldRisk)
  })

  it('keeps pay, welcoming, recovery and firefighting tied to L, C, I and E respectively', () => {
    function outcomes(rank: number, equip: boolean) {
      const state = createGame(start)
      const person = state.residents[0]
      Object.assign(person.stats, { L: rank, C: rank, I: rank, E: rank })
      if (equip) act(state, { type: 'equip', residentId: person.id })
      const initialCredits = state.resources.credits
      act(state, { type: 'collect', roomId: person.roomId! })
      const pay = state.resources.credits - initialCredits
      const entry = state.rooms.find(room => room.kind === 'entrance')!
      act(state, { type: 'assign', residentId: person.id, roomId: entry.id })
      act(state, { type: 'recruit' })
      const wait = recruitWait(state)
      person.hp = 85
      advance(state, start + 1_000)
      const recovered = person.hp - 85
      const gym = buildGym(state)
      act(state, { type: 'assign', residentId: person.id, roomId: gym.id })
      state.incidents.push({ type: 'fire', roomId: gym.id, strength: 38, age: 0, spread: false })
      advance(state, start + 2_000)
      return { pay, wait, recovered, fireRemaining: state.incidents.find(i => i.type === 'fire')!.strength }
    }
    const low = outcomes(1, false)
    const high = outcomes(9, false)
    expect(outcomes(1, true)).toEqual(low)
    expect(outcomes(9, true)).toEqual(high)
    expect(high.pay).toBeGreaterThan(low.pay)
    expect(high.wait).toBeLessThan(low.wait)
    expect(high.recovered).toBeGreaterThan(low.recovered)
    expect(high.fireRemaining).toBeLessThan(low.fireRemaining)
  })
})

describe('strength room topology and assignments', () => {
  it('uses standard grid, power, price and staffing rules, and rejects production commands', () => {
    const state = createGame(start)
    state.resources.credits = 2_000
    const initialDraw = consumption(state).power
    expect(buildCost(state, 'strengthRoom')).toBe(150)
    const gym = buildGym(state)
    expect(gym).toMatchObject({ size: 1, level: 1, heat: 0, progress: 0 })
    expect(roomWidth(gym)).toBe(2)
    expect(workerCap(gym)).toBe(2)
    expect(consumption(state).power - initialDraw).toBeCloseTo(0.04)
    expect(state.resources.credits).toBe(1_850)
    expect(buildCost(state, 'strengthRoom')).toBeGreaterThan(150)
    for (const person of state.residents.slice(0, 2))
      act(state, { type: 'assign', residentId: person.id, roomId: gym.id })
    rejectsWithoutChanges(state, { type: 'assign', residentId: state.residents[2].id, roomId: gym.id })
    expect(roomStatus(state, gym)).toBe('训练中')
    for (const type of ['upgrade', 'collect', 'rush'] as const)
      rejectsWithoutChanges(state, { type, roomId: gym.id })
    advance(state, start + 1_000)
    expect(gym).toMatchObject({ progress: 0, heat: 0 })
    buildGym(state, 5)
    buildGym(state, 7)
    const overflow = buildGym(state, 9)
    expect(gym.size).toBe(3)
    expect(workerCap(gym)).toBe(6)
    expect(overflow.size).toBe(1)
    expect(overflow.id).not.toBe(gym.id)
  })

  it('preserves each resident’s progress when a new leftmost room absorbs the staffed room', () => {
    const { state, gym, person } = trainingGame(-6)
    const second = state.residents[1]
    act(state, { type: 'assign', residentId: second.id, roomId: gym.id })
    person.trainingSeconds = 300
    second.trainingSeconds = 17
    const merged = buildGym(state, -8)
    expect(merged.id).not.toBe(gym.id)
    expect(state.rooms.some(room => room.id === gym.id)).toBe(false)
    expect(merged).toMatchObject({ x: -8, size: 2, progress: 0, heat: 0 })
    expect(person).toMatchObject({ roomId: merged.id, trainingSeconds: 300 })
    expect(second).toMatchObject({ roomId: merged.id, trainingSeconds: 17 })
    act(state, { type: 'demolish', roomId: merged.id })
    for (const worker of [person, second])
      expect(worker).toMatchObject({ roomId: null, trainingSeconds: 0 })
  })

  it('clears both partial and unclaimed practice only after a successful change of post', () => {
    const { state, gym, person } = trainingGame()
    const other = buildGym(state, 3, 1)
    const assign = (roomId: string | null) => ({ type: 'assign', residentId: person.id, roomId } as const)
    person.trainingSeconds = 150
    rejectsWithoutChanges(state, assign('missing'))
    act(state, assign(gym.id))
    expect(person.trainingSeconds).toBe(150)
    act(state, assign(other.id))
    expect(person.trainingSeconds).toBe(0)
    person.trainingSeconds = 300
    act(state, assign(null))
    expect(person).toMatchObject({ roomId: null, trainingSeconds: 0, stats: { S: 4 } })
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
  })
})

describe('individual practice, outages, fires and collection', () => {
  it('reports the room summary for an empty, mixed, fully trained, unpowered or burning team', () => {
    const { state, gym, person } = trainingGame()
    const partner = state.residents[1]
    act(state, { type: 'assign', residentId: partner.id, roomId: gym.id })
    person.stats.S = 10
    expect(roomStatus(state, gym)).toBe('训练中')
    state.resources.power = 0
    expect(roomStatus(state, gym)).toBe('停电')
    partner.stats.S = 9
    partner.trainingSeconds = 600
    expect(roomStatus(state, gym)).toBe('待领取')
    state.incidents.push({ type: 'fire', roomId: gym.id, strength: 1, age: 0, spread: false })
    expect(roomStatus(state, gym)).toBe('火灾中')
    advance(state, start + 1_000)
    act(state, { type: 'claimTraining', residentId: partner.id })
    expect(roomStatus(state, gym)).toBe('力量已满')
    for (const worker of [person, partner])
      act(state, { type: 'assign', residentId: worker.id, roomId: null })
    expect(roomStatus(state, gym)).toBe('待分配')
  })

  it('pauses halfway in a blackout and resumes with the original duration while equipped', () => {
    const { state, gym, person } = trainingGame()
    act(state, { type: 'equip', residentId: person.id })
    advance(state, start + 150_000)
    state.resources.power = 0
    expect(isPowered(state, gym)).toBe(false)
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'noPower', elapsedSeconds: 150, requiredSeconds: 300 })
    advance(state, start + 155_000)
    expect(person.trainingSeconds).toBe(150)
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
    state.resources.power = capacity(state).power
    advance(state, start + 156_000)
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'active', elapsedSeconds: 151, requiredSeconds: 300 })
  })

  it('earns a permanent point independently of the other trainee and can equip again after claiming', () => {
    const { state, gym, person } = trainingGame()
    const partner = state.residents[1]
    partner.stats.S = 6
    act(state, { type: 'assign', residentId: partner.id, roomId: gym.id })
    act(state, { type: 'equip', residentId: person.id })
    expect(statBreakdown(state, person.id, 'S')?.effective).toBe(6)
    act(state, { type: 'unequip', residentId: person.id })
    expect(statBreakdown(state, person.id, 'S')?.effective).toBe(4)
    advance(state, start + 300_000, true)
    expect(trainingStatus(state, partner.id)).toEqual({ stat: 'S', status: 'active', elapsedSeconds: 300, requiredSeconds: 420 })
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: partner.id })
    const partnerBefore = structuredClone(partner)
    act(state, { type: 'claimTraining', residentId: person.id })
    expect(statBreakdown(state, person.id, 'S')).toEqual({ base: 5, bonus: 0, effective: 5 })
    act(state, { type: 'equip', residentId: person.id })
    expect(statBreakdown(state, person.id, 'S')).toEqual({ base: 5, bonus: 2, effective: 7 })
    expect(partner).toEqual(partnerBefore)
  })

  it('samples fire before rescue, blocks a completed claim in a fire, then accepts it once without power', () => {
    const { state, gym, person } = trainingGame()
    person.trainingSeconds = 299
    const smallFire = () => state.incidents.push({ type: 'fire', roomId: gym.id, strength: 1, age: 0, spread: false })
    smallFire()
    const hp = person.hp
    expect(trainingStatus(state, person.id)?.status).toBe('fire')
    advance(state, start + 1_000)
    expect(state.incidents).toHaveLength(0)
    expect(person.hp).toBeLessThan(hp)
    expect(person.trainingSeconds).toBe(299)
    advance(state, start + 2_000)
    smallFire()
    state.resources.power = 0
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'fire', elapsedSeconds: 300, requiredSeconds: 300 })
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
    advance(state, start + 3_000)
    expect(trainingStatus(state, person.id)?.status).toBe('ready')
    const xp = person.xp
    const credits = state.resources.credits
    act(state, { type: 'claimTraining', residentId: person.id })
    expect(person).toMatchObject({ trainingSeconds: 0, stats: { S: 5 }, xp })
    expect(state.resources.credits).toBe(credits)
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'noPower', elapsedSeconds: 0, requiredSeconds: 360 })
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
  })

  it('stops at base 10 while the resident remains on duty and prioritizes max and unassigned states', () => {
    const { state, gym, person } = trainingGame()
    person.stats.S = 9
    person.trainingSeconds = 599
    act(state, { type: 'equip', residentId: person.id })
    advance(state, start + 3_000)
    expect(person.trainingSeconds).toBe(600)
    act(state, { type: 'claimTraining', residentId: person.id })
    expect(statBreakdown(state, person.id, 'S')).toEqual({ base: 10, bonus: 2, effective: 12 })
    state.resources.power = 0
    state.incidents.push({ type: 'fire', roomId: gym.id, strength: 1, age: 0, spread: false })
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'max', elapsedSeconds: 0, requiredSeconds: 0 })
    rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
    const hp = person.hp
    advance(state, start + 4_000)
    expect(state.incidents).toHaveLength(0)
    expect(person.hp).toBeLessThan(hp)
    expect(person.roomId).toBe(gym.id)
    state.resources.power = capacity(state).power
    advance(state, start + 10_000)
    expect(person.trainingSeconds).toBe(0)
    act(state, { type: 'assign', residentId: person.id, roomId: null })
    expect(trainingStatus(state, person.id)).toEqual({ stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 })
  })
})

describe('controlled growth settlement', () => {
  it.each(['foreground', 'short background', 'three days offline', 'stalled foreground'] as const)(
    'settles one S4 round, advances the cursor and delivers one reward under %s',
    mode => {
      const { state, person } = trainingGame()
      act(state, { type: 'equip', residentId: person.id })
      state.seed = 1 // No natural incident at the foreground checks through second 300.
      state.resources.power = capacity(state).power
      let end = start + 300_000
      if (mode === 'foreground') {
        for (let second = 1; second <= 300; second++) advance(state, start + second * 1_000)
      } else if (mode === 'short background') {
        for (let second = 100; second <= 300; second += 100) advance(state, start + second * 1_000, true)
      } else {
        end = start + 3 * day
        advance(state, end, mode === 'three days offline')
      }
      expect(state.lastTick).toBe(end)
      expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'ready', elapsedSeconds: 300, requiredSeconds: 300 })
      expect(statBreakdown(state, person.id, 'S')).toEqual({ base: 4, bonus: 2, effective: 6 })
      const before = structuredClone(state)
      for (const repeated of [end, end - day, end + 999]) advance(state, repeated, true)
      expect(state).toEqual(before)
      act(state, { type: 'claimTraining', residentId: person.id })
      expect(person.trainingSeconds).toBe(0)
      expect(state.items.find(item => item.kind === 'workGloves')!.holderId).toBe(person.id)
      expect(statBreakdown(state, person.id, 'S')).toEqual({ base: 5, bonus: 2, effective: 7 })
      rejectsWithoutChanges(state, { type: 'claimTraining', residentId: person.id })
      advance(state, end, true)
      expect(person.trainingSeconds).toBe(0)
    }
  )

  it('samples power after per-second drain and uses the resulting cut for the entire offline tail', () => {
    const { state, person } = trainingGame()
    state.resources.power = reserves(state).power + 10.5 * consumption(state).power
    const bySecond = structuredClone(state)
    for (let second = 1; second <= 180; second++)
      advance(bySecond, start + second * 1_000, true)
    const paused = trainingStatus(bySecond, person.id)
    expect(paused?.status).toBe('noPower')
    expect(paused?.elapsedSeconds).toBe(10)
    advance(state, start + 3 * day, true)
    expect(trainingStatus(state, person.id)).toEqual(paused)
    expect(state.resources).toEqual(bySecond.resources)
    expect(state.lastTick).toBe(start + 3 * day)
  })

  it('credits the offline tail after a first-second fire is extinguished', () => {
    const { state, gym, person } = trainingGame()
    state.incidents.push({ type: 'fire', roomId: gym.id, strength: 1, age: 0, spread: false })
    advance(state, start + 200_000, true)
    expect(trainingStatus(state, person.id)).toEqual({ stat: 'S', status: 'active', elapsedSeconds: 199, requiredSeconds: 300 })
  })
})

import { describe, expect, it } from 'vitest'
import { roomHazard } from '../src/systems/room-hazard'
import { ROOM_TYPES, RULES } from '../src/config/balance'
import type { Action, Kind, Room, State } from '../src/core/types'
import {
  advance,
  buildCost,
  canBuild,
  capacity,
  createGame,
  isConnected,
  isPowered,
  maxHP,
  output,
  perform,
  populationCap,
  recruitWait,
  roomSeconds,
  rushRisk,
  staff,
} from '../src/systems/game'

const initial = () => createGame(1_700_000_000_000)
const ofKind = (s: State, kind: Kind) => s.rooms.find((r) => r.kind === kind)!
function act(s: State, action: Action) {
  const result = perform(s, action)
  expect(result.ok, result.message).toBe(true)
  return result
}
function build(s: State, kind: Kind, x: number, y: number) {
  const result = act(s, { type: 'build', kind, x, y })
  return s.rooms.find((r) => r.id === result.roomId)!
}
function seconds(s: State, n: number, offline = false) {
  advance(s, s.lastTick + 1000 * n, offline)
}
function funded() {
  const s = initial()
  s.resources.credits = 90_000
  return s
}

// LCG preimages of 0 and 2^32-1, giving deterministic successes/failures without mocks.
const nextZero = 634785765
const nextOne = 653637408

describe('rooms and circulation', () => {
  it('starts connected, housed and with a manually claimable first batch', () => {
    const s = initial()
    expect(isConnected(s.rooms)).toBe(true)
    expect(populationCap(s)).toBeGreaterThan(s.residents.length)
    expect(s.rooms.filter((r) => r.progress === 1)).toHaveLength(1)
    expect(new Set(s.residents.map((p) => p.id)).size).toEqual(s.residents.length)
  })

  it('automatically merges up to three units, conserves work and transfers workers', () => {
    const s = funded()
    const first = ofKind(s, 'power')
    const initialPay = output(first)
    const people = staff(s, first)
    const before = buildCost(s, 'power')
    const joined = build(s, 'power', -6, 0)
    expect(joined.size).toBe(2)
    expect(joined.progress * output(joined)).toBeCloseTo(initialPay)
    expect(staff(s, joined)).toEqual(people)
    expect(buildCost(s, 'power')).toBeGreaterThan(before)
    expect(build(s, 'power', -8, 0).size).toBe(3)
    expect(build(s, 'power', -10, 0).size).toBe(1)
  })

  it('merges on level matching and rejects overlap, disconnected or out-of-bounds excavation without charging', () => {
    const s = funded()
    const first = ofKind(s, 'water')
    act(s, { type: 'upgrade', roomId: first.id })
    const next = build(s, 'water', 3, 1)
    expect(next.size).toBe(1)
    act(s, { type: 'upgrade', roomId: next.id })
    expect(first.size).toBe(2)
    const saved = structuredClone(s)
    for (const [x, y] of [
      [1, 1],
      [1, 2],
      [-25, 0],
      [1, 0.1],
      [NaN, 1],
      [0, 12],
    ]) {
      expect(perform(s, { type: 'build', kind: 'diner', x, y }).ok).toBe(false)
    }
    expect(s).toEqual(saved)
  })

  it('extends floors by paired lifts and prevents disconnecting demolition', () => {
    const s = funded()
    const shaft = build(s, 'lift', 0, 2)
    const kitchen = build(s, 'diner', 1, 2)
    expect(perform(s, { type: 'demolish', roomId: shaft.id }).ok).toBe(false)
    expect(perform(s, { type: 'demolish', roomId: ofKind(s, 'power').id }).ok).toBe(false)
    expect(perform(s, { type: 'demolish', roomId: ofKind(s, 'quarters').id }).ok).toBe(false)
    const worker = s.residents[0]
    act(s, { type: 'assign', residentId: worker.id, roomId: kitchen.id })
    act(s, { type: 'demolish', roomId: kitchen.id })
    expect(worker.roomId).toBeNull()
    act(s, { type: 'demolish', roomId: shaft.id })
    expect(canBuild(s, 'lift', 0, 2)).toBe(true)
  })
})

describe('staffing, consumption and batch production', () => {
  it('separates real-time accumulation from rendering frequency', () => {
    const s = initial(),
      other = structuredClone(s)
    const start = s.lastTick
    seconds(s, 116)
    for (let ms = 17; ms < 116_000; ms += 17) advance(other, start + ms)
    advance(other, start + 116_000)
    expect(other).toEqual(s)
  })

  it('keeps a single completed batch until collected and pays XP and currency', () => {
    const s = initial(),
      room = ofKind(s, 'power'),
      worker = staff(s, room)[0]
    const creditsBefore = s.resources.credits
    const stockBefore = s.resources.power
    seconds(s, 90)
    expect(room.progress).toBe(1)
    expect(s.resources.power).toBeLessThan(stockBefore)
    const before = s.resources.power
    act(s, { type: 'collect', roomId: room.id })
    expect(s.resources.power - before).toBeCloseTo(output(room))
    expect(room.progress).toBe(0)
    expect(worker.xp).toBeGreaterThan(0)
    expect(s.resources.credits).toBeGreaterThan(creditsBefore)
    expect(perform(s, { type: 'collect', roomId: room.id }).ok).toBe(false)
    for (let i = 0; i < 2; i++) {
      seconds(s, 60)
      act(s, { type: 'collect', roomId: room.id })
    }
    expect(worker.level).toBe(2)
    expect(worker.hp).toBeLessThanOrEqual(maxHP(worker))
  })

  it('matches job skill, room level, size and staffing to throughput and enforces work slots', () => {
    const s = funded(),
      kitchen = ofKind(s, 'diner'),
      cook = staff(s, kitchen)[0]
    const efficiency = (room: Room) => output(room) / roomSeconds(s, room)
    cook.stats.A = 1
    const slow = efficiency(kitchen)
    cook.stats.A = 10
    expect(efficiency(kitchen)).toBeGreaterThan(slow)
    const experienced = efficiency(kitchen)
    act(s, { type: 'assign', residentId: s.residents[0].id, roomId: kitchen.id })
    expect(efficiency(kitchen)).toBeGreaterThan(experienced)
    expect(perform(s, { type: 'assign', residentId: s.residents[1].id, roomId: kitchen.id }).ok).toBe(false)
    const staffed = efficiency(kitchen)
    const merged = build(s, 'diner', 3, 0)
    expect(efficiency(merged)).toBeGreaterThan(staffed)
    const sizeBonus = efficiency(merged)
    act(s, { type: 'upgrade', roomId: merged.id })
    expect(efficiency(merged)).toBeGreaterThan(sizeBonus)
    for (const worker of staff(s, merged)) act(s, { type: 'assign', residentId: worker.id, roomId: null })
    expect(roomSeconds(s, merged)).toBe(Infinity)
  })

  it('starts shedding distant loads and applying shortages before inventory reaches zero', () => {
    const s = initial()
    s.resources.power = 18
    s.resources.food = 3
    s.resources.water = 4
    const resident = s.residents[0]
    const health = resident.hp
    const happiness = resident.happiness
    seconds(s, 1)
    expect(isPowered(s, ofKind(s, 'diner'))).toBe(true)
    expect(isPowered(s, ofKind(s, 'water'))).toBe(false)
    expect(resident.hp).toBeLessThan(health)
    expect(resident.happiness).toBeLessThan(happiness)
    act(s, { type: 'collect', roomId: ofKind(s, 'power').id })
    expect(isPowered(s, ofKind(s, 'water'))).toBe(true)
  })

  it('sheds remote loads and keeps a recovery path even at zero food, water and power', () => {
    const s = initial(),
      kitchen = ofKind(s, 'diner'),
      generator = ofKind(s, 'power')
    s.resources.food = s.resources.water = s.resources.power = 0
    const p = s.residents[0]
    const old = [kitchen.progress, p.happiness, p.hp]
    seconds(s, 60)
    expect(isPowered(s, kitchen)).toBe(false)
    expect(isPowered(s, generator)).toBe(true)
    expect(kitchen.progress).toBe(old[0])
    expect(p.happiness).toBeLessThan(old[1])
    expect(p.hp).toBeLessThan(old[2])
    act(s, { type: 'collect', roomId: generator.id })
    expect(isPowered(s, kitchen)).toBe(true)
    seconds(s, 1)
    expect(kitchen.progress).toBeGreaterThan(old[0])
  })

  it('limits recruits by population and arrival time while keeping identities independent', () => {
    const s = initial()
    act(s, { type: 'recruit' })
    expect(recruitWait(s)).toBeGreaterThan(0)
    expect(perform(s, { type: 'recruit' }).ok).toBe(false)
    seconds(s, RULES.people.recruitInterval)
    act(s, { type: 'recruit' })
    expect(s.residents.length).toBe(populationCap(s))
    seconds(s, RULES.people.recruitInterval)
    expect(perform(s, { type: 'recruit' }).ok).toBe(false)
    expect(new Set(s.residents.map((p) => p.id)).size).toBe(s.residents.length)
  })

  it('keeps a paid rush atomic and raises subsequent risk, with cooling over time', () => {
    const s = initial(),
      room = ofKind(s, 'diner')
    const initialRisk = rushRisk(s, room)
    s.seed = nextOne
    const before = s.resources.food
    act(s, { type: 'rush', roomId: room.id })
    expect(s.resources.food).toEqual(before + output(room))
    expect(room.progress).toBe(0)
    expect(rushRisk(s, room)).toBeGreaterThan(initialRisk)
    seconds(s, 150)
    expect(rushRisk(s, room)).toBeCloseTo(initialRisk)
  })
})

describe('incidents', () => {
  it('interrupts production after a failed rush, injures crew, then extinguishes and resumes', () => {
    const s = initial(),
      kitchen = ofKind(s, 'diner'),
      cook = staff(s, kitchen)[0]
    s.seed = nextZero
    const hp = cook.hp
    act(s, { type: 'rush', roomId: kitchen.id })
    expect(s.incidents[0].roomId).toBe(kitchen.id)
    seconds(s, 2)
    expect(kitchen.progress).toBe(0)
    expect(cook.hp).toBeLessThan(hp)
    expect(perform(s, { type: 'upgrade', roomId: kitchen.id }).ok).toBe(false)
    seconds(s, 50)
    expect(s.incidents).toHaveLength(0)
    expect(kitchen.progress).toBeGreaterThan(0)
    expect(cook.xp).toBeGreaterThan(0)
  })

  it('spreads an unstaffed fire to a touching room, and staff can be reassigned to fight it', () => {
    const s = initial(),
      kitchen = ofKind(s, 'diner'),
      water = ofKind(s, 'water')
    s.seed = nextZero
    act(s, { type: 'rush', roomId: kitchen.id })
    const cook = staff(s, kitchen)[0]
    act(s, { type: 'assign', residentId: cook.id, roomId: null })
    s.seed = nextZero
    seconds(s, RULES.fire.spreadAge)
    expect(s.incidents.map((i) => i.roomId)).toContain(water.id)
    act(s, { type: 'assign', residentId: cook.id, roomId: kitchen.id })
    seconds(s, 80)
    expect(s.incidents).toHaveLength(0)
  })

  it('can ignite a natural fire after the starter grace period', () => {
    const s = initial()
    seconds(s, RULES.fire.grace - 1)
    expect(s.incidents).toHaveLength(0)
    s.seed = nextZero
    seconds(s, 1)
    expect(s.incidents.map((i) => i.type)).toEqual(['fire'])
  })
})

describe('time settlement and sustained play', () => {
  it('settles long absences once, caps resource drain and prevents time rollback rewards', () => {
    const s = initial(),
      limited = structuredClone(s)
    seconds(limited, RULES.clock.offlineDrainSeconds, true)
    seconds(s, 3600 * 24 * 30, true)
    expect(s.resources).toEqual(limited.resources)
    expect(s.incidents).toHaveLength(0)
    expect(ofKind(s, 'diner').progress).toBe(1)
    expect(s.residents.every((p) => p.hp > 0)).toBe(true)
    const settled = structuredClone(s)
    advance(s, s.lastTick, true)
    advance(s, s.started, true)
    expect(s).toEqual(settled)
    seconds(s, 0.5)
    expect(s).toEqual(settled)
  })

  it('supports an inhabited six-floor shelter through eight hours of repeated shifts and manual harvests', () => {
    const s = funded()
    for (let y = 2; y <= 5; y++) {
      build(s, 'lift', 0, y)
      build(s, 'quarters', -2, y)
      const kind: Kind = y % 3 === 0 ? 'power' : y % 3 === 1 ? 'diner' : 'water'
      build(s, kind, 1, y)
      build(s, kind, 3, y)
    }
    while (s.residents.length < 30) {
      seconds(s, 90, true)
      act(s, { type: 'recruit' })
    }
    const roster = s.residents.slice()
    for (const r of s.rooms.filter((room) => ROOM_TYPES[room.kind].resource)) {
      for (let i = staff(s, r).length; i < 2 * r.size && roster.length; i++) {
        act(s, { type: 'assign', residentId: roster.shift()!.id, roomId: r.id })
      }
    }
    const before = s.resources.credits
    for (let shift = 0; shift < 480; shift++) {
      seconds(s, 60)
      for (const r of s.rooms.filter(
        (room) => room.progress >= 1 && !roomHazard(s, room.id)
      )) {
        act(s, { type: 'collect', roomId: r.id })
      }
    }
    const caps = capacity(s)
    for (const [resource, amount] of Object.entries(s.resources)) {
      expect(amount).toBeGreaterThanOrEqual(0)
      expect(amount).toBeLessThanOrEqual(caps[resource as keyof typeof caps])
    }
    expect(s.residents.every((p) => p.hp >= 0 && p.hp <= maxHP(p))).toBe(true)
    expect(s.residents.some((p) => p.hp > 0)).toBe(true)
    expect(s.residents.filter((p) => p.hp === 0).every((p) => p.roomId === null)).toBe(true)
    expect(s.residents.some((p) => p.level > 1)).toBe(true)
    expect(isConnected(s.rooms)).toBe(true)
    expect(s.resources.credits).toBeGreaterThan(before)
  })
})

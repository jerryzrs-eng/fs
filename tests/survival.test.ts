import { describe, expect, it } from 'vitest'
import { ENEMY_TYPES, RULES } from '../src/config/balance'
import type { Action, Kind, State } from '../src/core/types'
import { defeatResident, startInfestation } from '../src/systems/combat'
import { advance, careStatus, consumption, createGame, equipmentOf, incidentStatus, isPowered, lifeStatus,
  maxHP, medicalStorage, output, pairReason, perform, populationCap, roomSeconds, roomStatus, staff,
  trainingStatus } from '../src/systems/game'
import { ignite } from '../src/systems/incidents'

function fresh() {
  const state = createGame(100_000)
  state.resources.credits = 20_000
  return state
}
function act(s: State, a: Action) {
  const result = perform(s, a)
  expect(result.ok, result.message).toBe(true)
  return result
}
function reject(s: State, a: Action) {
  const before = structuredClone(s)
  expect(perform(s, a).ok).toBe(false)
  expect(s).toEqual(before)
}
function add(s: State, kind: Kind, x: number, y: number) {
  const result = act(s, { type: 'build', kind, x, y })
  return s.rooms.find(r => r.id === result.roomId)!
}
function tick(s: State, seconds: number, offline = false) {
  advance(s, s.lastTick + seconds * 1000, offline)
}

describe('医疗工作与生存', () => {
  it('医疗室人口门槛、I 工位、停电、合并升级与独立库容', () => {
    const s = fresh()
    reject(s, { type: 'build', kind: 'medbay', x: 3, y: 0 })
    s.peakPopulation = 10
    const bay = add(s, 'medbay', 3, 0)
    const medic = s.residents[0]
    act(s, { type: 'assign', residentId: medic.id, roomId: bay.id })
    medic.stats.I = 1
    const slow = roomSeconds(s, bay)
    medic.stats.I = 8
    expect(roomSeconds(s, bay)).toBeLessThan(slow)
    s.resources.power = 0
    tick(s, 5)
    expect(isPowered(s, bay)).toBe(false)
    expect(bay.progress).toBe(0)
    s.resources.power = 100
    tick(s, 160)
    expect(roomStatus(s, bay)).toBe('待收取')
    act(s, { type: 'collect', roomId: bay.id })
    expect(medicalStorage(s)).toEqual({ kits: output(bay), capacity: RULES.medical.kitsPerLevel })
    const merged = add(s, 'medbay', 5, 0)
    expect(merged.id).toBe(bay.id)
    act(s, { type: 'upgrade', roomId: bay.id })
    expect(medicalStorage(s).capacity).toBe(4 * RULES.medical.kitsPerLevel)
    s.medical.kits = medicalStorage(s).capacity - 1
    bay.progress = 1
    act(s, { type: 'collect', roomId: bay.id })
    expect(s.medical.kits).toBe(medicalStorage(s).capacity)
    bay.progress = 1
    reject(s, { type: 'collect', roomId: bay.id })
    reject(s, { type: 'rush', roomId: bay.id })
    reject(s, { type: 'demolish', roomId: bay.id })
    s.medical.kits = 0
    act(s, { type: 'demolish', roomId: bay.id })
    expect(medicalStorage(s).capacity).toBe(0)
  })

  it('单包治疗与复活报价、费用、旧报价连点、死亡的岗位、床位、亲属和装备', () => {
    const s = fresh(), [p, relative] = s.residents
    s.peakPopulation = 10
    add(s, 'medbay', 3, 0)
    s.medical.kits = 3
    relative.parents = [p.id, s.residents[2].id]
    act(s, { type: 'equip', residentId: p.id })
    p.hp = 1
    act(s, { type: 'heal', residentId: p.id, expectedHp: 1 })
    expect(p.hp).toBe(1 + RULES.medical.healHP)
    reject(s, { type: 'heal', residentId: p.id, expectedHp: 1 })
    p.hp = maxHP(p) - 1
    act(s, { type: 'heal', residentId: p.id })
    expect(p.hp).toBe(maxHP(p))
    reject(s, { type: 'heal', residentId: p.id })
    const food = consumption(s).food, water = consumption(s).water, beds = populationCap(s)
    defeatResident(s, p)
    expect(consumption(s).food).toBeCloseTo(food - RULES.economy.foodPerPerson)
    expect(consumption(s).water).toBeCloseTo(water - RULES.economy.waterPerPerson)
    expect(populationCap(s)).toBe(beds)
    expect(lifeStatus(s, p.id)).toMatchObject({ phase: 'dead', canAssign: false, canRescue: false })
    expect(pairReason(s, p.id, relative.id)).toBe('dead')
    reject(s, { type: 'assign', residentId: p.id, roomId: s.rooms[0].id })
    reject(s, { type: 'heal', residentId: p.id })
    reject(s, { type: 'unequip', residentId: p.id })
    tick(s, 5)
    expect(p.hp).toBe(0)
    expect(relative.parents?.[0]).toBe(p.id)
    expect(equipmentOf(s, p.id)?.outfit?.holderId).toBe(p.id)
    s.resources.credits = RULES.medical.reviveCost - 1
    reject(s, { type: 'revive', residentId: p.id })
    s.resources.credits = RULES.medical.reviveCost
    const quote = careStatus(s, p.id)!
    act(s, { type: 'revive', residentId: p.id })
    expect(p.hp).toBe(quote.reviveHP)
    expect(p.roomId).toBeNull()
    expect(s.resources.credits).toBe(0)
    reject(s, { type: 'revive', residentId: p.id })
  })

  it('向下取整的自然恢复门槛、居住区加速、战斗重伤不被缺水和火伤抬高', () => {
    const s = fresh(), p = s.residents[0]
    p.level = 2
    p.stats.E = 5
    const threshold = Math.floor(maxHP(p) * RULES.medical.recoveryThreshold)
    p.hp = threshold - 0.1
    p.roomId = null
    tick(s, 1)
    expect(p.hp).toBe(threshold - 0.1)
    p.hp = threshold
    tick(s, 1)
    const delta = p.hp - threshold
    expect(delta).toBeGreaterThan(0)
    p.hp = threshold
    const quarters = s.rooms.find(r => r.kind === 'quarters')!
    p.roomId = quarters.id
    tick(s, 1)
    expect(p.hp - threshold).toBeCloseTo(delta * RULES.medical.quartersRecoveryMultiplier)
    p.hp = maxHP(p) - 0.001
    tick(s, 1)
    expect(p.hp).toBe(maxHP(p))
    p.hp = 1
    s.resources.water = 0
    ignite(s, quarters)
    tick(s, 2)
    expect(p.hp).toBe(1)
  })

  it('火情和入侵并存，训练与生产暂停，手动撤离避险与增援消灭末敌后恢复', () => {
    const s = fresh(), room = add(s, 'strengthRoom', 3, 0)
    const [guard, spare, child, mother] = s.residents
    act(s, { type: 'assign', residentId: guard.id, roomId: room.id })
    guard.stats.S = 1
    guard.trainingSeconds = 10
    mother.pregnancy = { fatherId: spare.id, dueAt: s.lastTick + 60_000 }
    child.adultAt = s.lastTick + 100_000
    child.roomId = null
    ignite(s, s.rooms.find(r => r.kind === 'water')!)
    expect(startInfestation(s, room, 'shaleMite', 1).ok).toBe(true)
    reject(s, { type: 'assign', residentId: mother.id, roomId: room.id })
    reject(s, { type: 'assign', residentId: child.id, roomId: room.id })
    expect(trainingStatus(s, guard.id)?.status).toBe('infestation')
    expect(incidentStatus(s, room.id)?.defenderIds).toEqual([guard.id])
    tick(s, 2)
    expect(guard.trainingSeconds).toBe(10)
    act(s, { type: 'assign', residentId: guard.id, roomId: null })
    const hp = guard.hp
    tick(s, 4)
    expect(guard.hp).toBeGreaterThanOrEqual(hp)
    expect(incidentStatus(s, room.id)?.defenderIds).toEqual([])
    s.items.push({ id: 'support', kind: 'beaconCaster', holderId: spare.id })
    act(s, { type: 'assign', residentId: spare.id, roomId: room.id })
    spare.stats.S = 1
    tick(s, 10)
    expect(incidentStatus(s, room.id)).toBeNull()
    expect(spare.trainingSeconds).toBeGreaterThan(0)
    expect(staff(s, room)).toContain(spare)
  })

  it('前台自然发生单房低级入侵，离线绝不生成；超过 180 秒保持同一敌群和回合游标', () => {
    const s = fresh()
    s.lastTick += (RULES.combat.grace - 1) * 1000
    // This seed makes the next LCG draw zero. The check doesn't coincide with a fire roll.
    s.seed = 634785765
    const offline = structuredClone(s)
    tick(offline, 1, true)
    expect(offline.incidents).toEqual([])
    tick(s, 1)
    const event = s.incidents.find(i => i.type === 'infestation')!
    expect(event.enemies.map(e => e.kind)).toEqual(['shaleMite'])
    for (const p of s.residents) p.roomId = null
    const exact = structuredClone(s)
    tick(exact, 180, true)
    tick(s, 86400, true)
    expect(s.incidents).toEqual(exact.incidents)
    expect(event.elapsedSeconds).toBe(180)
    expect(event.enemies[0].hp).toBe(ENEMY_TYPES.shaleMite.maxHP)
    expect(s.seed).toBe(exact.seed)
  })
})

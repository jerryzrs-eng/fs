import { describe, expect, it } from 'vitest'
import { ENEMY_TYPES, ITEM_TYPES, RULES } from '../src/config/balance'
import type { DamageRange, Enemy, InfestationIncident, ItemKind, State } from '../src/core/types'
import { defeatResident, incidentStatus, resolveCombatRound, startInfestation, stepCombat } from '../src/systems/combat'
import { createGame, perform } from '../src/systems/game'

function setup(count = 1) {
  const state = createGame(1_800_000_000_000)
  const room = state.rooms.find(r => r.kind === 'power')!
  const result = startInfestation(state, room, 'shaleMite', count)
  if (!result.ok) throw Error(result.message)
  const incident = state.incidents.find((i): i is InfestationIncident => i.type === 'infestation')!
  const guards = state.residents.filter(p => p.roomId === room.id)
  return { state, room, incident, guards }
}

function rounds(state: State, event: InfestationIncident, n: number) {
  for (let i = 0; i < n * RULES.combat.roundSeconds && state.incidents.includes(event); i++)
    stepCombat(state, event)
}

describe('生物入侵与独立战斗回合', () => {
  it.each<[ItemKind | null, DamageRange]>([
    [null, RULES.equipment.unarmedDamage],
    ['signalPistol', ITEM_TYPES.signalPistol.damage!],
    ['arcCarbine', ITEM_TYPES.arcCarbine.damage!],
    ['beaconCaster', ITEM_TYPES.beaconCaster.damage!],
  ])('%s 逐回合伤害覆盖所配置的整数区间，包括两端', (kind, range) => {
    const { state, guards } = setup()
    const guard = guards[0]
    if (kind) state.items.push({ id: 'test-weapon', kind, holderId: guard.id })
    const observed = new Set<number>()
    for (let i = 0; i < 100; i++) {
      guard.hp = 100
      const enemy: Enemy = { id: 'target', kind: 'glowMoth', hp: ENEMY_TYPES.glowMoth.maxHP }
      resolveCombatRound(state, [guard], [enemy])
      observed.add(ENEMY_TYPES.glowMoth.maxHP - enemy.hp)
    }
    expect([...observed].sort((a, b) => a-b)).toEqual(Array.from({length: range.max-range.min+1}, (_,i) => range.min+i))
  })

  it('同种子和相同调配命令可从回合间隙重演；被击败敌人不能反击', () => {
    const { state, room, incident, guards } = setup(3)
    state.items.push({id: 'sidearm', kind: 'signalPistol', holderId: guards[0].id})
    stepCombat(state, incident)
    expect(incident.elapsedSeconds).toBe(1)
    expect(incident.enemies.every(e => e.hp === ENEMY_TYPES.shaleMite.maxHP)).toBe(true)
    const saved = structuredClone(state)
    const replay = (s: State) => {
      const e = s.incidents[0] as InfestationIncident
      const transfer = perform(s, { type: 'transferItem', itemId: 'sidearm', fromId: guards[0].id, toId: guards[1].id })
      expect(transfer.ok).toBe(true)
      rounds(s, e, 100)
      expect(incidentStatus(s, room.id)).toBeNull()
      expect(s.log[0].text).toContain('入侵已解除')
    }
    replay(state)
    replay(saved)
    expect(state).toEqual(saved)

    startInfestation(state, room, 'glowMoth', 1)
    const last = state.incidents[0] as InfestationIncident
    last.enemies[0].hp = 1
    const before = guards.map(p => p.hp)
    rounds(state, last, 1)
    expect(state.incidents).toHaveLength(0)
    expect(guards.map(p => p.hp)).toEqual(before)
  })

  it('撤出后没有攻击目标；儿童、孕妇及阵亡者避战，新调入的居民可以接战', () => {
    const { state, room, incident, guards } = setup(2)
    guards[0].pregnancy = { fatherId: state.residents[2].id, dueAt: state.lastTick + 1000 }
    guards[1].adultAt = state.lastTick + 1000
    const incoming = state.residents.find(p => p.roomId !== room.id)!
    const snapshots = structuredClone([state.residents, incident.enemies, state.seed])
    rounds(state, incident, 3)
    expect([state.residents, incident.enemies, state.seed]).toEqual(snapshots)
    guards[1].roomId = null
    expect(incidentStatus(state, room.id)?.supportIds).toContain(incoming.id)
    incoming.roomId = room.id
    expect(incidentStatus(state, room.id)?.defenderIds).toEqual([incoming.id])
    rounds(state, incident, 1)
    expect(incoming.hp).toBeLessThan(100)
    const after = incoming.hp
    incoming.roomId = null
    rounds(state, incident, 1)
    expect(incoming.hp).toBe(after)
    incoming.hp = 0
    expect(incidentStatus(state, room.id)?.supportIds).not.toContain(incoming.id)
  })

  it('致死伤害清岗位、训练和未完成配对，后续敌人重选存活目标；物品和家属保留', () => {
    const { state, room, incident, guards } = setup(3)
    const [victim, partner] = guards
    victim.hp = 0.5
    partner.hp = 0.5
    victim.trainingSeconds = 15
    state.pairs.push({motherId: victim.id, fatherId: partner.id, elapsedSeconds: 3})
    state.items[0].holderId = victim.id
    const relative = state.residents[2]
    relative.parents = [victim.id, partner.id]
    rounds(state, incident, 1)
    expect(guards.map(p => p.hp)).toEqual([0, 0])
    expect(guards.every(p => p.roomId === null && p.trainingSeconds === 0)).toBe(true)
    expect(state.pairs).toHaveLength(0)
    expect(relative.parents).toEqual([victim.id, partner.id])
    expect(state.items[0].holderId).toBe(victim.id)
    expect(incidentStatus(state, room.id)?.defenderIds).toEqual([])
    const log = [...state.log]
    defeatResident(state, victim)
    expect(state.log).toEqual(log)
  })

  it('失败生成保持状态；房间只容纳一种事故，跨房间及极限游标仍分配唯一 ID', () => {
    const { state, room } = setup()
    const other = state.rooms.find(r => r.kind === 'diner')!
    const before = structuredClone(state)
    const lift = state.rooms.find(r => r.kind === 'lift')!
    for (const [r, n] of [[room, 1], [lift, 1], [other, 0], [other, 1.2], [other, RULES.combat.maxEnemies+1]] as const)
      expect(startInfestation(state, r, 'shaleMite', n).ok).toBe(false)
    expect(state).toEqual(before)
    state.nextId = Number.MAX_SAFE_INTEGER
    state.items[0].id = 'e1'
    expect(startInfestation(state, other, 'glowMoth', RULES.combat.maxEnemies).ok).toBe(true)
    const ids = state.incidents.flatMap(i => i.type === 'infestation' ? i.enemies.map(e => e.id) : [])
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).not.toContain('e1')
  })
})

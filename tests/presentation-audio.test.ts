import { expect, it } from 'vitest'
import { RAID, RULES } from '../src/config/balance'
import { advance, createGame, perform } from '../src/systems/game'
import { startInfestation, type CombatHit } from '../src/systems/combat'
import { startRaid } from '../src/systems/raids'
import { committedSounds } from '../src/presentation/audio/events'

it('实际命中旁路记录保留所有经营字段及随机种子，离线回合不生成反馈', () => {
  const initial = createGame(1_800_000_000_000)
  const room = initial.rooms.find(r => r.kind === 'power')!
  startInfestation(initial, room, 'glowMoth', 2)
  const classic = structuredClone(initial), v2 = structuredClone(initial)
  const hits: CombatHit[] = []
  const at = initial.lastTick + 1000 * RULES.combat.roundSeconds
  advance(classic, at)
  advance(v2, at, false, hits)
  expect(v2).toEqual(classic)
  expect(hits.some(e => e.attacker === 'resident')).toBe(true)
  expect(hits.some(e => e.attacker === 'enemy')).toBe(true)
  expect(committedSounds(initial, v2, hits).filter(e => e.sound.endsWith('.hit'))).toHaveLength(hits.length)
  hits.length = 0
  advance(v2, at + 86_400_000, true, hits)
  expect(hits).toEqual([])
})

it('外袭真实门体、首尾回合与恢复每次提交一次，共用武器命中不改 RNG', () => {
  const initial = createGame(1_800_000_000_000)
  const gate = initial.rooms.find(r => r.kind === 'entrance')!
  const guard = initial.residents.find(p => p.roomId === gate.id)!
  const sounds: string[] = []
  expect(perform(initial, {type:'equipItem', residentId:guard.id, itemId:initial.items[0].id}).ok).toBe(true)
  const previous = structuredClone(initial)
  expect(startRaid(initial, 1).ok).toBe(true)
  expect(committedSounds(previous,initial,[]).map(f => f.sound)).toEqual(['alarm.raid'])
  const classic = structuredClone(initial), observed = structuredClone(initial)
  const id = observed.raid!.id
  for (let second = 1; second <= 120 && observed.raid; second++) {
    const before = structuredClone(observed)
    const hits: CombatHit[] = []
    const at = initial.lastTick + second * 1000
    advance(observed,at,false,hits)
    advance(classic,at)
    expect(observed).toEqual(classic)
    sounds.push(...committedSounds(before,observed,hits).map(f => f.sound))
  }
  for (const k of ['raid.approach','gate.breach','combat.win','gate.repair'])
    expect(sounds.filter(c => c === k), k).toHaveLength(1)
  expect(sounds.filter(c => c === 'gate.impact')).toHaveLength(initial.raid!.gateMaxHp / RAID.gateDamage - 1)
  expect(sounds).toContain('resident.attack')
  expect(sounds).toContain('resident.hit')
  expect(sounds).toContain('enemy.attack')
  const before = structuredClone(observed)
  const claim = {type:'claimRaidReward', raidId:id} as const
  expect(perform(observed,claim).ok).toBe(true)
  expect(committedSounds(before,observed,[],claim).map(f => f.sound)).toEqual(['voucher.gain'])
  expect(committedSounds(observed,structuredClone(observed),[])).toEqual([])
})

it('跨过外袭清理秒仍报告单次结局和修复，战后刷新无新结局', () => {
  const start = createGame(1_800_000_000_000)
  expect(startRaid(start, 1).ok).toBe(true)
  const after = structuredClone(start)
  advance(after,start.lastTick + 160_000)
  expect(after.raid).toBeNull()
  expect(committedSounds(start,after,[]).filter(f =>
    f.sound === 'gate.repair' || f.sound === 'combat.win' || f.sound === 'combat.lose'
  ).map(f => f.sound)).toEqual([after.raidRewards.length ? 'combat.win':'combat.lose','gate.repair'])
  expect(committedSounds(after,structuredClone(after),[])).toEqual([])
})

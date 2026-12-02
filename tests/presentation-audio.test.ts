import { expect, it } from 'vitest'
import { RULES } from '../src/config/balance'
import { advance, createGame } from '../src/systems/game'
import { startInfestation, type CombatHit } from '../src/systems/combat'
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

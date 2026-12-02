import { FAMILY_NAMES, GIVEN_NAMES, RULES, STAT_NAMES } from '../config/balance'
import type { Resident, Sex, Stat, State } from '../core/types'
import { maxHP, xpNeeded } from './metrics'
import { allocateId, note, random } from './shared'

function pick<T>(state: State, items: T[]) {
  return items[Math.floor(random(state) * items.length)]!
}

export function makeResident(state: State, sex?: Sex): Resident {
  const attributes = {} as Record<Stat, number>
  const { baseStatMin, baseStatMax, talentMin, talentMax } = RULES.people
  for (const key of Object.keys(STAT_NAMES) as Stat[]) {
    attributes[key] = baseStatMin + Math.floor(random(state) * (baseStatMax - baseStatMin + 1))
  }
  const talent = pick(state, Object.keys(STAT_NAMES) as Stat[])
  attributes[talent] = talentMin + Math.floor(random(state) * (talentMax - talentMin + 1))
  return {
    id: allocateId(state, 'p'),
    name: pick(state, FAMILY_NAMES) + pick(state, GIVEN_NAMES),
    stats: attributes,
    trainingSeconds: 0,
    look: Math.floor(random(state) * RULES.people.appearanceCount),
    level: 1,
    xp: 0,
    hp: RULES.people.baseHP,
    happiness: RULES.people.initialHappiness,
    awaitingAssignment: false,
    roomId: null,
    sex: sex ?? (random(state) < 0.5 ? 'female' : 'male'),
    pregnancy: null,
    adultAt: null,
    parents: null,
  }
}

export function earnXP(state: State, p: Resident, amount: number) {
  if (p.hp <= 0 || p.level >= RULES.work.maxLevel) return
  p.xp += amount
  while (p.xp >= xpNeeded(p) && p.level < RULES.work.maxLevel) {
    const oldMax = maxHP(p)
    p.xp -= xpNeeded(p)
    p.level++
    p.hp += maxHP(p) - oldMax
    note(state, p.name + ' 升到了 ' + p.level + ' 级')
  }
  if (p.level >= RULES.work.maxLevel) p.xp = 0
}

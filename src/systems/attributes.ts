import { GEAR_TYPES, RULES } from '../config/balance'
import type { Resident, Stat, StatBreakdown, State } from '../core/types'

function gearBonus(state: State, person: Resident, stat: Stat) {
  const item = GEAR_TYPES[state.gear.kind]
  return state.gear.holderId === person.id && item.stat === stat ? item.bonus : 0
}

export function effectiveStat(state: State, person: Resident, stat: Stat) {
  return Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat))
}

export function statBreakdown(state: State, residentId: string, stat: Stat): StatBreakdown | null {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return null
  return { base: person.stats[stat], bonus: gearBonus(state, person, stat), effective: effectiveStat(state, person, stat) }
}

export function trainingDuration(person: Resident) {
  return RULES.growth.secondsPerRank * (person.stats[RULES.growth.trainingStat] + 1)
}

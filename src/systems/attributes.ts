import { GEAR_TYPES, RULES, STAT_NAMES } from '../config/balance'
import type { Resident, Stat, StatBreakdown, State } from '../core/types'

function gearBonus(state: State, person: Resident, stat: Stat) {
  const item = GEAR_TYPES[state.gear.kind]
  return state.gear.holderId === person.id && item.stat === stat ? item.bonus : 0
}

export function effectiveStat(state: State, person: Resident, stat: Stat) {
  return Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat))
}

function breakdown(state: State, person: Resident, stat: Stat): StatBreakdown {
  return { base: person.stats[stat], bonus: gearBonus(state, person, stat), effective: effectiveStat(state, person, stat) }
}

export function statBreakdown(state: State, residentId: string, stat: Stat): StatBreakdown | null {
  const person = state.residents.find(p => p.id === residentId)
  return person ? breakdown(state, person, stat) : null
}

export function trainingDuration(person: Resident, stat: Stat) {
  return RULES.growth.secondsPerRank * (person.stats[stat] + 1)
}

// Asset pairs are variants of the same resident look: male, then female.
export function portraitIndex(person: Pick<Resident, 'sex' | 'look'>) {
  const pair = Math.floor((person.look % 6) / 2)
  return pair * 2 + (person.sex === 'female' ? 1 : 0)
}

const radarOrder = ['S', 'P', 'E', 'C', 'I', 'A', 'L'] as const

export function residentRadar(state: State, residentId: string) {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return null
  return {
    max: RULES.growth.effectiveLimit,
    axes: radarOrder.map(stat => ({
      stat, label: STAT_NAMES[stat], ...breakdown(state, person, stat),
    })),
  }
}

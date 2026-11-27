import { RULES } from '../config/balance'
import type { LifeStatus, Pair, PairReason, Resident, State } from '../core/types'
import { isPowered, populationCap } from './metrics'

export function populationStatus(state: State) {
  return { count: state.residents.length, capacity: populationCap(state), peak: state.peakPopulation }
}

function involves(pair: Pair, id: string) {
  return pair.motherId === id || pair.fatherId === id
}

export function canRescue(person: Resident) {
  return person.adultAt === null && person.pregnancy === null
}

export function lifeStatus(state: State, residentId: string): LifeStatus | null {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return null
  const view: LifeStatus = {
    phase: 'adult', partnerId: null, remainingSeconds: 0, canAssign: person.adultAt === null,
    canRescue: canRescue(person), birthBlock: null,
  }
  if (person.adultAt !== null) {
    view.phase = 'child'
    view.remainingSeconds = Math.max(0, Math.ceil((person.adultAt - state.lastTick) / 1000))
  } else if (person.pregnancy) {
    view.partnerId = person.pregnancy.fatherId
    view.remainingSeconds = Math.max(0, Math.ceil((person.pregnancy.dueAt - state.lastTick) / 1000))
    view.phase = view.remainingSeconds ? 'pregnant' : 'birthReady'
    if (view.phase === 'birthReady') {
      if (state.incidents.some(i => i.roomId === person.roomId)) view.birthBlock = 'fire'
      else if (state.residents.length >= populationCap(state)) view.birthBlock = 'full'
    }
  } else {
    const pair = state.pairs.find(pair => involves(pair, residentId))
    if (pair) {
      view.phase = 'pairing'
      view.partnerId = pair.motherId === residentId ? pair.fatherId : pair.motherId
      view.remainingSeconds = RULES.population.pairSeconds - pair.elapsedSeconds
    }
  }
  return view
}

export function isCloseKin(state: State, a: Resident, b: Resident): boolean {
  if (a.parents?.some(id => b.parents?.includes(id))) return true
  const byId = new Map(state.residents.map(p => [p.id, p]))
  function descendsFrom(child: Resident, ancestor: Resident) {
    const pending = [...(child.parents ?? [])]
    const seen = new Set<string>()
    while (pending.length) {
      const id = pending.pop()!
      if (id === ancestor.id) return true
      if (seen.has(id)) continue
      seen.add(id)
      pending.push(...(byId.get(id)?.parents ?? []))
    }
    return false
  }
  return descendsFrom(a, b) || descendsFrom(b, a)
}

export function pairReason(state: State, motherId: string, fatherId: string): PairReason | null {
  const mother = state.residents.find(p => p.id === motherId)
  const father = state.residents.find(p => p.id === fatherId)
  if (!mother || !father) return 'missing'
  if (mother === father) return 'sameResident'
  if (mother.adultAt !== null || father.adultAt !== null) return 'child'
  if (mother.sex !== 'female' || father.sex !== 'male') return 'sex'
  if (mother.pregnancy || state.pairs.some(p => involves(p, motherId) || involves(p, fatherId))) return 'busy'
  if (isCloseKin(state, mother, father)) return 'kin'
  const room = state.rooms.find(r => r.id === mother.roomId)
  if (room?.kind !== 'quarters' || room.id !== father.roomId) return 'quarters'
  if (state.incidents.some(i => i.roomId === room.id)) return 'fire'
  return isPowered(state, room) ? null : 'noPower'
}

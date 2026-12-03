import { isAway } from './expedition-presence'
import { roomHazard } from './room-hazard'
import { note } from './shared'
import { ROOM_TYPES, RULES } from '../config/balance'
import type { LifeStatus, Pair, PairReason, Resident, State } from '../core/types'
import { isPowered, populationCap } from './metrics'

export function populationStatus(state: State) {
  return { count: state.residents.length, capacity: populationCap(state), peak: state.peakPopulation }
}

function involves(pair: Pair, id: string) {
  return pair.motherId === id || pair.fatherId === id
}

export function canRescue(person: Resident) {
  return person.hp > 0 && person.adultAt === null && person.pregnancy === null
}

export function lifeStatus(state: State, residentId: string): LifeStatus | null {
  const person = state.residents.find(p => p.id === residentId)
  if (!person) return null
  const view: LifeStatus = {
    phase: 'adult', partnerId: null, remainingSeconds: 0, canAssign: person.adultAt === null && !isAway(state, person.id),
    canRescue: canRescue(person) && !isAway(state, person.id), birthBlock: null,
  }
  if (person.hp <= 0) return { ...view, phase: 'dead', canAssign: false }
  if (person.adultAt !== null) {
    view.phase = 'child'
    view.remainingSeconds = Math.max(0, Math.ceil((person.adultAt - state.lastTick) / 1000))
  } else if (person.pregnancy) {
    view.partnerId = person.pregnancy.fatherId
    view.remainingSeconds = Math.max(0, Math.ceil((person.pregnancy.dueAt - state.lastTick) / 1000))
    view.phase = view.remainingSeconds ? 'pregnant' : 'birthReady'
    if (view.phase === 'birthReady') {
      const incident = roomHazard(state, person.roomId)
      if (incident) view.birthBlock = incident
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

type FamilyMember = Pick<Resident, 'id' | 'parents'>

export function isCloseKin(state: { residents: readonly FamilyMember[] }, a: FamilyMember, b: FamilyMember): boolean {
  if (a.parents?.some(id => b.parents?.includes(id))) return true
  const byId = new Map(state.residents.map(p => [p.id, p]))
  function descendsFrom(child: FamilyMember, ancestor: FamilyMember) {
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
  if (mother.hp <= 0 || father.hp <= 0) return 'dead'
  if (mother === father) return 'sameResident'
  if (mother.adultAt !== null || father.adultAt !== null) return 'child'
  if (mother.sex !== 'female' || father.sex !== 'male') return 'sex'
  if (mother.pregnancy || state.pairs.some(p => involves(p, motherId) || involves(p, fatherId))) return 'busy'
  if (isCloseKin(state, mother, father)) return 'kin'
  const room = state.rooms.find(r => r.id === mother.roomId)
  if (room?.kind !== 'quarters' || room.id !== father.roomId) return 'quarters'
  const incident = roomHazard(state, room.id)
  if (incident) return incident
  return isPowered(state, room) ? null : 'noPower'
}

export function cancelPair(state: State, residentId: string): boolean {
  const index = state.pairs.findIndex(pair => involves(pair, residentId))
  if (index < 0) return false
  const [pair] = state.pairs.splice(index, 1)
  note(state, pair.motherId + ' 与 ' + pair.fatherId + ' 已取消配对')
  return true
}

export function updatePopulationPeak(state: State) {
  const count = state.residents.length
  if (count <= state.peakPopulation) return
  for (const room of Object.values(ROOM_TYPES)) {
    if (room.unlockPopulation > state.peakPopulation && room.unlockPopulation <= count)
      note(state, room.name + ' 已解锁')
  }
  state.peakPopulation = count
}

export function progressPairs(state: State, cut: Set<string>) {
  state.pairs = state.pairs.filter(pair => {
    const mother = state.residents.find(p => p.id === pair.motherId)!
    const roomId = mother.roomId!
    if (cut.has(roomId) || roomHazard(state, roomId)) return true
    pair.elapsedSeconds++
    if (pair.elapsedSeconds < RULES.population.pairSeconds) return true
    mother.pregnancy = { fatherId: pair.fatherId, dueAt: state.lastTick + RULES.population.pregnancyMs }
    note(state, mother.name + ' 已怀孕')
    return false
  })
}

export function settleLifeDeadlines(state: State, from: number, end: number) {
  const deadlines: { person: Resident; time: number }[] = []
  for (const person of state.residents) {
    if (person.hp <= 0) continue
    const time = person.adultAt ?? person.pregnancy?.dueAt
    if (time !== undefined && from < time && time <= end) deadlines.push({ person, time })
  }
  deadlines.sort((a, b) => a.time - b.time || (a.person.id < b.person.id ? -1 : 1))
  for (const { person, time } of deadlines) {
    if (person.adultAt !== null) {
      person.adultAt = null
      note(state, person.name + ' 已成年，可分配岗位', time)
    } else note(state, person.name + ' 已待产', time)
  }
}

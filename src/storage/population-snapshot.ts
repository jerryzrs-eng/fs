// Population fields and canonical key order used by both schema 3 and 4.
import type { Incident, Kind, Pair, Resident, Room, Stat } from '../core/types'
import { isCloseKin } from '../systems/population'
import { SaveVersionError, id, integer, invalid, list, object } from './fields'
import { baseFields, gear, personV2, readFire, readV2, validateGrowth, validateLegacyHolder } from './snapshot'

type HistoricalResident = Omit<Resident, 'awaitingAssignment'>

function personV3(value: unknown, minimumHP: number): HistoricalResident {
  const p = object(value, '居民')
  if (p.sex !== 'female' && p.sex !== 'male') invalid('性别')
  const parents = p.parents
  if (parents !== null && (!Array.isArray(parents) || parents.length !== 2)) invalid('父母')
  const pregnancy = p.pregnancy === null ? null : object(p.pregnancy, '孕期')
  return {
    ...personV2(p, minimumHP), sex: p.sex,
    parents: parents === null ? null : [id(parents[0]), id(parents[1])],
    adultAt: p.adultAt === null ? null : integer(p.adultAt, '成年时间'),
    pregnancy: pregnancy === null ? null : { fatherId: id(pregnancy.fatherId), dueAt: integer(pregnancy.dueAt, '预产期') },
  }
}

function readPair(value: unknown): Pair {
  const p = object(value, '配对')
  return {
    motherId: id(p.motherId), fatherId: id(p.fatherId),
    elapsedSeconds: integer(p.elapsedSeconds, '配对进度', 0, 59),
  }
}

export function validateFamily(state: ReturnType<typeof populationFields>) {
  const people = new Map(state.residents.map(p => [p.id, p]))
  function couple(motherId: string, fatherId: string) {
    const mother = people.get(motherId)
    const father = people.get(fatherId)
    if (mother?.sex !== 'female' || father?.sex !== 'male' ||
        mother.adultAt !== null || father.adultAt !== null) invalid('父母资格')
    return [mother, father] as const
  }

  // At most 96 nodes. Three-colour DFS detects cycles before kinship queries.
  const visiting = new Set<string>()
  const visited = new Set<string>()
  function visit(p: HistoricalResident) {
    if (visiting.has(p.id)) invalid('亲属循环')
    if (visited.has(p.id)) return
    visiting.add(p.id)
    if (p.parents) for (const parent of couple(...p.parents)) visit(parent)
    visiting.delete(p.id)
    visited.add(p.id)
  }
  for (const p of state.residents) visit(p)

  for (const p of state.residents) {
    if (p.adultAt !== null) {
      if ((p.hp > 0 && p.adultAt <= state.lastTick) || p.adultAt - state.lastTick > 3 * 3600_000) invalid('成年时间')
      if (!p.parents || p.roomId !== null || p.trainingSeconds || p.pregnancy)
        invalid('儿童状态')
    }
    if (p.parents && isCloseKin(state, ...couple(...p.parents))) invalid('近亲父母')
    if (p.pregnancy) {
      const { fatherId, dueAt } = p.pregnancy
      if (dueAt < state.started || dueAt - state.lastTick > 3 * 3600_000) invalid('预产期')
      if (isCloseKin(state, ...couple(p.id, fatherId))) invalid('近亲怀孕')
    }
  }
  const paired = new Set<string>()
  for (const pair of state.pairs) {
    const [mother, father] = couple(pair.motherId, pair.fatherId)
    if (mother.pregnancy || paired.has(mother.id) || paired.has(father.id)) invalid('重复配对')
    if (isCloseKin(state, mother, father)) invalid('近亲配对')
    const room = state.rooms.find(r => r.id === mother.roomId)
    if (room?.kind !== 'quarters' || father.roomId !== mother.roomId) invalid('配对岗位')
    paired.add(mother.id)
    paired.add(father.id)
  }
}

// Keep the historical catalog and validation independent of future room templates.
export const V3_LEVELS = {
  entrance: 1, lift: 1, quarters: 3, power: 3, water: 3, diner: 3,
  strengthRoom: 1, perceptionRoom: 1, agilityRoom: 1, intelligenceRoom: 1,
  enduranceRoom: 1, charismaRoom: 1, luckRoom: 1,
}
export const V3_TRAINING: Partial<Record<Kind, Stat>> = {
  strengthRoom: 'S', perceptionRoom: 'P', agilityRoom: 'A', intelligenceRoom: 'I',
  enduranceRoom: 'E', charismaRoom: 'C', luckRoom: 'L',
}

export function populationFields(
  source: Record<string, unknown>, levels: Readonly<Record<string, number>>,
  trainingStat: (kind: Kind) => Stat | undefined,
  minimumHP = 1, readIncident: (value: unknown) => Incident = readFire,
  workerCapacity?: (room: Room) => number,
) {
  const base = baseFields(source, levels, value => personV3(value, minimumHP), readIncident, workerCapacity)
  const population = {
    ...base,
    peakPopulation: integer(source.peakPopulation, '人口峰值', base.residents.length, 96),
    pairs: list(source.pairs, '配对', Math.floor(base.residents.length / 2), readPair),
  }
  validateGrowth(population, trainingStat)
  return population
}

export function readV3(value: unknown) {
  const s = object(value, '基地')
  if (s.version !== 3) throw new SaveVersionError('此存档需要其他版本的游戏')
  const state = {
    version: 3 as const, gear: gear(s.gear), ...populationFields(s, V3_LEVELS, kind => V3_TRAINING[kind]),
  }
  validateLegacyHolder(state)
  if (state.residents.some(p => p.adultAt !== null && state.gear.holderId === p.id)) invalid('儿童状态')
  validateFamily(state)
  return state
}

export function migrateV2(s: ReturnType<typeof readV2>) {
  return readV3({
    ...s, version: 3,
    residents: s.residents.map((p, i) => ({
      ...p, sex: i % 2 ? 'male' : 'female', parents: null, adultAt: null, pregnancy: null,
    })),
    peakPopulation: Math.max(6, s.residents.length), pairs: [],
  })
}

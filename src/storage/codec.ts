// Only this boundary accepts exchange files. Always verify the canonical
// payload of the original schema before migrating any of its fields.
import { ROOM_TYPES, RULES } from '../config/balance'
import type { Pair, Resident, State } from '../core/types'
import { isCloseKin } from '../systems/population'
import { SaveVersionError, id, integer, invalid, list, object } from './fields'
import { baseFields, gear, migrateV1, normalizeV0, personV2, readV1, readV2, validateGrowth } from './snapshot'

export { SaveCorruptionError, SaveVersionError } from './fields'
export const MAX_SAVE_BYTES = 4 * 1024 * 1024
const FORMAT = 'ridgepost.shelter'
const V3_LEVELS = Object.fromEntries(Object.entries(ROOM_TYPES).map(([kind, spec]) => [kind, spec.maxLevel]))

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})

function checksum(value: unknown): string {
  let crc = 0xffffffff
  for (const byte of new TextEncoder().encode(JSON.stringify(value))) {
    crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8)
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

function personV3(value: unknown): Resident {
  const p = object(value, '居民')
  if (p.sex !== 'female' && p.sex !== 'male') invalid('性别')
  const parents = p.parents
  if (parents !== null && (!Array.isArray(parents) || parents.length !== 2)) invalid('父母')
  const pregnancy = p.pregnancy === null ? null : object(p.pregnancy, '孕期')
  return {
    ...personV2(p), sex: p.sex,
    parents: parents === null ? null : [id(parents[0]), id(parents[1])],
    adultAt: p.adultAt === null ? null : integer(p.adultAt, '成年时间'),
    pregnancy: pregnancy === null ? null : { fatherId: id(pregnancy.fatherId), dueAt: integer(pregnancy.dueAt, '预产期') },
  }
}

function readPair(value: unknown): Pair {
  const p = object(value, '配对')
  return {
    motherId: id(p.motherId), fatherId: id(p.fatherId),
    elapsedSeconds: integer(p.elapsedSeconds, '配对进度', 0, RULES.population.pairSeconds - 1),
  }
}

function validateFamily(state: State) {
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
  function visit(p: Resident) {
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
      if (p.adultAt <= state.lastTick || p.adultAt - state.lastTick > RULES.population.childMs) invalid('成年时间')
      if (!p.parents || p.roomId !== null || p.trainingSeconds || p.pregnancy || state.gear.holderId === p.id)
        invalid('儿童状态')
    }
    if (p.parents && isCloseKin(state, ...couple(...p.parents))) invalid('近亲父母')
    if (p.pregnancy) {
      const { fatherId, dueAt } = p.pregnancy
      if (dueAt < state.started || dueAt - state.lastTick > RULES.population.pregnancyMs) invalid('预产期')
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

function readV3(value: unknown): State {
  const s = object(value, '基地')
  if (s.version !== 3) throw new SaveVersionError('此存档需要其他版本的游戏')
  const base = baseFields(s, V3_LEVELS, personV3)
  const state: State = {
    version: 3, gear: gear(s.gear), ...base,
    peakPopulation: integer(s.peakPopulation, '人口峰值', base.residents.length, RULES.people.populationLimit),
    pairs: list(s.pairs, '配对', Math.floor(base.residents.length / 2), readPair),
  }
  validateGrowth(state, kind => ROOM_TYPES[kind].trainingStat)
  validateFamily(state)
  return state
}

function migrateV2(s: ReturnType<typeof readV2>): State {
  return readV3({
    ...s, version: 3,
    residents: s.residents.map((p, i) => ({
      ...p, sex: i % 2 ? 'male' : 'female', parents: null, adultAt: null, pregnancy: null,
    })),
    peakPopulation: Math.max(6, s.residents.length), pairs: [],
  })
}

export function encodeSave(state: State): string {
  const payload = readV3(state)
  return JSON.stringify({ format: FORMAT, schema: 3, checksum: checksum(payload), state: payload })
}

export function decodeSave(json: string): State {
  if (typeof json !== 'string' || !json.length || json.length > MAX_SAVE_BYTES ||
      new TextEncoder().encode(json).byteLength > MAX_SAVE_BYTES) invalid('文件大小')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    invalid('JSON 格式')
  }
  const wrapper = object(parsed, '文件头')
  if (wrapper.version === 0 && !('format' in wrapper)) return migrateV2(migrateV1(normalizeV0(wrapper)))
  if (wrapper.format !== FORMAT) invalid('文件标识')
  const verify = <T>(payload: T): T => {
    if (checksum(payload) !== wrapper.checksum) invalid('校验和')
    return payload
  }
  switch (wrapper.schema) {
    case 1: return migrateV2(migrateV1(verify(readV1(wrapper.state))))
    case 2: return migrateV2(verify(readV2(wrapper.state)))
    case 3: return verify(readV3(wrapper.state))
    default: throw new SaveVersionError('存档格式版本不兼容，请使用对应版本打开')
  }
}

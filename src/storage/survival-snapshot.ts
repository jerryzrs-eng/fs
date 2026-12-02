import type { Incident, Room } from '../core/types'
import { readEquipment, V4_LEVELS } from './equipment-snapshot'
import { id, integer, invalid, list, object, SaveVersionError } from './fields'
import { populationFields, validateFamily, V3_TRAINING } from './population-snapshot'
import { readFire } from './snapshot'

// Frozen schema-5 limits are part of the historical accepted domain.
const V5_MAX_HP = { shaleMite: 5, glowMoth: 12 }
const V5_LEVELS = { ...V4_LEVELS, medbay: 3 }

function readIncident(value: unknown): Incident {
  const event = object(value, '事故')
  if (event.type === 'fire') return readFire(event)
  if (event.type !== 'infestation') invalid('事故类型')
  const enemies = list(event.enemies, '敌群', 4, value => {
    const enemy = object(value, '敌人')
    if (typeof enemy.kind !== 'string' || !Object.hasOwn(V5_MAX_HP, enemy.kind)) invalid('敌人类型')
    const kind = enemy.kind as keyof typeof V5_MAX_HP
    return { id: id(enemy.id), kind, hp: integer(enemy.hp, '敌人生命值', 1, V5_MAX_HP[kind]) }
  })
  if (!enemies.length) invalid('空敌群')
  return { type: 'infestation', roomId: id(event.roomId), enemies, elapsedSeconds: integer(event.elapsedSeconds, '战斗时间') }
}

export function survivalFields(
  source: Record<string, unknown>, levels: Readonly<Record<string, number>>,
  workerCapacity?: (room: Room) => number,
) {
  const fields = populationFields(source, levels, kind => V3_TRAINING[kind], 0, readIncident, workerCapacity)
  validateFamily(fields)
  const items = readEquipment(source, fields)
  const ids = new Set([...fields.rooms, ...fields.residents, ...items].map(entry => entry.id))
  for (const event of fields.incidents) {
    if (event.type !== 'infestation') continue
    for (const enemy of event.enemies) {
      if (ids.has(enemy.id)) invalid('敌人编号重复')
      if (/^[eipr]\d+$/.test(enemy.id) && Number(enemy.id.slice(1)) >= fields.nextId) invalid('下一个编号')
      ids.add(enemy.id)
    }
  }
  for (const person of fields.residents) {
    if (person.hp === 0 && (person.roomId !== null || person.trainingSeconds !== 0)) invalid('死亡居民岗位')
  }
  let capacity = 0
  for (const room of fields.rooms) {
    if (room.kind !== 'medbay') continue
    if (fields.peakPopulation < 10) invalid('医疗室人口')
    capacity += room.size * room.level * 4
  }
  const medical = { kits: integer(object(source.medical, '医疗库存').kits, '医疗包数量', 0, capacity) }
  return { medical, items, ...fields }
}

export function readV5(value: unknown) {
  const source = object(value, '基地')
  if (source.version !== 5) throw new SaveVersionError('此存档需要其他版本的游戏')
  return { version: 5 as const, ...survivalFields(source, V5_LEVELS) }
}

import { ENEMY_TYPES, ROOM_TYPES, RULES } from '../config/balance'
import type { EnemyKind, Incident, State } from '../core/types'
import { readEquipment, V4_LEVELS } from './equipment-snapshot'
import { id, integer, invalid, list, object, SaveVersionError } from './fields'
import { populationFields, validateFamily, V3_TRAINING } from './population-snapshot'
import { readFire } from './snapshot'

function readIncident(value: unknown): Incident {
  const event = object(value, '事故')
  if (event.type === 'fire') return readFire(event)
  if (event.type !== 'infestation') invalid('事故类型')
  const enemies = list(event.enemies, '敌群', RULES.combat.maxEnemies, value => {
    const enemy = object(value, '敌人')
    if (typeof enemy.kind !== 'string' || !Object.hasOwn(ENEMY_TYPES, enemy.kind)) invalid('敌人类型')
    const kind = enemy.kind as EnemyKind
    return { id: id(enemy.id), kind, hp: integer(enemy.hp, '敌人生命值', 1, ENEMY_TYPES[kind].maxHP) }
  })
  if (!enemies.length) invalid('空敌群')
  return { type: 'infestation', roomId: id(event.roomId), enemies, elapsedSeconds: integer(event.elapsedSeconds, '战斗时间') }
}

export function readV5(value: unknown): State {
  const source = object(value, '基地')
  if (source.version !== 5) throw new SaveVersionError('此存档需要其他版本的游戏')
  const fields = populationFields(source, { ...V4_LEVELS, medbay: ROOM_TYPES.medbay.maxLevel }, kind => V3_TRAINING[kind], 0, readIncident)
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
    if (fields.peakPopulation < ROOM_TYPES.medbay.unlockPopulation) invalid('医疗室人口')
    capacity += room.size * room.level * RULES.medical.kitsPerLevel
  }
  const medical = { kits: integer(object(source.medical, '医疗库存').kits, '医疗包数量', 0, capacity) }
  return { version: 5, medical, items, ...fields }
}

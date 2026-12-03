import type { ItemKind, Raid, Raider, RaidReward, State } from '../core/types'
import { connected } from '../systems/layout'
import { V4_LEVELS, V4_SLOTS } from './equipment-snapshot'
import { SaveVersionError, id, integer, invalid, list, object } from './fields'
import { readV5, survivalFields } from './survival-snapshot'

// These values describe already issued v6 files and are independent of subsequent tuning.
const ENTRANCE_LEVELS = [{hp: 100, capacity: 2}, {hp: 200, capacity: 4}, {hp: 350, capacity: 6}]
const RAID = {
  cooldownSeconds: 600, maxRooms: 12, maxMoves: 32, maxEnemies: 3, enemy: {maxHP: 16},
  warningSeconds: 30, moveSeconds: 4, roomSeconds: 4, credits: 35, maxPendingRewards: 8,
}
type HistoricalV6 = Omit<State, 'version' | 'expeditions' | 'expeditionDepartures'> & {version: 6}

const V6_LEVELS = { ...V4_LEVELS, entrance: ENTRANCE_LEVELS.length, medbay: 3 }

export function migrateV5(s: ReturnType<typeof readV5>): HistoricalV6 {
  return {
    ...s, version: 6,
    residents: s.residents.map(p => ({ ...p, awaitingAssignment: false })),
    raid: null, raidCooldown: RAID.cooldownSeconds, raidRewards: [],
  }
}

function readRaid(value: unknown, fields: ReturnType<typeof survivalFields>): Raid {
  const source = object(value, '外袭')
  const rooms = new Map(fields.rooms.map(room => [room.id, room]))
  const entrance = fields.rooms.find(room => room.kind === 'entrance')!
  const roomId = id(source.roomId)
  const room = rooms.get(roomId)
  if (!room) invalid('外袭位置')
  const phase = source.phase
  if (phase !== 'warning' && phase !== 'breaching' && phase !== 'moving' &&
      phase !== 'combat' && phase !== 'resolved') invalid('外袭阶段')
  const outcome = source.outcome
  if (outcome !== null && outcome !== 'repelled' && outcome !== 'escaped') invalid('外袭战果')
  if ((phase === 'resolved') !== (outcome !== null)) invalid('外袭战果阶段')
  const targetId = source.targetId === null ? null : id(source.targetId)
  if (targetId !== null) {
    const target = rooms.get(targetId)
    if (phase !== 'moving' || !target || !connected(room, target)) invalid('外袭移动目标')
  }
  const visited = list(source.visited, '外袭路径', RAID.maxRooms, id)
  if (new Set(visited).size !== visited.length || !visited.includes(entrance.id) ||
      visited.some(ref => !rooms.has(ref) || rooms.get(ref)?.kind === 'lift')) invalid('外袭路径')
  const gateMaxHp = integer(source.gateMaxHp, '大门耐久上限', 1)
  const gateHp = integer(source.gateHp, '大门耐久', 0, gateMaxHp)
  if (!ENTRANCE_LEVELS.some(level => level.hp === gateMaxHp) ||
      (phase !== 'resolved' && gateMaxHp !== ENTRANCE_LEVELS[entrance.level - 1].hp)) invalid('外袭大门等级')
  const atGate = phase === 'warning' || phase === 'breaching'
  if (atGate !== (gateHp > 0) || (atGate && (roomId !== entrance.id || visited.length !== 1))) invalid('破门状态')
  if (phase === 'combat' && (!visited.includes(roomId) || fields.incidents.some(i => i.roomId === roomId)))
    invalid('交战房间')
  const enemies = list(source.enemies, '掠夺者人数', RAID.maxEnemies, (entry): Raider => {
    const enemy = object(entry, '掠夺者')
    if (enemy.kind !== 'raider') invalid('外敌种类')
    return { id: id(enemy.id), kind: 'raider', hp: integer(enemy.hp, '掠夺者生命值', 1, RAID.enemy.maxHP) }
  })
  if ((outcome === 'repelled') !== (enemies.length === 0)) invalid('外袭敌群')
  const deadIds = list(source.deadIds, '外袭伤亡', fields.residents.length, id)
  if (new Set(deadIds).size !== deadIds.length || deadIds.some(ref => !fields.residents.some(p => p.id === ref)))
    invalid('外袭伤亡名单')
  const remainingLimit = { warning: RAID.warningSeconds, breaching: 0, moving: RAID.moveSeconds, combat: RAID.roomSeconds, resolved: 0 }
  const needsTime = phase === 'warning' || phase === 'combat' || (phase === 'moving' && targetId !== null)
  return {
    id: id(source.id), phase, remaining: integer(source.remaining, '外袭剩余秒数', needsTime ? 1 : 0, remainingLimit[phase]),
    gateHp, gateMaxHp, roomId, targetId, visited, enemies, deadIds, outcome,
    moves: integer(source.moves, '外袭移动次数', 0, RAID.maxMoves),
  }
}

export function defenseFields(source: Record<string, unknown>) {
  const fields = survivalFields(source, V6_LEVELS, room =>
    room.kind === 'entrance' ? ENTRANCE_LEVELS[room.level - 1].capacity : 2 * room.size)
  const markers = list(source.residents, '居民列表', fields.residents.length, raw => object(raw, '居民').awaitingAssignment)
  const residents = fields.residents.map((person, index) => {
    const awaitingAssignment = markers[index]
    if (typeof awaitingAssignment !== 'boolean' ||
        (awaitingAssignment && (person.roomId !== null || person.hp <= 0 || person.adultAt !== null))) invalid('新到居民状态')
    return { ...person, awaitingAssignment }
  })
  const raid = source.raid === null ? null : readRaid(source.raid, fields)
  const raidCooldown = integer(source.raidCooldown, '外袭冷却', 0, RAID.cooldownSeconds)
  const raidRewards = list(source.raidRewards, '待领取外袭奖励', RAID.maxPendingRewards - (raid && raid.phase !== 'resolved' ? 1 : 0), (value): RaidReward => {
    const reward = object(value, '战利品')
    const item = reward.item
    if (item !== null && (typeof item !== 'string' || !Object.hasOwn(V4_SLOTS, item))) invalid('战利品类型')
    const credits = integer(reward.credits, '战果建设券', 0, RAID.credits)
    if (credits === 0 && item === null) invalid('空战果')
    return { raidId: id(reward.raidId), credits, item: item as ItemKind | null }
  })

  const occupied = new Set([...fields.rooms, ...residents, ...fields.items].map(entity => entity.id))
  for (const incident of fields.incidents)
    if (incident.type === 'infestation') for (const enemy of incident.enemies) occupied.add(enemy.id)
  function reserve(key: string) {
    if (occupied.has(key)) invalid('外袭编号重复')
    if (/^[aeipr]\d+$/.test(key) && Number(key.slice(1)) >= fields.nextId) invalid('下一个编号')
    occupied.add(key)
  }
  if (raid) {
    reserve(raid.id)
    for (const enemy of raid.enemies) reserve(enemy.id)
  }
  const rewarded = new Set<string>()
  for (const reward of raidRewards) {
    if (rewarded.has(reward.raidId)) invalid('重复战果')
    rewarded.add(reward.raidId)
    if (reward.raidId !== raid?.id) reserve(reward.raidId)
    else if (raid.outcome !== 'repelled') invalid('未胜利战果')
  }
  return { ...fields, residents, raid, raidCooldown, raidRewards }
}

export function readV6(value: unknown): HistoricalV6 {
  const source = object(value, '基地')
  if (source.version !== 6) throw new SaveVersionError('此存档需要其他版本的游戏')
  return { version: 6, ...defenseFields(source) }
}

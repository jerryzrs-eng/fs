import { isAway } from './expedition-presence'
import { claimRaidReward } from './raids'
import { roomHazard } from './room-hazard'
import { RAID, RESOURCE_NAMES, ROOM_TYPES, RULES, STAT_NAMES, STARTING_PEOPLE, STARTING_ROOMS } from '../config/balance'
import type { Action, GrowthAction, Kind, PairReason, Result, Room, State } from '../core/types'
import { itemStorage, manageEquipment, storageContribution } from './equipment'
import { effectiveStat } from './attributes'
import { care, medicalCapacity, medicalCollectReason, medicalStorage } from './medical'
import { ignite } from './incidents'
import { buildCost, buildReason, isConnected, merge, touchesSide, upgradeCost } from './layout'
import {
  capacity,
  isPowered,
  isProductionRoom,
  output,
  populationCap,
  recruitWait,
  rushRisk,
  staff,
  trainingStatus,
  workerCap,
} from './metrics'
import { cancelPair, lifeStatus, pairReason, updatePopulationPeak } from './population'
import { earnXP, makeResident } from './people'
import { allocateId, clamp, note, random } from './shared'

import { entranceUpgradeQuote } from './entrance'
export { entranceStatus, entranceUpgradeQuote } from './entrance'
export { gateDefenseStatus, raidRoute } from './raids'
import { dispatchExpedition } from './expedition'
import { claimExpedition, recallExpedition, recoverExpedition } from './expedition-simulation'
export { dispatchQuote, expeditionList, expeditionStatus } from './expedition'
export * from './metrics'
export { incidentStatus } from './combat'
export { medicalStorage, medicalCollectReason, careStatus } from './medical'
export { equipmentOf, weaponDamage, itemStorage, receiveItem, orderItemReason, equipItemReason, unequipItemReason, transferItemReason, storageContribution } from './equipment'
export { statBreakdown, portraitIndex, residentRadar } from './attributes'
export { lifeStatus, pairReason, populationStatus } from './population'
export { buildingUnlock, roomWidth, canBuild, buildReason, buildCost, upgradeCost, isConnected } from './layout'
export { advance } from './clock'

const fail = (message: string): Result => ({ ok: false, message })
function success(state: State, message: string, roomId?: string): Result {
  note(state, message)
  return { ok: true, message, roomId }
}
function newRoom(state: State, kind: Kind, x: number, y: number): Room {
  return { id: allocateId(state, 'r'), kind, x, y, size: 1, level: 1, progress: 0, heat: 0 }
}

export function createGame(now = Date.now()): State {
  const state: State = {
    version: 7,
    expeditions: [], expeditionDepartures: [],
    raid: null,
    raidRewards: [],
    raidCooldown: RAID.cooldownSeconds,
    medical: { kits: 0 },
    peakPopulation: STARTING_PEOPLE.length,
    pairs: [],
    items: [],
    name: '岚谷前哨',
    started: now,
    lastTick: now,
    seed: Math.floor(now) >>> 0,
    nextId: 1,
    rooms: [],
    residents: [],
    resources: { ...RULES.economy.initial },
    incidents: [],
    log: [],
    tutorial: 0,
    recruitedAt: 0,
  }
  for (const { kind, x, y, progress } of STARTING_ROOMS) {
    const room = newRoom(state, kind, x, y)
    room.progress = progress ?? 0
    state.rooms.push(room)
  }
  for (const { name, job, talent, look } of STARTING_PEOPLE) {
    const person = makeResident(state, state.residents.length % 2 === 0 ? 'female' : 'male')
    person.name = name
    person.stats[talent] = RULES.people.talentMax
    person.look = look
    person.roomId = state.rooms.find((r) => r.kind === job)!.id
    state.residents.push(person)
  }
  state.items.push({ id: allocateId(state, 'i'), kind: 'workGloves', holderId: null })
  note(state, '前哨启用。首批电力已就绪，请收取。')
  return state
}

function build(state: State, action: Extract<Action, { type: 'build' }>) {
  const { kind, x, y } = action
  const reason = buildReason(state, kind, x, y)
  if (reason) return fail(reason)
  state.resources.credits -= buildCost(state, kind)
  const room = newRoom(state, kind, x, y)
  state.rooms.push(room)
  const built = merge(state, room, output)
  const label = ROOM_TYPES[kind].name
  return success(
    state,
    built.size > 1 ? label + ' 已合并为 ' + built.size + ' 联房' : label + ' 已建成',
    built.id
  )
}

function upgrade(state: State, room: Room, expectedLevel?: number) {
  if (room.kind === 'entrance') {
    const quote = entranceUpgradeQuote(state)
    if (quote.reason) return fail(quote.reason)
    if (expectedLevel !== room.level) return fail('入口等级已变化，请重新确认报价')
  }
  const spec = ROOM_TYPES[room.kind]
  if (room.level >= spec.maxLevel) return fail('该设施已达最高等级')
  if (
    state.rooms.some(
      (r) =>
        r.kind === room.kind &&
        r.level === room.level + 1 &&
        touchesSide(r, room) &&
        roomHazard(state, r.id)
    )
  )
    return fail('请先处理相邻房间的事故')
  const price = upgradeCost(room)
  if (state.resources.credits < price) return fail('升级所需建设券不足')
  state.resources.credits -= price
  const work = room.progress * output(room)
  room.level++
  room.progress = work / Math.max(1, output(room))
  const oldSize = room.size
  const joined = merge(state, room, output)
  return success(
    state,
    spec.name + ' 已升级至 ' + joined.level + ' 级' + (joined.size > oldSize ? '并完成合并' : ''),
    joined.id
  )
}

function demolish(state: State, room: Room) {
  if (room.kind === 'entrance') return fail('入口是前哨的唯一通道')
  if (state.raid?.phase === 'moving' && state.raid.roomId === room.id) return fail('掠夺者正在通过此处')
  const remaining = state.rooms.filter((r) => r !== room)
  if (ROOM_TYPES[room.kind].resource && !remaining.some((r) => r.kind === room.kind))
    return fail('请保留至少一间基础生产设施')
  if (!isConnected(remaining)) return fail('拆除会切断其他房间的通道')
  if (populationCap({ ...state, rooms: remaining }) < state.residents.length) return fail('拆除后床位不足')
  if (room.kind === 'medbay') {
    const { kits, capacity } = medicalStorage(state)
    if (kits > capacity - medicalCapacity(room)) return fail('拆除后医疗包库容不足')
  }
  if (room.kind === 'storageRoom') {
    const { used, capacity } = itemStorage(state)
    if (used > capacity - storageContribution(room)) return fail('拆除后装备库容不足，请先穿戴库存装备')
  }
  state.rooms = remaining
  if (state.raid) {
    state.raid.visited = state.raid.visited.filter(id => id !== room.id)
    if (state.raid.targetId === room.id) state.raid.targetId = null
  }
  for (const p of state.residents) {
    if (p.roomId !== room.id) continue
    cancelPair(state, p.id)
    p.roomId = null
    p.trainingSeconds = 0
  }
  const caps = capacity(state)
  const returned = Math.floor(ROOM_TYPES[room.kind].cost * room.size * RULES.economy.salvage)
  state.resources.credits = Math.min(caps.credits, state.resources.credits + returned)
  for (const r of ['power', 'water', 'food'] as const)
    state.resources[r] = Math.min(caps[r], state.resources[r])
  return success(state, '已拆除' + ROOM_TYPES[room.kind].name + '，回收 ' + returned + ' 建设券')
}

function payBatch(state: State, room: Room, rushed: boolean): Result {
  const resource = ROOM_TYPES[room.kind].resource
  const team = staff(state, room)
  const caps = capacity(state)
  let amount: number
  if (resource) {
    amount = Math.min(output(room), caps[resource] - state.resources[resource])
    state.resources[resource] += amount
  } else {
    const store = medicalStorage(state)
    amount = Math.min(output(room), store.capacity - store.kits)
    state.medical.kits += amount
  }
  const luck = team.reduce((v, p) => v + effectiveStat(state, p, 'L'), 0) / Math.max(1, team.length)
  const pay = Math.floor(
    room.size * (RULES.work.pay + RULES.work.luckPay * luck) + (rushed ? RULES.rush.bonusPay : 0)
  )
  const earned = Math.min(caps.credits - state.resources.credits, pay)
  state.resources.credits += earned
  room.progress = 0
  for (const p of team) {
    earnXP(state, p, RULES.work.xp * room.level)
    if (rushed) p.happiness = Math.min(100, p.happiness + RULES.rush.successMorale)
  }
  const label = resource ? RESOURCE_NAMES[resource] : '医疗包'
  const yieldText =
    amount < 1 ? label + '仓库已满' : label + ' +' + Math.floor(amount)
  return success(
    state,
    (rushed ? '加速成功 · ' : '') + yieldText + ' · 建设券 +' + Math.floor(earned),
    room.id
  )
}

function grow(state: State, action: GrowthAction): Result {
  const person = state.residents.find(p => p.id === action.residentId)
  if (!person) return fail('未找到该居民')
  if (person.adultAt !== null) return fail('儿童成年后可使用装备或训练')
  if (action.type === 'equip' || action.type === 'unequip') {
    const holder = action.type === 'equip' ? null : person.id
    const glove = state.items.find(item => item.kind === 'workGloves' && item.holderId === holder)
    if (!glove) return fail(action.type === 'equip' ? '工作手套正由其他居民佩戴' : '该居民没有佩戴工作手套')
    return manageEquipment(state, action.type === 'equip'
      ? { type: 'equipItem', itemId: glove.id, residentId: person.id }
      : { type: 'unequipItem', slot: 'outfit', itemId: glove.id, residentId: person.id })
  }
  const training = trainingStatus(state, person.id)
  if (training?.status === 'raid' || training?.status === 'infestation') return fail('请先处理训练室的入侵')
  if (training?.status === 'fire') return fail('请先处理训练室的火情')
  if (training?.status === 'max') return fail('基础属性已达上限')
  if (training?.status !== 'ready' || !training.stat) return fail('该居民没有可领取的训练成果')
  person.stats[training.stat]++
  person.trainingSeconds = 0
  return success(state, person.name + ' 基础' + STAT_NAMES[training.stat] + ' +1', person.roomId ?? undefined)
}

const pairMessages: Record<PairReason, string> = {
  raid: '请先击退掠夺者', dead: '已故居民无法配对', infestation: '请先处理入侵', missing: '未找到该居民', sameResident: '请选择两名不同居民', child: '成年后才可配对',
  sex: '请选择一名成年女性和一名成年男性', busy: '居民正在配对或已怀孕', kin: '近亲无法配对',
  quarters: '请先把双方调入同一居住区', fire: '请先处理火情', noPower: '请先恢复供电',
}

export function perform(state: State, action: Action): Result {
  if (action.type === 'dispatchExpedition') return dispatchExpedition(state,action)
  if (action.type === 'recallExpedition') return recallExpedition(state,action.tripId)
  if (action.type === 'recoverExpedition') return recoverExpedition(state,action.tripId)
  if (action.type === 'claimExpedition') return claimExpedition(state,action.tripId)
  if (action.type === 'claimRaidReward') return claimRaidReward(state, action.raidId)
  if (action.type === 'heal' || action.type === 'revive') return care(state, action)
  if (action.type === 'equip' || action.type === 'unequip' || action.type === 'claimTraining')
    return grow(state, action)
  if (action.type === 'equipItem' || action.type === 'unequipItem' || action.type === 'transferItem' || action.type === 'orderItem')
    return manageEquipment(state, action)
  if (action.type === 'startPair') {
    const reason = pairReason(state, action.motherId, action.fatherId)
    if (reason) return fail(pairMessages[reason])
    state.pairs.push({ motherId: action.motherId, fatherId: action.fatherId, elapsedSeconds: 0 })
    return success(state, '居民已开始配对')
  }
  if (action.type === 'cancelPair') {
    if (!cancelPair(state, action.residentId)) return fail('该居民当前没有配对')
    return { ok: true, message: '已取消配对' }
  }
  if (action.type === 'giveBirth') {
    const mother = state.residents.find(p => p.id === action.motherId)
    const view = lifeStatus(state, action.motherId)
    if (!mother?.pregnancy || view?.phase !== 'birthReady') return fail('该居民尚未待产')
    if (view.birthBlock === 'raid' || view.birthBlock === 'infestation') return fail('请先处理入侵')
    if (view.birthBlock === 'fire') return fail('请先处理火情')
    if (view.birthBlock === 'full') return fail('床位不足，请扩建居住区')
    const child = makeResident(state)
    child.parents = [mother.id, mother.pregnancy.fatherId]
    child.adultAt = state.lastTick + RULES.population.childMs
    mother.pregnancy = null
    state.residents.push(child)
    updatePopulationPeak(state)
    return success(state, child.name + ' 出生了')
  }
  if (action.type === 'build') return build(state, action)
  if (action.type === 'guide') {
    if (!Number.isInteger(action.step) || action.step < 0 || action.step > 99) return fail('无效的引导步骤')
    state.tutorial = action.step
    return { ok: true, message: '' }
  }
  if (action.type === 'recruit') {
    if (state.residents.length >= populationCap(state)) return fail('床位不足，请扩建居住区')
    const wait = recruitWait(state)
    if (wait) return fail('下一位居民将在 ' + wait + ' 秒后抵达')
    const person = makeResident(state)
    person.awaitingAssignment = true
    state.residents.push(person)
    updatePopulationPeak(state)
    state.recruitedAt = Math.max(1, state.lastTick)
    return success(state, person.name + ' 已加入前哨')
  }
  if (action.type === 'assign') {
    const p = state.residents.find((person) => person.id === action.residentId)
    if (!p) return fail('未找到该居民')
    if (isAway(state,p.id)) return fail('居民外出期间无法派岗')
    if (p.hp <= 0) return fail('已故居民不能派岗')
    if (p.adultAt !== null) return fail('儿童成年后才可派岗')
    const dest = state.rooms.find((room) => room.id === action.roomId)
    if (action.roomId !== null && !dest) return fail('目标房间已不存在')
    if (dest && p.roomId !== dest.id && staff(state, dest).length >= workerCap(dest))
      return fail('目标房间没有空位')
    if (dest && p.pregnancy && roomHazard(state, dest.id))
      return fail(state.incidents.some(i => i.roomId === dest.id && i.type === 'fire') ? '孕妇不能前往火场' : '孕妇不能进入交战房间')
    if (p.roomId !== action.roomId) {
      p.trainingSeconds = 0
      cancelPair(state, p.id)
    }
    if (dest) p.awaitingAssignment = false
    p.roomId = action.roomId
    return success(
      state,
      dest ? p.name + ' 已前往' + ROOM_TYPES[dest.kind].name : p.name + ' 正在待命',
      dest?.id
    )
  }
  const room = state.rooms.find((item) => item.id === action.roomId)
  if (!room) return fail('房间已不存在')
  const incident = state.incidents.find(i => i.roomId === room.id)
  if (incident) return fail(incident.type === 'fire' ? '房间正在灭火' : '房间正在交战')
  if (roomHazard(state,room.id) === 'raid' && !(action.type === 'upgrade' && room.kind === 'entrance'))
    return fail('房间正在抵御外袭')
  if (action.type === 'upgrade') return upgrade(state, room, action.expectedLevel)
  if (action.type === 'demolish') return demolish(state, room)
  if (!isProductionRoom(room)) return fail('这里没有生产设备')
  if (room.kind === 'medbay') {
    const reason = medicalCollectReason(state)
    if (reason) return fail(reason)
  }
  if (action.type === 'collect')
    return room.progress >= 1 ? payBatch(state, room, false) : fail('这批资源尚未完成')
  if (state.incidents.some(i => i.type === 'fire')) return fail('前哨正在救火，请稍后加速')
  if (room.progress >= 1) return fail('请先收取已完成的资源')
  if (!isPowered(state, room)) return fail('房间尚未恢复供电')
  if (!staff(state, room).length) return fail('请先分配工作人员')
  const risk = rushRisk(state, room)
  room.heat = Math.min(RULES.rush.maxHeat, room.heat + RULES.rush.heatPerRush)
  if (random(state) >= risk) return payBatch(state, room, true)
  room.progress = 0
  for (const p of staff(state, room))
    p.happiness = clamp(p.happiness - RULES.rush.failureMorale, RULES.people.minHappiness, 100)
  ignite(state, room)
  return success(state, '加速失败！' + ROOM_TYPES[room.kind].name + '发生火灾', room.id)
}

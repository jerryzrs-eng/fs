import { isAway } from './expedition-presence'
import { allocateId } from './shared'
import { pendingRewardLimit, startRaid } from './raids'
import { RAID, RULES, STAT_NAMES } from '../config/balance'
import type { Result, State, TestCommand } from '../core/types'
import { advance, createGame, capacity, populationCap, trainingStatus } from './game'
import { startInfestation, defeatResident } from './combat'
import { medicalStorage } from './medical'
import { itemStorage, receiveItem } from './equipment'
import { ignite } from './incidents'
import { maxHP } from './metrics'
import { makeResident } from './people'
import { updatePopulationPeak } from './population'

const reject = (message: string): Result => ({ ok: false, message })
const integer = (value: number, min: number, max: number) =>
  Number.isSafeInteger(value) && value >= min && value <= max

// Move every absolute time together so the real clock continues ticking after a jump.
function shiftClock(state: State, offset: number) {
  for (const trip of state.expeditions) {
    trip.startedAt -= offset
    for (const entry of trip.log) entry.time -= offset
  }
  state.expeditionDepartures = state.expeditionDepartures.map(time => time - offset)
  state.started -= offset
  state.lastTick -= offset
  if (state.recruitedAt) state.recruitedAt -= offset
  for (const entry of state.log) entry.time -= offset
  for (const p of state.residents) {
    if (p.adultAt !== null) p.adultAt -= offset
    if (p.pregnancy) p.pregnancy.dueAt -= offset
  }
}

function simulate(state: State, seconds: number, offline: boolean) {
  const end = state.lastTick
  shiftClock(state, seconds * 1000)
  if (offline) advance(state, end, true)
  else while (state.lastTick < end)
    advance(state, Math.min(end, state.lastTick + RULES.clock.stalledSeconds * 1000))
}

export function applyTestCommand(state: State, command: TestCommand): Result {
  if (!command || typeof command !== 'object') return reject('测试命令无效')
  if ('residentId' in command && isAway(state, command.residentId)) return reject('居民尚未返回前哨')
  switch (command.type) {
    case 'setCredits':
      if (!integer(command.amount, 0, capacity(state).credits)) return reject('建设券数量超出范围')
      state.resources.credits = command.amount
      break
    case 'generateResident':
      if (state.residents.length >= populationCap(state)) return reject('床位不足')
      state.residents.push(makeResident(state))
      updatePopulationPeak(state)
      break
    case 'adjustStat':
    case 'setStat': {
      const p = state.residents.find(person => person.id === command.residentId)
      if (!p || !Object.hasOwn(STAT_NAMES, command.stat))
        return reject('居民或属性值无效')
      if (command.type === 'adjustStat' && command.delta !== 1 && command.delta !== -1)
        return reject('属性步长必须是 +1 或 −1')
      const value = command.type === 'setStat' ? command.value : p.stats[command.stat] + command.delta
      if (!integer(value, 1, RULES.people.statLimit))
        return reject(`基础属性范围为 1–${RULES.people.statLimit}`)
      p.stats[command.stat] = value
      p.hp = Math.min(p.hp, maxHP(p))
      const training = trainingStatus(state, p.id)
      if (training?.stat === command.stat)
        p.trainingSeconds = Math.min(p.trainingSeconds, training.requiredSeconds)
      break
    }
    case 'advanceTime': {
      const offline = command.mode === 'offline'
      if ((!offline && command.mode !== 'foreground') || !integer(command.seconds, 1, offline ? 604800 : 3600))
        return reject('时间模式或秒数无效')
      const offset = command.seconds * 1000
      if (state.started <= offset || (state.recruitedAt && state.recruitedAt <= offset) ||
          state.log.some(entry => entry.time < offset)) return reject('超出存档时间范围')
      simulate(state, command.seconds, offline)
      break
    }
    case 'triggerRaid':
      return command.kind === 'raider' ? startRaid(state, command.count) : reject('无此掠夺者类型')
    case 'advanceRaidTo': {
      if (!state.raid || !['warning', 'breaching', 'combat', 'moving', 'resolved'].includes(command.phase))
        return reject('请先触发外袭并选择阶段')
      const candidate = structuredClone(state)
      const end = state.lastTick
      for (let seconds = 0; seconds <= 3600; seconds++) {
        if (candidate.raid?.phase === command.phase) {
          // Rebase absolute timestamps to now so live ticks resume immediately.
          if (candidate.started <= seconds * 1000) return reject('超出存档时间范围')
          shiftClock(candidate, seconds * 1000)
          Object.assign(state, candidate)
          return { ok: true, message: '已推进至所选外袭阶段' }
        }
        if (!candidate.raid || candidate.raid.phase === 'resolved' || seconds === 3600) break
        advance(candidate, end + (seconds + 1) * 1000)
      }
      return reject('本次外袭无法到达所选阶段')
    }
    case 'setGateHP': {
      const raid = state.raid
      if (raid?.phase !== 'breaching' || !integer(command.hp, 1, raid.gateMaxHp))
        return reject('攻门期间可设定 1 至当前上限的耐久。突破请推进模型时钟。')
      raid.gateHp = command.hp
      break
    }
    case 'prepareRaidReward': {
      if (typeof command.fullStorage !== 'boolean' || state.raidRewards.length >= pendingRewardLimit(state.raid))
        return reject('奖励队列无空位或选项无效')
      if (command.fullStorage) {
        const { used, capacity } = itemStorage(state)
        for (let i = used; i < capacity; i++) {
          const received = receiveItem(state, RAID.itemKind)
          if (!received.ok) return received
        }
      }
      state.raidRewards.push({ raidId: allocateId(state, 'a'), credits: RAID.credits, item: RAID.itemKind })
      break
    }
    case 'triggerInfestation': {
      const room = state.rooms.find(r => r.id === command.roomId)
      return room ? startInfestation(state, room, command.kind, command.count) : reject('未找到目标房间')
    }
    case 'setHP': {
      const person = state.residents.find(p => p.id === command.residentId)
      if (!person || !integer(command.value, 0, maxHP(person))) return reject('生命值超出范围')
      if (person.hp === 0 && command.value > 0) return reject('请在居民档案复活')
      if (command.value === 0 && person.hp > 0) defeatResident(state, person)
      else person.hp = command.value
      break
    }
    case 'adjustKits': {
      const { kits, capacity } = medicalStorage(state)
      const after = kits + command.delta
      if (!Number.isSafeInteger(command.delta) || !integer(after, 0, capacity))
        return reject('医疗包数量超出库容')
      state.medical.kits = after
      break
    }
    case 'generateItem': return receiveItem(state, command.kind)
    case 'triggerFire': {
      const room = state.rooms.find(r => r.id === command.roomId)
      if (!room || state.incidents.some(i => i.roomId === room.id)) return reject('请选择没有事故的房间')
      ignite(state, room)
      if (!state.incidents.some(i => i.type === 'fire' && i.roomId === room.id)) return reject('该房间无法起火')
      break
    }
    case 'resetTestSave':
      if (command.confirm !== true) return reject('请确认重置测试存档')
      Object.assign(state, createGame(state.lastTick))
      break
    default: return reject('未知测试命令')
  }
  return { ok: true, message: '测试命令已执行' }
}

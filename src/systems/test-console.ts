import { RULES, STAT_NAMES } from '../config/balance'
import type { Result, State, TestCommand } from '../core/types'
import { advance, createGame, capacity, populationCap, trainingStatus } from './game'
import { startInfestation, defeatResident } from './combat'
import { medicalStorage } from './medical'
import { receiveItem } from './equipment'
import { ignite } from './incidents'
import { maxHP } from './metrics'
import { makeResident } from './people'
import { updatePopulationPeak } from './population'

const reject = (message: string): Result => ({ ok: false, message })
const integer = (value: number, min: number, max: number) =>
  Number.isSafeInteger(value) && value >= min && value <= max

// Move every absolute time together so the real clock continues ticking after a jump.
function simulate(state: State, seconds: number, offline: boolean) {
  const offset = seconds * 1000
  const end = state.lastTick
  state.started -= offset
  state.lastTick -= offset
  if (state.recruitedAt) state.recruitedAt -= offset
  for (const entry of state.log) entry.time -= offset
  for (const p of state.residents) {
    if (p.adultAt !== null) p.adultAt -= offset
    if (p.pregnancy) p.pregnancy.dueAt -= offset
  }
  if (offline) advance(state, end, true)
  else while (state.lastTick < end)
    advance(state, Math.min(end, state.lastTick + RULES.clock.stalledSeconds * 1000))
}

export function applyTestCommand(state: State, command: TestCommand): Result {
  if (!command || typeof command !== 'object') return reject('测试命令无效')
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

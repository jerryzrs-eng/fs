import { RULES, STAT_NAMES } from '../config/balance'
import type { Result, State, TestCommand } from '../core/types'
import { advance, createGame, capacity, populationCap, trainingStatus } from './game'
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
    case 'triggerFire': {
      const room = state.rooms.find(r => r.id === command.roomId)
      if (!room || state.incidents.length) return reject('请选择可起火的房间并先处理现有火情')
      ignite(state, room)
      if (!state.incidents.length) return reject('该房间无法起火')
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

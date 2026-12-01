import { describe, expect, it } from 'vitest'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { advance, createGame, perform, trainingStatus, portraitIndex, residentRadar, statBreakdown } from '../src/systems/game'
import { applyTestCommand } from '../src/systems/test-console'

const now = 1_800_000_000_000
describe('开发控制台模型', () => {
  it('设置余额、生成居民直到满床，修改基础属性后可以存盘与重置', () => {
    const s = createGame(now)
    expect(applyTestCommand(s, { type: 'setCredits', amount: 9900 }).ok).toBe(true)
    expect(s.resources.credits).toBe(9900)
    for (let i = 0; i < 2; i++) expect(applyTestCommand(s, { type: 'generateResident' }).ok).toBe(true)
    expect(s.peakPopulation).toBe(8)
    const full = structuredClone(s)
    expect(applyTestCommand(s, { type: 'generateResident' }).ok).toBe(false)
    expect(s).toEqual(full)
    const p = s.residents[7]
    expect(applyTestCommand(s, { type: 'setStat', residentId: p.id, stat: 'E', value: 9 }).ok).toBe(true)
    expect(p.stats.E).toBe(9)
    expect(decodeSave(encodeSave(s))).toEqual(s)
    expect(applyTestCommand(s, { type: 'resetTestSave', confirm: true }).ok).toBe(true)
    expect(s).toEqual(createGame(now))
  })

  for (const mode of ['offline', 'foreground'] as const) {
    it(mode + ' 按原时钟结算，下一真实秒可以继续', () => {
      const s = createGame(now)
      const expected = structuredClone(s)
      // Rebase the same initial sample (seed determines initial residents).
      Object.assign(expected, {
        started: now - 200_000, lastTick: now - 200_000,
        log: s.log.map(entry => ({ ...entry, time: entry.time - 200_000 })),
      })
      const roomId = s.rooms.find(r => r.kind === 'power')!.id
      for (const game of [s, expected]) expect(applyTestCommand(game, { type: 'triggerFire', roomId }).ok).toBe(true)
      if (mode === 'foreground') advance(expected, now - 100_000)
      advance(expected, now, mode === 'offline')
      expect(applyTestCommand(s, { type: 'advanceTime', seconds: 200, mode }).ok).toBe(true)
      expect(s).toEqual(expected)
      advance(s, now + 1000)
      expect(decodeSave(encodeSave(s)).lastTick).toBe(now + 1000)
    })
  }
})
it('全部 32 个历史外观按居民性别选用对应图集，两侧映射稳定', () => {
  for (let look = 0; look < 32; look++) {
    const pair = Math.floor(look / 2) % 3
    expect(portraitIndex({ sex: 'female', look })).toBe([1, 3, 5][pair])
    expect(portraitIndex({ sex: 'male', look })).toBe([0, 2, 4][pair])
  }
})
it('雷达七轴与列表查询一致，反复读取不改变存档或离线结算', () => {
  const s = createGame(now)
  const p = s.residents[0]
  s.items.find(item => item.kind === 'workGloves')!.holderId = p.id
  const control = structuredClone(s)
  const radar = residentRadar(s, p.id)!
  expect(radar.axes.map(axis => axis.stat).join('')).toBe('SPECIAL')
  for (const axis of radar.axes) expect(axis).toMatchObject(statBreakdown(s, p.id, axis.stat)!)
  expect(residentRadar(s, 'missing')).toBeNull()
  for (let frame = 0; frame < 120; frame++) {
    portraitIndex(p)
    residentRadar(s, p.id)
  }
  expect(s).toEqual(control)
  for (const game of [s, control]) advance(game, now + 86_400_000, true)
  expect(s).toEqual(control)
})

it('七项步进以最新基础值为准，越界和无效步长保持存档不变', () => {
  const s = createGame(now)
  const p = s.residents[0]
  s.items.find(item => item.kind === 'workGloves')!.holderId = p.id
  for (const stat of ['S', 'P', 'E', 'C', 'I', 'A', 'L'] as const) {
    for (const [start, delta] of [[1, -1], [10, 1]] as const) {
      p.stats[stat] = start
      const previous = structuredClone(s)
      const step = { type: 'adjustStat', residentId: p.id, stat, delta } as const
      expect(applyTestCommand(s, step).ok).toBe(false)
      expect(s).toEqual(previous)
      expect(applyTestCommand(s, { ...step, delta: delta === 1 ? -1 : 1 }).ok).toBe(true)
      expect(p.stats[stat]).toBe(start - delta)
      expect(statBreakdown(s, p.id, stat)?.effective).toBe(p.stats[stat] + (stat === 'S' ? 2 : 0))
    }
  }
  const saved = structuredClone(s)
  const invalid = { type: 'adjustStat', residentId: p.id, stat: 'S', delta: 2 } as const
  // Untyped browser callers also pass through model validation.
  // @ts-expect-error Only +1 and -1 are valid.
  expect(applyTestCommand(s, invalid).ok).toBe(false)
  expect(s).toEqual(saved)
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

it('步进后按新基础力量限制训练进度，领奖与手套加成分别结算', () => {
  const s = createGame(now)
  const p = s.residents[0]
  const room = perform(s, { type: 'build', kind: 'strengthRoom', x: 3, y: 0 })
  expect(room.ok).toBe(true)
  expect(perform(s, { type: 'assign', residentId: p.id, roomId: room.roomId! }).ok).toBe(true)
  expect(perform(s, { type: 'equip', residentId: p.id }).ok).toBe(true)
  p.stats.S = 5
  p.trainingSeconds = trainingStatus(s, p.id)!.requiredSeconds
  expect(applyTestCommand(s, { type: 'adjustStat', residentId: p.id, stat: 'S', delta: -1 }).ok).toBe(true)
  expect(trainingStatus(s, p.id)).toMatchObject({ status: 'ready', elapsedSeconds: 300, requiredSeconds: 300 })
  expect(perform(s, { type: 'claimTraining', residentId: p.id }).ok).toBe(true)
  expect(statBreakdown(s, p.id, 'S')).toEqual({ base: 5, bonus: 2, effective: 7 })
  expect(p.trainingSeconds).toBe(0)
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

it('生存控制台遵守房间冲突、库容和死亡约束，命令可往返存储', () => {
  const s = createGame(now)
  const room = s.rooms.find(r => r.kind === 'diner')!
  const worker = s.residents.find(p => p.roomId === room.id)!
  const incident = { type: 'triggerInfestation', roomId: room.id, kind: 'glowMoth', count: 2 } as const
  expect(applyTestCommand(s, incident).ok).toBe(true)
  const before = structuredClone(s)
  expect(applyTestCommand(s, incident).ok).toBe(false)
  expect(applyTestCommand(s, { type: 'adjustKits', delta: 1 }).ok).toBe(false)
  expect(applyTestCommand(s, { type: 'generateItem', kind: 'arcCarbine' }).ok).toBe(false)
  expect(s).toEqual(before)
  expect(applyTestCommand(s, { type: 'setHP', residentId: worker.id, value: 0 }).ok).toBe(true)
  expect(worker.roomId).toBeNull()
  expect(applyTestCommand(s, { type: 'setHP', residentId: worker.id, value: 10 }).ok).toBe(false)
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

import { describe, expect, it } from 'vitest'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { advance, createGame, portraitIndex, residentRadar, statBreakdown } from '../src/systems/game'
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
  s.gear.holderId = p.id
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

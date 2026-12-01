import { describe, expect, it } from 'vitest'
import { createGame, entranceStatus, entranceUpgradeQuote, perform, populationCap, recruitWait } from '../src/systems/game'

describe('入口驻守与升级', () => {
  it('满岗招募保留床位与接待边界，调入空岗才转为守卫', () => {
    const s = createGame(1000)
    const roomId = entranceStatus(s).roomId
    for (const p of s.residents.slice(0, 2)) perform(s, { type:'assign', residentId:p.id, roomId })
    expect(perform(s, {type:'recruit'}).ok).toBe(true)
    const p = s.residents.at(-1)!
    const wait = recruitWait(s)
    p.stats.C = 10
    expect(recruitWait(s)).toBe(wait)
    expect(entranceStatus(s).waitingArrivalIds).toEqual([p.id])
    expect(perform(s,{type:'assign',residentId:p.id,roomId}).ok).toBe(false)
    perform(s,{type:'assign',residentId:s.residents[0].id,roomId:null})
    expect(perform(s,{type:'assign',residentId:p.id,roomId}).ok).toBe(true)
    expect(entranceStatus(s).waitingArrivalIds).toEqual([])
  })
  it('相同报价只扣一次，三级升级不提供床位', () => {
    const s = createGame(1000)
    const beds = populationCap(s)
    const roomId = entranceStatus(s).roomId
    s.resources.credits = 1200
    for (const expectedLevel of [1,2]) {
      const cmd = {type:'upgrade' as const,roomId,expectedLevel}
      expect(entranceUpgradeQuote(s).canUpgrade).toBe(true)
      expect(perform(s,cmd).ok).toBe(true)
      expect(perform(s,cmd).ok).toBe(false)
    }
    expect(entranceStatus(s).guardCapacity).toBe(6)
    expect(s.resources.credits).toBe(0)
    expect(populationCap(s)).toBe(beds)
    expect(entranceUpgradeQuote(s).cost).toBeNull()
  })
})

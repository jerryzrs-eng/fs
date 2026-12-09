import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { RAID, RULES } from '../src/config/balance'
import type { Action, RaidReward, State } from '../src/core/types'
import { createSaveStore, decodeSave, encodeSave, SaveConflictError } from '../src/storage/save'
import { defeatResident, startInfestation } from '../src/systems/combat'
import { advance, capacity, createGame, emergencyRescueStatus, perform, populationCap, previewBatch, receiveItem } from '../src/systems/game'
import { makeResident } from '../src/systems/people'
import { startRaid } from '../src/systems/raids'

const start = 2 ** 40 + 731

function extinct(credits: number) {
  const s = createGame(start)
  while (s.residents.length < populationCap(s)) s.residents.push(makeResident(s))
  s.peakPopulation = s.residents.length
  for (const person of s.residents) defeatResident(s, person)
  for (const room of s.rooms) room.progress = 0
  s.resources.credits = credits
  return s
}

function reward(s: State, credits: number, item: RaidReward['item'] = null): Action {
  const raidId = 'a' + s.nextId++
  s.raidRewards.push({ raidId, credits, item })
  return { type: 'claimRaidReward', raidId }
}

function assertNoAid(s: State) {
  const residentId = s.residents[0].id
  const before = encodeSave(s)
  expect(emergencyRescueStatus(s, residentId).eligible).toBe(false)
  expect(perform(s, { type: 'emergencyRescue', residentId }).ok).toBe(false)
  expect(encodeSave(s)).toBe(before)
}

describe('schema 6 recovery and committed reward claims', () => {
  it('waits for an occupied 8-credit batch before using 83 + 8 to pay for one revival', () => {
    const s = extinct(83)
    const power = s.rooms.find(room => room.kind === 'power')!
    const residentId = s.residents[0].id
    power.progress = 1
    expect(s.residents).toHaveLength(8)
    expect(populationCap(s)).toBe(8)
    expect(previewBatch(s, ['power']).credits).toBe(8)
    expect(startRaid(s, 2).ok).toBe(true)
    for (let i = 0; i < 180 && !(s.raid?.phase === 'combat' && s.raid.roomId === power.id); i++)
      advance(s, s.lastTick + 1000)
    expect(s.raid).toMatchObject({ phase: 'combat', roomId: power.id })
    expect(previewBatch(s, ['power']).skipped).toContainEqual({ roomId: power.id, reason: 'incident' })
    assertNoAid(s)
    const occupied = encodeSave(s)
    expect(perform(s, { type: 'collectBatch', products: ['power'] }).ok).toBe(false)
    expect(perform(s, { type: 'collect', roomId: power.id }).ok).toBe(false)
    expect(perform(s, { type: 'revive', residentId }).ok).toBe(false)
    expect(encodeSave(s)).toBe(occupied)
    const beforeOffline = structuredClone(s.raid)
    advance(s, s.lastTick + 3 * 86400_000, true)
    expect(s.raid).toEqual(beforeOffline)
    assertNoAid(s)
    for (let i = 0; i < 300 && s.raid; i++) advance(s, s.lastTick + 1000)
    expect(s.raid).toBeNull()
    expect(s.raidRewards).toEqual([])
    expect(s.resources.credits).toBe(83)
    assertNoAid(s)
    expect(perform(s, { type: 'collect', roomId: power.id }).ok).toBe(true)
    expect(s.resources.credits).toBe(91)
    expect(perform(s, { type: 'collectBatch' }).ok).toBe(false)
    expect(perform(s, { type: 'revive', residentId }).ok).toBe(true)
    expect(s.resources.credits).toBe(1)
    expect(s.residents.filter(person => person.hp > 0)).toHaveLength(1)
    expect(perform(s, { type: 'revive', residentId }).ok).toBe(false)
    assertNoAid(s)
  })

  it('keeps persistent infestations blocked and grants aid when an active raid has no guaranteed income', () => {
    const s = extinct(83)
    const power = s.rooms.find(room => room.kind === 'power')!
    power.progress = 1
    expect(startInfestation(s, power, 'shaleMite', 1).ok).toBe(true)
    expect(startRaid(s, 2).ok).toBe(true)
    const before = encodeSave(s)
    expect(emergencyRescueStatus(s, s.residents[0].id).eligible).toBe(true)
    expect(encodeSave(s)).toBe(before)
    expect(perform(s, { type: 'emergencyRescue', residentId: s.residents[0].id }).ok).toBe(true)
    expect(s.resources.credits).toBe(0)
    expect(power.progress).toBe(1)
    expect(s.raidRewards).toEqual([])
  })

  it('uses confirmed pending credits at their realizable value and preserves a full-store item', () => {
    const s = extinct(55)
    const residentId = s.residents[0].id
    while (receiveItem(s, 'signalPistol').ok) { /* fill equipment storage */ }
    const claim = reward(s, 35, 'signalPistol')
    assertNoAid(s)
    expect(perform(s, claim).ok).toBe(true)
    expect(s.resources.credits).toBe(RULES.medical.reviveCost)
    expect(s.raidRewards).toEqual([{ raidId: s.raidRewards[0].raidId, credits: 0, item: 'signalPistol' }])
    expect(perform(s, claim).ok).toBe(false)
    expect(perform(s, { type: 'revive', residentId }).ok).toBe(true)
    const fresh = decodeSave(encodeSave(s))
    expect(fresh.resources.credits).toBe(0)
    expect(perform(fresh, { type: 'equipItem', residentId, itemId: fresh.items.find(item => !item.holderId)!.id }).ok).toBe(true)
    expect(perform(fresh, claim).ok).toBe(true)
    expect(perform(fresh, claim).ok).toBe(false)
    expect(fresh.raidRewards).toEqual([])
    expect(fresh.resources.credits).toBe(0)
  })

  it('an item-only reward cannot fund a revival; full credit and item storage preserve both components', () => {
    const s = extinct(0)
    while (receiveItem(s, 'signalPistol').ok) { /* fill equipment storage */ }
    const item = reward(s, 0, 'signalPistol')
    expect(perform(s, item).ok).toBe(false)
    expect(perform(s, { type: 'emergencyRescue', residentId: s.residents[0].id }).ok).toBe(true)
    const both = reward(s, RAID.credits, 'signalPistol')
    s.resources.credits = capacity(s).credits
    const before = encodeSave(s)
    expect(perform(s, both).ok).toBe(false)
    expect(encodeSave(s)).toBe(before)
  })

  it.each(['batch', 'reward', 'aid'] as const)('rolls back failed %s writes and commits at most one competing client', async kind => {
    const name = 'unified-economy-' + kind
    const first = createSaveStore(name)
    const second = createSaveStore(name)
    await first.loadGame()
    const s = kind === 'aid' ? extinct(17) : createGame(start)
    const action: Action = kind === 'batch' ? { type: 'collectBatch' }
      : kind === 'aid' ? { type: 'emergencyRescue', residentId: s.residents[0].id }
      : reward(s, RAID.credits)
    await first.saveGame(s)
    const competing = (await second.loadGame()).state!
    const candidate = structuredClone(s)
    expect(perform(candidate, action).ok).toBe(true)
    expect(perform(competing, action).ok).toBe(true)
    const originalPut = IDBObjectStore.prototype.put
    const failure = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, value, key) {
      if (key === 'current') throw new DOMException('injected full disk', 'QuotaExceededError')
      return originalPut.call(this, value, key)
    })
    try {
      await expect(first.saveGame(candidate)).rejects.toMatchObject({ name: 'QuotaExceededError' })
    } finally {
      failure.mockRestore()
    }
    expect((await first.loadGame()).state).toEqual(s)
    const writes = await Promise.allSettled([first.saveGame(candidate), second.saveGame(competing)])
    expect(writes.filter(write => write.status === 'fulfilled')).toHaveLength(1)
    const conflict = writes.find(write => write.status === 'rejected')
    expect(conflict?.reason).toBeInstanceOf(SaveConflictError)
    const loaded = (await first.loadGame()).state!
    expect(loaded).toEqual(candidate)
    const beforeRetry = encodeSave(loaded)
    expect(perform(loaded, action).ok).toBe(false)
    expect(encodeSave(loaded)).toBe(beforeRetry)
  })
})

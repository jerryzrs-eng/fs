import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { EXPLORATION, RULES } from '../src/config/balance'
import type { State } from '../src/core/types'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { advance, createGame, emergencyRescueStatus, perform, populationCap, shelterPresence } from '../src/systems/game'
import { makeResident } from '../src/systems/people'

it.each(['warning', 'breaching', 'combat', 'moving', 'resolved'])('migrates the fixed #38 %s save field for field', phase => {
  const raw = readFileSync(new URL('./fixtures/unified-v033/' + phase + '.json', import.meta.url), 'utf8')
  const original = JSON.parse(raw).state
  expect(original).toMatchObject({ version: 6, raid: { phase } })
  const s = decodeSave(raw)
  expect(s).toEqual({ ...original, version: 7, expeditions: [], expeditionDepartures: [] })
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

function stranded() {
  const s = createGame(2 ** 40 + 731)
  while (s.residents.length < populationCap(s)) s.residents.push(makeResident(s))
  s.peakPopulation = s.residents.length
  for (const room of s.rooms) room.progress = 0
  expect(perform(s, { type:'dispatchExpedition', residentId:s.residents[0].id, kits:0, durationSeconds:3600 }).ok).toBe(true)
  for (const p of s.residents.slice(1)) {
    p.hp = 0
    p.roomId = null
    p.awaitingAssignment = false
  }
  s.resources.credits = 0
  return s
}

type Scenario = { name: string; bytes: string; residentId: string; eligible: boolean }
function recoveryCases() {
  const cases: Scenario[] = []
  const add = (name: string, state: State, residentId: string, eligible: boolean) =>
    cases.push({ name, bytes: encodeSave(state), residentId, eligible })
  const s = stranded(), p = s.residents[0], id = s.residents[1].id, trip = s.expeditions[0]
  add('基地阵亡但存活者正在探索', s, id, false)
  advance(s, s.lastTick + 6000, true)
  perform(s, { type:'recallExpedition', tripId:trip.id })
  add('存活者返程', s, id, false)
  advance(s, s.lastTick + 3000, true)
  add('存活者已归队仍有行囊', s, id, false)
  p.hp = 0
  add('全灭满床没有现金', s, id, true)
  trip.credits = 8
  trip.loot = ['signalPistol']
  s.resources.credits = 82
  add('满仓仍可领券常规复活', s, id, false)
  s.resources.credits = 75
  s.raidRewards.push({ raidId:'a' + s.nextId++, credits:7, item:'workGloves' })
  add('两份战果凑齐复活费用', s, id, false)
  s.resources.credits = trip.credits = s.raidRewards[0].credits = 0
  add('满仓的两份纯装备不能折现', s, id, true)
  trip.credits = 3
  add('先领三券再按实际余额救援', s, id, false)
  perform(s, { type:'claimExpedition', tripId:trip.id })
  add('三券已到账且无常规恢复路径', s, id, true)
  const body = stranded(), dead = body.residents[0], recovery = body.expeditions[0]
  dead.hp = 0
  recovery.phase = 'dead'
  recovery.remainingSeconds = 0
  add('遗体尚在野外', body, dead.id, false)
  add('家中的另一名死者可获救', body, body.residents[1].id, true)
  perform(body, { type:'recoverExpedition', tripId:recovery.id })
  add('遗体接回途中', body, dead.id, false)
  advance(body, body.lastTick + EXPLORATION.recoverySeconds * 1000, true)
  add('遗体已接回', body, dead.id, true)
  return cases
}

const cases = recoveryCases()
it.each(cases)('正式报价与救援指令 · $name', ({ bytes, residentId, eligible }) => {
  const state = decodeSave(bytes)
  const quote = emergencyRescueStatus(state, residentId)
  expect(quote).toMatchObject({ eligible, cost: state.resources.credits })
  expect(encodeSave(state)).toBe(bytes)
  expect(perform(state, {type:'emergencyRescue', residentId}).ok).toBe(eligible)
  if (!eligible) expect(encodeSave(state)).toBe(bytes)
  else {
    expect(state.resources.credits).toBe(0)
    expect(shelterPresence(state)).toMatchObject({ livingHome: 1, livingAway: 0 })
    expect(perform(state, {type:'emergencyRescue', residentId}).ok).toBe(false)
  }
})

it('redeems both cash components once, retains both items and performs an ordinary revival at full storage', () => {
  const scenario = cases.find(c => c.name === '两份战果凑齐复活费用')!
  const s = decodeSave(scenario.bytes), tripId = s.expeditions[0].id, raidId = s.raidRewards[0].raidId
  const claim = perform(s, {type:'claimExpedition', tripId})
  expect(claim.expeditionReceipt).toEqual({ tripId, residentId:s.residents[0].id, credits:8, kits:0, items:[],
    remaining:{credits:0,kits:0,loot:['signalPistol']} })
  expect(perform(s, {type:'claimExpedition', tripId}).ok).toBe(false)
  expect(perform(s, {type:'claimRaidReward', raidId}).ok).toBe(true)
  expect(perform(s, {type:'claimRaidReward', raidId}).ok).toBe(false)
  expect(s.raidRewards).toEqual([{ raidId, credits:0, item:'workGloves' }])
  expect(s.resources.credits).toBe(RULES.medical.reviveCost)
  expect(perform(s, {type:'revive', residentId:scenario.residentId}).ok).toBe(true)
  expect(s.resources.credits).toBe(0)
  expect(decodeSave(encodeSave(s))).toEqual(s)
})

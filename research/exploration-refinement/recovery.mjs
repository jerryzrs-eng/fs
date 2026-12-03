// Candidate integration adapter for the upstream normal-route search; never shipped in either PWA.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import * as g from './.cache/candidate.mjs'
import * as old from './.cache/baseline.mjs'
import { rescueQuote } from './.cache/unified-rescue.mjs'

export function proposedQuote(state, id) {
  const target = state.residents.find((p) => p.id === id)
  const away = (t) => t.phase !== 'arrived'
  const trip = state.expeditions.find((t) => t.residentId === id && away(t))
  const reject = (reason) => ({ eligible: false, reason, cost: state.resources.credits })
  if (!target || target.hp > 0 || (target.adultAt !== null && target.adultAt > state.lastTick))
    return reject('仅能救援已故的成年居民')
  if (trip) return reject(trip.phase === 'dead' ? '请先接回外勤遗体' : '等待遗体抵达前哨')
  if (state.residents.some((p) => p.hp > 0)) return reject('仍有存活居民，包含外勤及返程者')
  const future = structuredClone(state)
  let collected = 0
  for (const t of [...future.expeditions])
    if (t.phase === 'arrived' && t.credits) {
      const before = future.resources.credits
      g.perform(future, { type: 'claimExpedition', tripId: t.id })
      collected += future.resources.credits - before
    }
  for (const reward of [...future.raidRewards])
    if (reward.credits) {
      const before = future.resources.credits
      g.perform(future, { type: 'claimRaidReward', raidId: reward.raidId })
      collected += future.resources.credits - before
    }
  const ordinary = rescueQuote(future, id, g.perform)
  if (collected)
    return reject('请先领取可兑现的 ' + collected + ' 券。' + (ordinary.reason ?? '届时按完整钱包重新报价'))
  return ordinary
}
function make() {
  const s = g.createGame(2 ** 40 + 731)
  while (s.residents.length < g.populationCap(s)) s.residents.push(g.makeResident(s))
  s.peakPopulation = s.residents.length
  for (const r of s.rooms) r.progress = 0
  assert.ok(
    g.perform(s, {
      type: 'dispatchExpedition',
      residentId: s.residents[0].id,
      kits: 0,
      durationSeconds: 3600,
    }).ok
  )
  for (const p of s.residents.slice(1)) {
    p.hp = 0
    p.roomId = null
    p.awaitingAssignment = false
  }
  s.resources.credits = 0
  return s
}
const results = []
function check(name, s, id, eligible) {
  const serialized = g.encodeSave(s),
    loaded = g.decodeSave(serialized)
  // The original PR37 binary can still read every candidate fixture and vice versa.
  assert.equal(old.encodeSave(old.decodeSave(serialized)), serialized)
  const raw = rescueQuote(loaded, id, g.perform),
    proposed = proposedQuote(loaded, id)
  assert.equal(g.encodeSave(loaded), serialized)
  assert.equal(proposed.eligible, eligible, name + ' ' + JSON.stringify(proposed))
  results.push({ name, upstream: raw, proposed, credits: s.resources.credits })
}
const s = make(),
  t = s.expeditions[0],
  p = s.residents[0],
  id = s.residents[1].id
check('基地阵亡，仍在探索', s, id, false)
g.advance(s, s.lastTick + 6000, true)
assert.ok(g.perform(s, { type: 'recallExpedition', tripId: t.id }).ok)
check('存活者返程', s, id, false)
g.advance(s, s.lastTick + 3000, true)
check('存活者归队但未领包', s, id, false)
p.hp = 0
check('全灭满床且无可兑现的钱', s, id, true)
t.credits = 8
t.loot = ['signalPistol']
s.resources.credits = 82
check('满仓仍可单领券支付复活', s, id, false)
s.resources.credits = 75
s.raidRewards.push({ raidId: 'raid-audit', credits: 7, item: 'workGloves' })
check('外勤和外袭现金合起来可复活', s, id, false)
s.resources.credits = 0
t.credits = 0
s.raidRewards[0].credits = 0
check('满仓两份纯装备不能折现', s, id, true)
t.credits = 3
check('可领三券不足以复活，先清点再按完整钱包救援', s, id, false)
assert.ok(g.perform(s, { type: 'claimExpedition', tripId: t.id }).ok)
check('三券实际入账后，仍无普通恢复路径', s, id, true)
assert.equal(proposedQuote(s, id).cost, 3)
const body = make(),
  traveler = body.residents[0],
  trip = body.expeditions[0]
traveler.hp = 0
trip.phase = 'dead'
trip.remainingSeconds = 0
check('外勤遗体不能在基地直接救援', body, traveler.id, false)
check('另一名在家死者可以救援', body, id, true)
g.perform(body, { type: 'recoverExpedition', tripId: trip.id })
check('遗体接回在途', body, traveler.id, false)
g.advance(body, body.lastTick + g.EXPLORATION.recoverySeconds * 1000, true)
check('遗体抵达后允许首人救援', body, traveler.id, true)
writeFileSync(new URL('results/recovery.json', import.meta.url), JSON.stringify(results, null, 2) + '\n')
console.log(results.length, 'cross-version rescue cases')

import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import 'fake-indexeddb/auto'
const g = await import(
  process.argv[2]
    ? pathToFileURL(resolve(process.argv[2])).href
    : './.cache/model.mjs'
)
const report = []
async function check(name, fn) {
  await fn()
  report.push(name)
}
function extinct(cash = 0) {
  const s = g.createGame(2 ** 40 + 731)
  while (s.residents.length < g.populationCap(s))
    s.residents.push(g.makeResident(s))
  s.peakPopulation = s.residents.length
  for (const p of s.residents) g.defeatResident(s, p)
  for (const r of s.rooms) r.progress = 0
  s.resources.credits = cash
  return s
}
function reward(s, credits, item = null) {
  const raidId = 'a' + s.nextId++
  s.raidRewards.push({ raidId, credits, item })
  return { type: 'claimRaidReward', raidId }
}
await check('v5 → v6 迁移', () => {
  const s = g.decodeSave(
    readFileSync('../../tests/fixtures/saves/survival-v5.json', 'utf8'),
  )
  assert.equal(s.version, 6)
  assert.equal(s.raid, null)
  assert.deepEqual(s.raidRewards, [])
  assert.equal(s.raidCooldown, 600)
  assert.deepEqual(g.decodeSave(g.encodeSave(s)), s)
})
await check('全灭满床 55+35 可常规复活，禁止首人救援', () => {
  const s = extinct(55),
    p = s.residents[0],
    claim = reward(s, 35)
  const before = g.encodeSave(s)
  assert.equal(g.emergencyRescueStatus(s, p.id).eligible, false)
  assert.equal(
    g.perform(s, { type: 'emergencyRescue', residentId: p.id }).ok,
    false,
  )
  assert.equal(before, g.encodeSave(s))
  assert.ok(g.perform(s, claim).ok)
  assert.ok(g.perform(s, { type: 'revive', residentId: p.id }).ok)
  assert.equal(s.resources.credits, 0)
})
await check('全灭、满装备仓、仅有待领装备仍可救回首人', () => {
  const s = extinct(),
    p = s.residents[0]
  const claim = reward(s, 0, 'signalPistol')
  while (g.receiveItem(s, 'signalPistol').ok) {}
  assert.equal(g.perform(s, claim).ok, false)
  assert.ok(g.emergencyRescueStatus(s, p.id).eligible)
  assert.ok(g.perform(s, { type: 'emergencyRescue', residentId: p.id }).ok)
  assert.equal(s.raidRewards.length, 1)
  assert.equal(s.residents.filter((p) => p.hp > 0).length, 1)
})
await check('战果现金可独立领取，满仓余件保存并仅兑现一次', () => {
  const s = g.createGame(10000)
  while (g.receiveItem(s, 'signalPistol').ok) {}
  const claim = reward(s, 35, 'signalPistol'),
    cash = s.resources.credits
  assert.ok(g.perform(s, claim).ok)
  assert.equal(s.resources.credits, cash + 35)
  assert.equal(g.perform(s, claim).ok, false)
  const restored = g.decodeSave(g.encodeSave(s)),
    item = restored.items.find((i) => !i.holderId)
  assert.ok(
    g.perform(restored, {
      type: 'equipItem',
      itemId: item.id,
      residentId: restored.residents[0].id,
    }).ok,
  )
  assert.ok(g.perform(restored, claim).ok)
  assert.equal(g.perform(restored, claim).ok, false)
  assert.equal(restored.raidRewards.length, 0)
  assert.equal(restored.resources.credits, cash + 35)
})
await check('满券且满装备仓保留双奖励', () => {
  const s = g.createGame(10000)
  while (g.receiveItem(s, 'signalPistol').ok) {}
  s.resources.credits = g.capacity(s).credits
  const claim = reward(s, 35, 'signalPistol')
  const before = g.encodeSave(s)
  assert.equal(g.perform(s, claim).ok, false)
  assert.equal(before, g.encodeSave(s))
})
await check('预览后敌群进入生产房间，执行与单领均拒绝，批次保留', () => {
  const s = g.createGame(10000)
  for (const p of s.residents)
    assert.ok(
      g.perform(s, { type: 'assign', roomId: null, residentId: p.id }).ok,
    )
  assert.ok(g.startRaid(s, 2).ok)
  const power = s.rooms.find((r) => r.kind === 'power')
  power.progress = 1
  assert.ok(g.previewBatch(s).rooms.some((r) => r.roomId === power.id))
  for (
    let t = 0;
    t < 240 && !(s.raid.phase === 'combat' && s.raid.roomId === power.id);
    t++
  )
    g.stepRaid(s)
  assert.equal(s.raid.roomId, power.id)
  assert.equal(s.raid.phase, 'combat')
  assert.ok(
    g
      .previewBatch(s)
      .skipped.some((r) => r.roomId === power.id && r.reason === 'incident'),
  )
  assert.equal(
    g.perform(s, { type: 'collectBatch', products: ['power'] }).ok,
    false,
  )
  assert.equal(g.perform(s, { type: 'collect', roomId: power.id }).ok, false)
  assert.equal(power.progress, 1)
})
await check('预警、破门、交战、转移各阶段跨日离线冻结', () => {
  for (const phase of ['warning', 'breaching', 'combat', 'moving']) {
    const s = g.createGame(10000)
    for (const p of s.residents)
      g.perform(s, { type: 'assign', residentId: p.id, roomId: null })
    assert.ok(g.startRaid(s, 2).ok)
    for (let i = 0; s.raid.phase !== phase && i < 150; i++) g.stepRaid(s)
    assert.equal(s.raid.phase, phase)
    const before = structuredClone(s.raid),
      cooldown = s.raidCooldown
    g.advance(s, s.lastTick + 3 * 864e5, true)
    assert.deepEqual(s.raid, before)
    assert.equal(s.raidCooldown, cooldown)
  }
})
await check('领奖写盘失败回滚、两客户端 CAS 与重试', async () => {
  const first = g.createSaveStore('defense-acceptance'),
    second = g.createSaveStore('defense-acceptance')
  await first.loadGame()
  const s = g.createGame(10000),
    claim = reward(s, 35)
  await first.saveGame(s)
  const competing = (await second.loadGame()).state
  const next = structuredClone(s)
  assert.ok(g.perform(next, claim).ok)
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (value, key) {
    if (key === 'current') throw new DOMException('full', 'QuotaExceededError')
    return put.call(this, value, key)
  }
  try {
    await assert.rejects(first.saveGame(next), { name: 'QuotaExceededError' })
  } finally {
    IDBObjectStore.prototype.put = put
  }
  assert.deepEqual((await first.loadGame()).state, s)
  await first.saveGame(next)
  assert.ok(g.perform(competing, claim).ok)
  await assert.rejects(second.saveGame(competing), {
    name: 'SaveConflictError',
  })
  const fresh = (await second.loadGame()).state
  assert.deepEqual(fresh, next)
  assert.equal(g.perform(fresh, claim).ok, false)
})
await check('暂时占房：83 券加已完成电站批次可常规复活', () => {
  const s = extinct(83),
    power = s.rooms.find((r) => r.kind === 'power')
  power.progress = 1
  assert.ok(g.startRaid(s, 2).ok)
  for (
    let i = 0;
    i < 180 && !(s.raid.phase === 'combat' && s.raid.roomId === power.id);
    i++
  )
    g.advance(s, s.lastTick + 1000)
  assert.equal(s.raid.roomId, power.id)
  const early = g.emergencyRescueStatus(s, s.residents[0].id).eligible
  for (let i = 0; i < 300 && s.raid; i++) g.advance(s, s.lastTick + 1000)
  assert.ok(g.perform(s, { type: 'collect', roomId: power.id }).ok)
  assert.equal(s.resources.credits, 91)
  assert.ok(g.perform(s, { type: 'revive', residentId: s.residents[0].id }).ok)
  if (process.argv[2])
    assert.equal(early, false, '必须等可领取的电站解除暂时封锁')
  else {
    assert.equal(early, true)
    report.push('已复现偏差：隔离组合提前允许救援；统一集成验收要求拒绝')
  }
})
console.log(report)
writeFileSync(
  process.argv[3] ?? 'results/checks.json',
  JSON.stringify(report, null, 2) + '\n',
)

import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import * as g from './.cache/model.mjs'
import { Audit } from './.cache/audit.mjs'
import { fixture, give } from './.cache/fixture.mjs'
import { reward, scenarios, seeds } from './design.mjs'
const zero = () => ({ food: 0, power: 0, water: 0, kits: 0 })
export function campaign(c, seed, days = 90, memo = true, inspect) {
  const chance = g.RAID.chance
  if (c.peace) g.RAID.chance = 0
  const audit = new Audit(g, { care: 'armed' })
  const metrics = {
    online: 0,
    awards: 0,
    claimActions: 0,
    awardItems: 0,
    productionPay: 0,
    tiny: 0,
    tinyPay: 0,
    batches: 0,
    received: zero(),
    used: 0,
    revived: 0,
    reviveCost: 0,
    upgradeSpend: 0,
    clinicSpend: 0,
    kitOutput: 0,
    guardSeconds: 0,
    activeSeconds: 0,
    actions: 0,
    failed: 0,
  }
  const raids = [],
    points = [],
    roster = new Set()
  let current = null,
    door,
    initialCash = 0
  globalThis.payRule = (a, o, p) => reward(c.mode, a, o, p)
  globalThis.tier = c.tier
  globalThis.raidTick = (s, off) => {
    if (off) return
    ++metrics.online
    metrics.guardSeconds += g.staff(s, door).length
    const r = s.raid
    if (!r) return
    if (current?.id !== r.id) {
      current = {
        id: r.id,
        online: metrics.online,
        wall: s.lastTick - s.started,
        pop: s.residents.length,
        count: r.enemies.length,
        guards: g.staff(s, door).length,
        gate: door.level,
        hp: g.staff(s, door).map((p) => p.hp),
        breach: null,
        overlap: false,
        visited: 1,
        end: null,
      }
      raids.push(current)
    }
    if (r.phase !== 'resolved') metrics.activeSeconds++
    if (s.incidents.length) current.overlap = true
    if (r.phase === 'combat' && current.breach === null)
      current.breach = metrics.online - current.online
    current.visited = Math.max(current.visited, r.visited.length)
    if (r.phase === 'resolved' && current.end === null)
      Object.assign(current, {
        end: metrics.online,
        outcome: r.outcome,
        deaths: r.deadIds.length,
      })
  }
  globalThis.study = {
    fresh() {
      const s = c.n === 6 ? g.createGame(2 ** 40 + seed) : fixture(c.n, true)
      if (c.n !== 6) {
        s.seed = seed
        s.resources.credits = 1470
        s.medical.kits = c.kits
        give(s, s.residents.at(-1), 'workGloves')
        for (const p of s.residents.slice(0, 2)) give(s, p, c.weapon)
      }
      door = s.rooms.find((r) => r.kind === 'entrance')
      initialCash = s.resources.credits
      for (const p of s.residents.slice(0, c.guards)) roster.add(p.id)
      return s
    },
    allow(a, s) {
      if (c.n !== 6 && ['startPair', 'giveBirth', 'recruit'].includes(a.type))
        return false
      return !(
        a.type === 'assign' &&
        roster.has(a.residentId) &&
        a.roomId !== door.id &&
        !globalThis.responding
      )
    },
    held(s) {
      return new Set([
        ...roster,
        ...s.residents
          .filter(
            (p) =>
              s.incidents.some((i) => i.roomId === p.roomId) ||
              (s.raid?.phase === 'combat' && p.roomId === s.raid.roomId),
          )
          .map((p) => p.id),
      ])
    },
    ready: (s) => g.previewBatch(s).rooms.length > 0,
    window(s, act, second) {
      const q = g.entranceUpgradeQuote(s)
      if (door.level < c.level && q.canUpgrade)
        act(
          { type: 'upgrade', roomId: door.id, expectedLevel: door.level },
          '升级入口',
        )
      for (const r of [...s.raidRewards])
        if (
          r.credits ||
          (r.item && g.itemStorage(s).used < g.itemStorage(s).capacity)
        )
          act({ type: 'claimRaidReward', raidId: r.raidId }, '领取战果')
      const raid = s.raid
      const target = raid?.phase === 'combat' ? raid.roomId : door.id
      for (const p of s.residents.filter(
        (p) => roster.has(p.id) && p.hp > 0 && !p.pregnancy,
      )) {
        if (
          p.roomId !== door.id &&
          g.staff(s, door).length < g.workerCap(door) &&
          (!raid || target === door.id)
        )
          act({ type: 'assign', roomId: door.id, residentId: p.id }, '常备驻防')
      }
      if (
        raid &&
        raid.phase !== 'resolved' &&
        current &&
        metrics.online - current.online >= c.delay
      ) {
        const room = s.rooms.find((r) => r.id === target)
        const defenders = s.residents
          .filter(
            (p) =>
              p.hp > 0 &&
              !p.pregnancy &&
              p.adultAt === null &&
              p.roomId !== target &&
              !s.incidents.some((i) => i.roomId === p.roomId),
          )
          .sort(
            (a, b) =>
              g.weaponDamage(s, b.id).max - g.weaponDamage(s, a.id).max ||
              b.hp - a.hp,
          )
        globalThis.responding = true
        for (const p of defenders.slice(
          0,
          Math.max(0, g.workerCap(room) - g.staff(s, room).length),
        ))
          act({ type: 'assign', residentId: p.id, roomId: target }, '外袭增援')
        globalThis.responding = false
      } else if (!raid) {
        for (const p of g.staff(s, door))
          if (!roster.has(p.id))
            act({ type: 'assign', residentId: p.id, roomId: null }, '战后解岗')
      }
      audit.defend(s, act, second)
    },
    action(s, a, r, before, items, kitStock) {
      metrics.actions++
      if (!r.ok) {
        metrics.failed++
        return
      }
      const delta = s.resources.credits - before.credits
      if (a.type === 'claimRaidReward') {
        metrics.awards += delta
        metrics.claimActions++
        metrics.awardItems += s.items.length - items
      }
      if (a.type === 'upgrade' && a.roomId === door.id)
        metrics.upgradeSpend -= delta
      if (a.type === 'build' && a.kind === 'medbay')
        metrics.clinicSpend -= delta
      if (a.type === 'revive') {
        metrics.revived++
        metrics.reviveCost -= delta
      }
      if (a.type === 'heal') metrics.used++
      if (a.type === 'collect' && !r.batch) {
        metrics.productionPay += delta
        metrics.kitOutput += s.medical.kits - kitStock
      }
      if (r.batch)
        for (const b of r.batch.rooms) {
          metrics.productionPay += b.credits
          metrics.received[b.product] += b.amount
          metrics.batches++
          if (b.product === 'kits') metrics.kitOutput += b.amount
          if (b.amount < 1) {
            metrics.tiny++
            metrics.tinyPay += b.credits
          }
        }
    },
    day(s, d, ledger) {
      if (![1, 7, 30, 90, days].includes(d)) return
      const income = ledger.cashIn.credits,
        spent = ledger.spend.credits
      assert.equal(s.resources.credits, initialCash + income - spent)
      points.push(
        structuredClone({
          ...metrics,
          day: d,
          pop: s.residents.length,
          living: s.residents.filter((p) => p.hp > 0).length,
          level: door.level,
          stock: s.resources,
          kits: s.medical.kits,
          visits: ledger.visits,
          income,
          spent,
          short: ledger.shortSeconds,
          starts: raids.length,
          wins: raids.filter((r) => r.outcome === 'repelled').length,
          escaped: raids.filter((r) => r.outcome === 'escaped').length,
        }),
      )
    },
  }
  try {
    const run = g.simulate(
      {
        rhythm: c.rhythm,
        days,
        seed,
        minutes: 2,
        clicks: 10,
        goal: 'balanced',
        logins: 0,
        factors: {},
      },
      undefined,
      memo,
      (s) => {
        const persisted = g.decodeSave(g.encodeSave(s))
        inspect?.(persisted)
      },
    )
    return { c, seed, points, raids, counts: run.counts, costs: run.costs }
  } finally {
    g.RAID.chance = chance
    delete globalThis.raidTick
    delete globalThis.study
    delete globalThis.payRule
    delete globalThis.tier
  }
}
if (process.argv[1]?.endsWith('campaign.mjs')) {
  const [index, seed, days] = process.argv.slice(2).map(Number)
  const c = scenarios()[index]
  assert.ok(c && seeds.includes(seed))
  mkdirSync('.cache/runs', { recursive: true })
  writeFileSync(
    '.cache/runs/' + index + '-' + seed + '.json',
    JSON.stringify(campaign(c, seed, days || 90)),
  )
}

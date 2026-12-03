// Paired fixed-population campaigns. Every action after initialization goes through perform.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as g from './.cache/candidate.mjs'
import { fixture, build, give, visits } from './.cache/candidate-fixtures.mjs'
const profiles = []
for (const n of [10, 32])
  for (const rhythm of ['low', 'high'])
    for (const kitPolicy of ['basic', 'trained'])
      profiles.push({ n, rhythm, kitPolicy, clinic: true, role: 'idle' })
for (const extra of [
  { n: 10, rhythm: 'high', role: 'generator' },
  { n: 6, rhythm: 'low', role: 'idle' },
  { n: 6, rhythm: 'low', role: 'generator' },
  { n: 10, rhythm: 'high', role: 'idle', clinic: false },
  { n: 32, rhythm: 'high', role: 'idle', underpowered: true },
])
  profiles.push({ kitPolicy: 'basic', clinic: extra.n >= 10, ...extra })
const rotate = process.argv[4] === 'rotation'
if (rotate) {
  profiles.length = 0
  profiles.push({ n: 32, rhythm: 'high', kitPolicy: 'trained', clinic: true, role: 'idle', rotation: true })
}
const modes = ['none', 'occasional', 'active']
const seeds = [731, 7331, 41819, 6073, 91909, 10657]
function campaign(spec, mode, seed) {
  const { n, rhythm, kitPolicy, clinic, role } = spec
  let s = fixture(n, clinic)
  s.resources.credits = 500000
  if (n >= 8) build(s, 'storageRoom')
  const start = s.started
  if (n === 32 && !spec.underpowered) {
    build(s, 'power')
    for (const r of [...s.rooms].filter((r) => ['power', 'diner', 'water'].includes(r.kind)))
      assert.ok(g.perform(s, { type: 'upgrade', roomId: r.id }).ok)
    for (const p of s.residents.slice(4, 6)) give(s, p, 'arcCarbine')
  }
  s.resources.credits = 1470
  const generator = s.rooms.find((r) => r.kind === 'power')
  const roles = ['power', 'diner', 'water', ...(clinic ? ['medbay'] : []), 'entrance', 'entrance']
  for (const [i, kind] of roles.entries())
    assert.ok(
      g.perform(s, {
        type: 'assign',
        residentId: s.residents[i].id,
        roomId: s.rooms.find((r) => r.kind === kind).id,
      }).ok
    )
  const scout = role === 'generator' ? s.residents[0] : s.residents.at(-1)
  // Six-person station keeps one scout free instead of staffing the second guard post.
  if (role === 'idle') assert.ok(g.perform(s, { type: 'assign', residentId: scout.id, roomId: null }).ok)
  const scouts = spec.rotation ? s.residents.slice(-3) : [scout]
  for (const traveler of scouts)
    if (kitPolicy === 'trained') {
      traveler.level = 12
      for (const stat of 'SPECIAL') traveler.stats[stat] = 8
      traveler.hp = g.maxHP(traveler)
      if (spec.rotation) give(s, traveler, 'arcCarbine')
    }
  // Additional station staff cover consumption in the larger fixture. The first
  // generator always has one designated worker, paired with the idle-scout arm.
  const standby = s.residents.filter((p) => !p.roomId && !scouts.includes(p))
  for (const room of s.rooms.filter(
    (r) =>
      ['diner', 'water', 'medbay'].includes(r.kind) || (n === 32 && !spec.underpowered && r.kind === 'power')
  )) {
    while (standby.length && g.staff(s, room).length < g.workerCap(room)) {
      const person = standby.shift()
      assert.ok(g.perform(s, { type: 'assign', residentId: person.id, roomId: room.id }).ok)
    }
  }
  const posts = new Map(s.residents.filter((p) => p.roomId).map((p) => [p.id, p.roomId]))
  const scoutId = scout.id
  s.seed = seed
  s = g.decodeSave(g.encodeSave(s))
  const opening = s.resources.credits,
    points = []
  const L = {
    prod: 0,
    power: 0,
    food: 0,
    water: 0,
    medMade: 0,
    homeKits: 0,
    fieldKits: 0,
    starts: 0,
    fees: 0,
    gross: 0,
    raidCash: 0,
    revive: 0,
    orders: 0,
    orderCash: 0,
    loot: 0,
    usedLootValue: 0,
    blocked: 0,
    deadTrips: 0,
    visits: 0,
    shortVisits: 0,
    deficitPowerVisits: 0,
    homeRevives: 0,
    fieldRevive: 0,
  }
  const accounted = new Set(),
    bagIds = new Set(),
    fieldDead = new Set()
  let lastSent = -1
  const act = (a, budget) => {
    if (!budget.left) return false
    budget.left--
    const cash = s.resources.credits,
      kits = s.medical.kits,
      len = s.items.length
    const resource =
      a.type === 'collect' && g.ROOM_TYPES[s.rooms.find((r) => r.id === a.roomId).kind].resource
    const stock = resource ? s.resources[resource] : 0
    const result = g.perform(s, a)
    if (!result.ok) {
      if (a.type === 'claimExpedition') L.blocked++
      return false
    }
    const diff = s.resources.credits - cash
    switch (a.type) {
      case 'collect':
        L.prod += diff
        if (resource) L[resource] += s.resources[resource] - stock
        else L.medMade += s.medical.kits - kits
        break
      case 'dispatchExpedition':
        L.starts++
        L.fees -= diff
        break
      case 'revive':
        L.revive -= diff
        L.homeRevives++
        if (fieldDead.delete(a.residentId)) L.fieldRevive -= diff
        break
      case 'heal':
        L.homeKits++
        break
      case 'claimExpedition':
        L.gross += diff
        for (const item of s.items.slice(len)) {
          bagIds.add(item.id)
          L.loot++
        }
        break
      case 'claimRaidReward':
        L.raidCash += diff
        break
      case 'orderItem':
        L.orders++
        L.orderCash -= diff
        break
    }
    return true
  }
  // Fixed shopping list in all three exploration arms. Award credit only for an actual fit.
  const wants = [scoutId, ...s.residents.filter((p) => p.id !== scoutId).map((p) => p.id)].slice(
    0,
    Math.min(8, n)
  )
  const catalog = kitPolicy === 'trained' ? ['arcCarbine', 'surveyCoat'] : ['signalPistol', 'workGloves']
  function window(day, budget, mayDispatch) {
    for (const trip of [...s.expeditions]) {
      if (trip.phase === 'dead' && !accounted.has(trip.id)) {
        accounted.add(trip.id)
        fieldDead.add(trip.residentId)
        L.deadTrips++
      }
      if (trip.phase === 'dead') act({ type: 'recoverExpedition', tripId: trip.id }, budget)
      if (trip.phase === 'arrived') {
        const quote = g.expeditionStatus(s, trip.id).intake
        if (quote.blocked) L.blocked++
        else act({ type: 'claimExpedition', tripId: trip.id }, budget)
      }
    }
    // In the rotating-scout stress arm, use surplus items to clear warehouse slots.
    // Such wear creates room but earns no avoided-order value.
    if (spec.rotation && g.itemStorage(s).used === g.itemStorage(s).capacity) {
      for (const item of s.items.filter((i) => i.holderId === null)) {
        const holder = s.residents.find((p) => !g.equipItemReason(s, p.id, item.id))
        if (holder && act({ type: 'equipItem', residentId: holder.id, itemId: item.id }, budget))
          bagIds.delete(item.id)
        if (!budget.left) break
      }
    }
    if (mayDispatch && mode !== 'none' && (mode === 'active' || (day % 7 === 0 && lastSent !== day))) {
      for (const traveler of scouts) {
        const kits = spec.rotation ? 0 : Math.min(2, s.medical.kits)
        if (
          !g.dispatchQuote(s, traveler.id, 7200, kits).reason &&
          act({ type: 'dispatchExpedition', residentId: traveler.id, durationSeconds: 7200, kits }, budget)
        ) {
          lastSent = day
          if (mode === 'occasional') break
        }
      }
    }
    for (const reward of [...s.raidRewards])
      if (reward.credits || g.itemStorage(s).used < g.itemStorage(s).capacity)
        act({ type: 'claimRaidReward', raidId: reward.raidId }, budget)
    for (const r of s.rooms) {
      if (r.progress < 1) continue
      const res = g.ROOM_TYPES[r.kind].resource
      if (
        res
          ? s.resources[res] >= g.capacity(s)[res]
          : r.kind !== 'medbay' || s.medical.kits >= g.medicalStorage(s).capacity
      )
        continue
      act({ type: 'collect', roomId: r.id }, budget)
    }
    for (const p of s.residents) {
      if (s.expeditions.some((t) => t.residentId === p.id && t.phase !== 'arrived')) continue
      if (!p.hp && s.resources.credits >= g.RULES.medical.reviveCost)
        act({ type: 'revive', residentId: p.id }, budget)
      if (p.hp > 0 && p.hp < g.maxHP(p) * 0.55 && s.medical.kits)
        act({ type: 'heal', residentId: p.id }, budget)
    }
    // Reassign all recovered workers, including in the no-expedition control.
    // Reinforce persistent indoor incidents before returning to normal posts.
    const mobile = s.residents.filter(
      (p) =>
        p.hp > 0 &&
        !p.pregnancy &&
        p.adultAt === null &&
        !s.expeditions.some((t) => t.residentId === p.id && t.phase !== 'arrived')
    )
    for (const inc of s.incidents) {
      const room = s.rooms.find((r) => r.id === inc.roomId)
      if (!room || g.staff(s, room).length >= g.workerCap(room)) continue
      const helper = mobile.find(
        (p) =>
          p.roomId !== room.id &&
          !s.incidents.some((i) => i.roomId === p.roomId) &&
          (!p.roomId || p.roomId === s.rooms.find((r) => r.kind === 'entrance').id)
      )
      if (helper) act({ type: 'assign', residentId: helper.id, roomId: room.id }, budget)
    }
    for (const p of mobile) {
      const post = posts.get(p.id) ?? null
      if (
        p.roomId !== post &&
        !s.incidents.some((i) => i.roomId === p.roomId) &&
        (!post ||
          g.staff(
            s,
            s.rooms.find((r) => r.id === post)
          ).length < g.workerCap(s.rooms.find((r) => r.id === post)))
      )
        act({ type: 'assign', residentId: p.id, roomId: post }, budget)
    }
    for (const [i, id] of wants.entries())
      for (const [j, kind] of catalog.entries()) {
        // Stagger planned purchases; an unneeded duplicate has no substitution value.
        if (
          day + 1 < i * 7 + j * 3 + 1 ||
          s.items.some((v) => v.holderId === id && g.ITEM_TYPES[v.kind].slot === g.ITEM_TYPES[kind].slot) ||
          s.expeditions.some((t) => t.residentId === id && t.phase !== 'arrived')
        )
          continue
        let item = s.items.find((v) => v.kind === kind && !v.holderId)
        if (!item && !g.orderItemReason(s, kind) && act({ type: 'orderItem', kind }, budget))
          item = s.items.at(-1)
        if (!item) continue
        const found = bagIds.has(item.id)
        // A six-person outpost with no warehouse cannot save a legal order.
        const replaceable =
          found && !g.orderItemReason({ ...s, items: s.items.filter((i) => i.id !== item.id) }, kind)
        if (act({ type: 'equipItem', residentId: id, itemId: item.id }, budget) && found) {
          bagIds.delete(item.id)
          if (replaceable) L.usedLootValue += g.ITEM_TYPES[kind].price
        }
      }
  }
  function tick(at, offline) {
    const med = s.expeditions.reduce((a, t) => a + t.kits, 0)
    g.advance(s, at, offline)
    L.fieldKits += med - s.expeditions.reduce((a, t) => a + t.kits, 0)
  }
  for (let day = 0; day < 90; day++) {
    const total = visits({ seed, rhythm }, day)
    for (let v = 0; v < total; v++) {
      const at = start + day * 86400_000 + Math.floor((v * 86400) / total) * 1000
      tick(at, true)
      L.visits++
      const reserves = g.reserves(s)
      if (s.resources.food < reserves.food || s.resources.water < reserves.water) L.shortVisits++
      if (s.resources.power < reserves.power) L.deficitPowerVisits++
      for (let second = 0; second <= 120; second += 30) {
        if (second) tick(at + second * 1000, false)
        window(day, { left: 10 }, second === 0)
      }
    }
    tick(start + (day + 1) * 86400_000, true)
    if ([7, 30, 90].includes(day + 1)) {
      s = g.decodeSave(g.encodeSave(s))
      assert.equal(
        opening + L.prod + L.gross + L.raidCash - L.revive - L.orderCash - L.fees,
        s.resources.credits
      )
      points.push({
        ...spec,
        mode,
        seed,
        day: day + 1,
        ...L,
        cash: s.resources.credits,
        alive: s.residents.filter((p) => p.hp > 0).length,
        stored: g.itemStorage(s).used,
        capacity: g.itemStorage(s).capacity,
        allGear: s.items.length,
        medical: s.medical.kits,
        pending: s.expeditions.reduce((sum, t) => sum + (t.phase === 'arrived' ? t.loot.length : 0), 0),
      })
    }
  }
  return points
}
const shard = Number(process.argv[2] ?? 0),
  parts = Number(process.argv[3] ?? 1)
const rows = []
for (const [index, spec] of profiles.entries())
  for (const mode of modes)
    for (const [i, seed] of seeds.entries()) {
      if ((index * seeds.length + i) % parts !== shard) continue
      rows.push(...campaign(spec, mode, seed))
    }
writeFileSync(
  new URL('results/campaign-' + (rotate ? 'rotation' : shard) + '.jsonl.gz', import.meta.url),
  gzipSync(rows.map((r) => JSON.stringify(r)).join('\n') + '\n', { level: 9 })
)
console.log('campaign checkpoints', rows.length)

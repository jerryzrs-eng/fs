import * as g from './.cache/32/research/economy/engine.mjs'
import { Audit } from './audit.mjs'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
export const populations = [6, 8, 10, 18, 32, 60, 96]
const weapons = ['none', 'signalPistol', 'arcCarbine', 'beaconCaster']
const templates = new Map()
const must = (s, a) => {
  const res = g.perform(s, a)
  assert.ok(res.ok, JSON.stringify(a) + ' ' + res.message)
  return res
}
export function build(s, kind) {
  const { minX, endX, floors } = g.RULES.grid
  for (let y = 0; y < floors; y++)
    for (let x = minX; x < endX; x++)
      if (!g.buildReason(s, kind, x, y))
        return must(s, { type: 'build', kind, x, y })
  if (kind === 'lift') throw Error('No connected site')
  for (const r of s.rooms.filter((r) => r.kind === 'lift'))
    if (!g.buildReason(s, 'lift', r.x, r.y + 1)) {
      must(s, { type: 'build', kind: 'lift', x: r.x, y: r.y + 1 })
      return build(s, kind)
    }
  throw Error('No connected site for ' + kind)
}
// Construct a valid, labelled initial condition. No fixture writes during a trial.
export function fixture(n, clinic = false) {
  const key = n + '/' + clinic
  if (!templates.has(key)) {
    const s = g.createGame(2 ** 40 + 731)
    s.resources.credits = 500000
    while (g.populationCap(s) < n) build(s, 'quarters')
    while (s.residents.length < n) s.residents.push(g.makeResident(s))
    s.peakPopulation = n
    if (clinic) build(s, 'medbay')
    // Stocks cover at least 300 settled seconds before crossing the reserve.
    for (const [kind, res] of [
      ['diner', 'food'],
      ['water', 'water'],
    ])
      while (g.capacity(s)[res] < g.consumption(s)[res] * 400) build(s, kind)
    for (const r of s.rooms) r.progress = 0
    for (const p of s.residents)
      must(s, { type: 'assign', residentId: p.id, roomId: null })
    s.resources = { ...g.capacity(s), credits: 270 }
    g.decodeSave(g.encodeSave(s))
    templates.set(key, s)
  }
  return structuredClone(templates.get(key))
}
export function give(s, p, kind) {
  if (kind === 'none') return
  let item = s.items.find((i) => !i.holderId && i.kind === kind)
  if (!item) {
    assert.ok(g.receiveItem(s, kind).ok)
    item = s.items.at(-1)
  }
  must(s, { type: 'equipItem', residentId: p.id, itemId: item.id })
}
function trial(opt) {
  const {
    n,
    weapon,
    seed,
    support,
    clinic,
    stock,
    strong,
    outfit,
    kind,
    count,
    waves,
    wounded,
  } = opt
  const s = fixture(n, clinic),
    room = s.rooms.find((r) => r.kind === 'power'),
    crew = s.residents.slice(0, 2)
  // Free the single starting inventory slot by wearing its outfit.
  give(s, s.residents[2], 'workGloves')
  for (const p of crew) {
    if (strong || opt.statsOnly) {
      p.level = strong ? 5 : 1
      for (const k of Object.keys(p.stats)) p.stats[k] = 8
    }
    p.hp = wounded ? Math.floor(g.maxHP(p) * 0.24) : g.maxHP(p)
    give(s, p, weapon)
    if (outfit) give(s, p, 'valleyMantle')
  }
  if (count === 4) {
    s.resources.credits = 1000
    must(s, { type: 'upgrade', roomId: room.id })
    must(s, { type: 'upgrade', roomId: room.id })
    s.resources.credits = 270
  }
  s.medical.kits = stock
  s.seed = seed
  must(s, { type: 'assign', residentId: crew[0].id, roomId: room.id })
  const bay = s.rooms.find((r) => r.kind === 'medbay')
  if (bay)
    must(s, { type: 'assign', residentId: s.residents[2].id, roomId: bay.id })
  g.encodeSave(s)
  const audit = new Audit(g)
  globalThis.audit = audit
  let wins = 0,
    fight = 0,
    kits = 0,
    revives = 0,
    received = 0,
    total = 0,
    lastRecovery = null
  const tick = () => {
    g.advance(s, s.lastTick + 1000, true)
    total++
  }
  function care() {
    if (
      bay &&
      bay.progress >= 1 &&
      g.perform(s, { type: 'collect', roomId: bay.id }).ok
    )
      received++
    for (const p of crew)
      if (
        p.hp > 0 &&
        p.hp < Math.floor(0.8 * g.maxHP(p)) &&
        g.perform(s, { type: 'heal', residentId: p.id, expectedHp: p.hp }).ok
      )
        kits++
  }
  for (let wave = 0; wave < waves; wave++) {
    if (!crew[0].roomId && crew[0].hp > 0)
      must(s, { type: 'assign', residentId: crew[0].id, roomId: room.id })
    assert.ok(g.startInfestation(s, room, kind, count).ok)
    let age = 0
    while (s.incidents.length && age < 120) {
      if (age === support && crew[1].hp > 0)
        must(s, { type: 'assign', residentId: crew[1].id, roomId: room.id })
      if (age % 30 === 0) care()
      tick()
      age++
    }
    fight += age
    if (s.incidents.length) break
    wins++
    for (const p of crew)
      if (!p.hp && g.perform(s, { type: 'revive', residentId: p.id }).ok)
        revives++
    let rest = 0
    for (; rest <= 120; rest++) {
      if (rest % 30 === 0) care()
      if (crew.every((p) => p.hp >= Math.floor(0.8 * g.maxHP(p)))) break
      if (rest < 120) tick()
    }
    lastRecovery = rest <= 120 ? rest : null
    if (wave + 1 < waves) {
      for (let j = 0; j < 30; j++) tick()
    }
  }
  const stats = audit.stats
  return {
    ...opt,
    wins,
    complete: Number(wins === waves),
    fight,
    blocked: fight,
    deaths: stats.deaths,
    revives,
    reviveCost: revives * g.RULES.medical.reviveCost,
    kits,
    received,
    recovery: wins === waves ? lastRecovery : null,
    enemyDamage: stats.enemyDamage ?? 0,
    residentDamage: stats.residentDamage ?? 0,
    hits: stats.damage,
    endHP: crew.map((p) => Math.round(p.hp)),
    elapsed: total,
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const rows = []
  const seeds = Array.from(
    { length: 32 },
    (_, i) => (Math.imul(2654435761, i + 1) + 731) >>> 0,
  )
  for (const n of populations)
    for (const seed of seeds) {
      const base = {
        n,
        seed,
        strong: false,
        outfit: false,
        clinic: false,
        stock: 0,
        weapon: 'none',
        support: -1,
        kind: n < 10 ? 'shaleMite' : 'glowMoth',
        count: n < 10 ? 1 : 2,
        waves: 1,
        wounded: false,
      }
      for (const weapon of weapons)
        for (const support of [-1, 2, 30])
          rows.push(trial({ ...base, suite: 'guard', weapon, support }))
      for (const strong of [false, true])
        for (const outfit of [false, true])
          for (const weapon of ['none', 'signalPistol'])
            rows.push(
              trial({ ...base, suite: 'growth', weapon, strong, outfit }),
            )
      for (const statsOnly of [false, true])
        rows.push(trial({ ...base, suite: 'statOnly', statsOnly }))
      if (n >= 10)
        for (const weapon of weapons)
          rows.push(
            trial({ ...base, suite: 'maximum', count: 4, weapon, support: 30 }),
          )
      for (const clinic of n < 10 ? [false] : [false, true])
        for (const stock of clinic ? [0, 4] : [0])
          for (const weapon of ['none', 'arcCarbine'])
            rows.push(
              trial({
                ...base,
                suite: 'attrition',
                waves: 3,
                wounded: true,
                clinic,
                stock,
                weapon,
                support: 30,
              }),
            )
    }
  writeFileSync('results/stress.json.gz', gzipSync(JSON.stringify(rows)))
  console.log(rows.length)
}

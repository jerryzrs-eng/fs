import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const tag = process.argv[2] ?? 'candidate'
const count = Number(process.argv[3] ?? 512)
const g = await import('./.cache/' + tag + '-observed.mjs')
const clean = await import('./.cache/' + tag + '.mjs')
const { fixture, give, build } = await import('./.cache/' + tag + '-fixtures.mjs')
const out = fileURLToPath(new URL('results/', import.meta.url))
const standard = {
  hours: 2,
  stat: 2,
  level: 1,
  weapon: 'signalPistol',
  outfit: 'none',
  kits: 2,
  hp: 1,
  recall: 0,
  party: 1,
  full: false,
}
const plans = new Map()
function plan(label, changes = {}) {
  plans.set(label, { ...standard, ...changes })
}
plan('reference')
for (const hours of [1, 3, 4, 8]) plan('hours-' + hours, { hours })
for (const weapon of ['none', 'arcCarbine', 'beaconCaster']) plan('weapon-' + weapon, { weapon })
for (const kits of [0, 1, 3, 4]) plan('kits-' + kits, { kits })
for (const outfit of ['workGloves', 'surveyCoat', 'valleyMantle']) plan('outfit-' + outfit, { outfit })
for (const stat of 'SPECIAL') plan('stat-' + stat, { plus: stat })
plan('high-stats', { stat: 8 })
plan('level-12', { level: 12 })
plan('veteran', { level: 12, stat: 8 })
plan('trained-endurance-12', { level: 12, plus: 'E' })
plan('wounded', { hp: 0.45 })
plan('recall-45m', { recall: 2700 })
plan('party-3', { party: 3, kits: 1 })
plan('party-control', { kits: 1 })
plan('full-store', { full: true })
for (const kits of [0, 2, 4]) {
  plan('long-unarmed-' + kits, { hours: 8, weapon: 'none', kits })
  plan('long-pistol-' + kits, { hours: 8, kits })
}
plan('long-legendary', { hours: 8, weapon: 'beaconCaster' })
plan('injured-unarmed-1h', { hours: 1, weapon: 'none', hp: 0.45, kits: 0 })
plan('injured-unarmed-med', { hours: 1, weapon: 'none', hp: 0.45, kits: 2 })
plan('short-unarmed', { hours: 1, weapon: 'none', kits: 0 })
const tails = process.argv[4] === 'rarity'
if (tails) {
  plans.clear()
  plan('long-luck-2', { hours: 8, weapon: 'beaconCaster' })
  plan('long-luck-8', { hours: 8, weapon: 'beaconCaster', plus: 'L' })
}
const prefix = tag + (tails ? '-rarity' : '')
const rows = [],
  failures = []
const setTime = (model, s, at) => model.advance(s, at, true)
const reloaded = (model, s) => model.decodeSave(model.encodeSave(s))
for (const [label, p] of plans) {
  const initial = fixture(10, true)
  build(initial, 'storageRoom')
  for (const person of initial.residents.slice(0, p.party)) {
    for (const stat of 'SPECIAL') person.stats[stat] = p.plus === stat ? 8 : p.stat
    person.level = p.level
    person.hp = Math.floor(g.maxHP(person) * p.hp)
    give(initial, person, p.weapon)
    give(initial, person, p.outfit)
  }
  initial.medical.kits = p.party * p.kits
  if (p.full)
    while (g.receiveItem(initial, 'workGloves').ok) {
      /* fill by normal intake */
    }
  const template = g.encodeSave(initial)
  const requested = p.hours * 3600
  // The baseline only offers 1/2/4/8h. Its 3h comparison is a timed recall.
  const duration = g.EXPLORATION.durations.includes(requested) ? requested : 14400
  const recall = p.recall || (duration !== requested ? requested : 0)
  for (let k = 1; k <= count; k++) {
    const seed = (Math.imul(k, 2654435761) + 731) >>> 0
    function run(model, observed) {
      let s = model.decodeSave(template)
      s.seed = seed
      const records = new Map()
      for (const person of s.residents.slice(0, p.party)) {
        const a = {
          type: 'dispatchExpedition',
          residentId: person.id,
          kits: p.kits,
          durationSeconds: duration,
        }
        assert.ok(model.perform(s, a).ok)
        const t = s.expeditions.at(-1)
        records.set(t.id, { fights: 0, turnedAt: 0, homeAt: 0, finalHP: null, sites: {} })
      }
      s = reloaded(model, s)
      globalThis.observeTrip = observed
        ? (state, t, previous, time) => {
            const rec = records.get(t.id),
              newPhase = t.phase
            if (newPhase === 'combat' && previous === 'encounter') rec.fights++
            if (previous === 'encounter' && newPhase !== 'combat') {
              const text = t.log
                .filter((e) => e.time === time)
                .map((e) => e.text)
                .join(' ')
              const site =
                ['驿站', '工棚', '中继箱', '碎石坡', '背风站棚', '空营地'].find((s) => text.includes(s)) ??
                'other'
              rec.sites[site] = (rec.sites[site] ?? 0) + 1
            }
            if (newPhase === 'returning' && previous !== 'returning') rec.turnedAt = time
            if (newPhase === 'arrived' || newPhase === 'dead') {
              rec.homeAt = time
              rec.finalHP = state.residents.find((person) => person.id === t.residentId).hp
            }
          }
        : undefined
      if (recall) {
        setTime(model, s, s.started + recall * 1000)
        for (const t of s.expeditions)
          if (model.perform(s, { type: 'recallExpedition', tripId: t.id }).ok)
            records.get(t.id).turnedAt = s.lastTick
      }
      setTime(model, s, s.started + 86400_000)
      s = reloaded(model, s)
      return { s, records }
    }
    const { s, records } = run(g, true)
    // The recovery transport is a separate one-hour operation after the trial ends.
    delete globalThis.observeTrip
    if (k <= 3) assert.equal(g.encodeSave(s), clean.encodeSave(run(clean, false).s))
    for (const t of [...s.expeditions]) {
      const person = s.residents.find((person) => person.id === t.residentId)
      const rec = records.get(t.id)
      const lost = t.phase === 'dead'
      assert.ok(lost || t.phase === 'arrived')
      const gathered = [...t.loot],
        gross = t.credits,
        used = p.kits - t.kits
      const beforeStock = s.items.length,
        beforeWallet = s.resources.credits
      let revive = 0
      if (lost) {
        if (failures.length < 25 && !failures.some((f) => f.scenario === label))
          failures.push({ scenario: label, seed, resident: person.id, save: JSON.parse(g.encodeSave(s)) })
        assert.ok(g.perform(s, { type: 'recoverExpedition', tripId: t.id }).ok)
        setTime(g, s, s.lastTick + g.EXPLORATION.recoverySeconds * 1000)
      }
      g.perform(s, { type: 'claimExpedition', tripId: t.id })
      const cash = s.resources.credits - beforeWallet
      if (lost) {
        assert.ok(g.perform(s, { type: 'revive', residentId: person.id }).ok)
        revive = beforeWallet + cash - s.resources.credits
      }
      const added = s.items.slice(beforeStock)
      const still = s.expeditions.find((trip) => trip.id === t.id)
      rows.push({
        scenario: label,
        seed,
        traveler: person.id,
        hours: p.hours,
        limit: duration / 3600,
        recall,
        level: p.level,
        stat: p.stat,
        plus: p.plus ?? '',
        weapon: p.weapon,
        outfit: p.outfit,
        kits: p.kits,
        hpFraction: p.hp,
        party: p.party,
        alive: +!lost,
        events: t.events,
        fights: rec.fights,
        finalHP: rec.finalHP ?? person.hp,
        medUsed: used,
        gross,
        cash,
        fee: g.EXPLORATION.cost,
        revive,
        common: gathered.filter((i) => g.ITEM_TYPES[i].rarity === 'common').length,
        rare: gathered.filter((i) => g.ITEM_TYPES[i].rarity === 'rare').length,
        legendary: gathered.filter((i) => g.ITEM_TYPES[i].rarity === 'legendary').length,
        items: gathered.length,
        banked: added.length,
        unclaimed: still?.loot.length ?? 0,
        catalogCeiling: added.reduce((n, i) => n + g.ITEM_TYPES[i.kind].price, 0),
        outbound: (lost ? rec.homeAt : rec.turnedAt) - s.started,
        returnMs: lost
          ? g.EXPLORATION.recoverySeconds * 1000
          : // Oversized offline jumps can finish safe transit without a processBoundary callback.
            (rec.homeAt || t.log.find((e) => e.text.includes('已返回前哨')).time) - rec.turnedAt,
        sites: rec.sites,
      })
    }
  }
}
writeFileSync(
  out + prefix + '-trips.jsonl.gz',
  gzipSync(rows.map((r) => JSON.stringify(r)).join('\n') + '\n', { level: 9 })
)
writeFileSync(out + prefix + '-failures.json.gz', gzipSync(JSON.stringify(failures), { level: 9 }))
console.log(tag, rows.length, 'completed trips;', failures.length, 'replay snapshots')

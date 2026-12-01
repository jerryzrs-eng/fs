import {
  createGame,
  advance,
  perform,
  populationCap,
  capacity,
  output,
  reserves,
  itemStorage,
  buildingUnlock,
  staff,
  consumption,
} from '../../src/systems/game'
import { effectiveStat } from '../../src/systems/attributes'
import { ROOM_TYPES, ITEM_TYPES, STAT_NAMES, RULES } from '../../src/config/balance'
import type { Action, State, Stat, Kind, Resource } from '../../src/core/types'
import { configure, validate, visits, type Config } from './config'
import { decide } from './policy'
import { FieldTeam } from './future/adapter'
export * from './config'
const supplies = ['power', 'food', 'water'] as const
const zeros = () => ({ power: 0, food: 0, water: 0, credits: 0 })
const tally = (obj: Record<string, number>, key: string, amt = 1) => {
  obj[key] = (obj[key] ?? 0) + amt
}
export function simulate(
  c: Config,
  onDay?: (day: number) => void,
  memo = true,
  onFinish?: (s: State) => void,
) {
  validate(c)
  configure(c.factors)
  // The low 32 bits of createGame's constructor timestamp are the scenario seed.
  const field = c.future ? new FieldTeam(c.seed) : null
  const s = createGame(2 ** 40 + c.seed),
    start = s.started
  const elapsed = () => (s.lastTick - start) / 1000
  const cashIn = zeros(),
    spend = zeros(),
    drained = zeros(),
    overflow = zeros(),
    shortSeconds = zeros(),
    episodes = zeros()
  const wasShort = { power: false, food: false, water: false, credits: false }
  const ledger = {
    cashIn,
    spend,
    drained,
    overflow,
    shortSeconds,
    episodes,
    online: 0,
    chargedAway: 0,
    offlineWall: 0,
    visits: 0,
    fires: 0,
    fireRoomSeconds: 0,
    fireCleared: 0,
    fireDuration: 0,
    recoveredBatches: 0,
    recoverySeconds: 0,
    stagnantDays: 0,
  }
  const fireStarts = new Map<string, number>(),
    recoveries = new Map<string, number>()
  const events: { t: number; text: string }[] = [],
    actions: [number, Action, boolean, string][] = []
  const failures: Record<string, number> = {},
    decisions: Record<string, number> = {},
    counts: Record<string, number> = {}
  const costs: Record<string, number> = {},
    milestones: Record<number, number> = {},
    unlocks: Record<string, number> = {}
  const seedTrace = () => s.seed
  function marks() {
    for (const n of [6, 10, 18, 32, 60, 96])
      if (s.peakPopulation >= n && milestones[n] === undefined) milestones[n] = elapsed()
    for (const k of Object.keys(ROOM_TYPES) as Kind[])
      if (k !== 'entrance' && unlocks[k] === undefined && buildingUnlock(s, k)?.unlocked)
        unlocks[k] = elapsed()
  }
  marks()
  let clicks = 0
  const act = (a: Action, why: string) => {
    if (clicks <= 0) {
      tally(failures, '操作窗口预算已用完')
      return false
    }
    clicks--
    const before = { ...s.resources }
    const batch = a.type === 'collect' ? s.rooms.find((r) => r.id === a.roomId) : null
    const result = perform(s, a)
    actions.push([elapsed(), a, result.ok, result.ok ? why : result.message])
    tally(decisions, why)
    if (!result.ok) {
      tally(failures, result.message)
      return false
    }
    tally(counts, a.type)
    if (a.type === 'orderItem') field?.ordered(a.kind)
    for (const key of [...supplies, 'credits'] as Resource[]) {
      const diff = s.resources[key] - before[key]
      if (diff >= 0) cashIn[key] += diff
      else {
        spend[key] -= diff
        if (key === 'credits') tally(costs, a.type, -diff)
      }
    }
    if (batch) {
      const res = ROOM_TYPES[batch.kind].resource!
      overflow[res] += Math.max(0, output(batch) - (s.resources[res] - before[res]))
      if (recoveries.has(batch.id)) {
        ledger.recoveredBatches++
        ledger.recoverySeconds += elapsed() - recoveries.get(batch.id)!
        recoveries.delete(batch.id)
      }
      if (s.resources[res] >= reserves(s)[res]) wasShort[res] = false
    }
    if (a.type === 'giveBirth' || a.type === 'recruit') marks()
    return true
  }
  function observed(state: State, reserve: Record<Resource, number>, offline: boolean) {
    if (offline) ledger.chargedAway++
    else ledger.online++
    for (const res of supplies) {
      const short = state.resources[res] < reserve[res]
      if (short) {
        shortSeconds[res]++
        if (!wasShort[res]) episodes[res]++
      }
      wasShort[res] = short
    }
    ledger.fireRoomSeconds += state.incidents.length
    for (const f of state.incidents)
      if (!fireStarts.has(f.roomId)) {
        fireStarts.set(f.roomId, elapsed())
        ledger.fires++
      }
    for (const [id, t] of fireStarts)
      if (!state.incidents.some((f) => f.roomId === id)) {
        ledger.fireCleared++
        ledger.fireDuration += elapsed() - t
        fireStarts.delete(id)
        if (ROOM_TYPES[state.rooms.find((r) => r.id === id)!.kind].resource)
          recoveries.set(id, elapsed())
      }
  }
  const hooks = globalThis as typeof globalThis & {
    ecoStep?: typeof observed
    ecoNote?: (t: number, msg: string) => void
    ecoStats?: WeakMap<object, object>
    ecoPay?: (loss: number) => void
  }
  hooks.ecoPay = (loss) => {
    overflow.credits += loss
  }
  hooks.ecoStep = observed
  hooks.ecoNote = (time, msg) => {
    if (/火情|出生|已怀孕|已成年|解锁/.test(msg))
      events.push({ t: (time - start) / 1000, text: msg })
  }
  const clock = (at: number, offline: boolean) => {
    const before = { ...s.resources }
    if (offline) ledger.offlineWall += (at - s.lastTick) / 1000
    if (memo) hooks.ecoStats = new WeakMap()
    try {
      advance(s, at, offline)
    } finally {
      delete hooks.ecoStats
    }
    for (const res of supplies) drained[res] += before[res] - s.resources[res]
  }
  const summary = () => {
    const rooms: Record<string, { rooms: number; units: number; staff: number; levels: number[] }> =
      Object.create(null)
    for (const r of s.rooms) {
      const d = (rooms[r.kind] ??= { rooms: 0, units: 0, staff: 0, levels: [0, 0, 0] })
      d.rooms++
      d.units += r.size
      d.staff += staff(s, r).length
      d.levels[r.level - 1] += r.size
    }
    const jobs: Record<string, number> = { work: 0, standby: 0, training: 0, pairing: 0, child: 0 },
      attrs: Record<string, { base: number[]; effective: number[] }> = {}
    for (const stat of Object.keys(STAT_NAMES) as Stat[]) {
      const base = Array(13).fill(0),
        effective = Array(13).fill(0)
      for (const p of s.residents) {
        base[p.stats[stat]]++
        effective[effectiveStat(s, p, stat)]++
      }
      attrs[stat] = { base, effective }
    }
    for (const p of s.residents) {
      const spec = ROOM_TYPES[s.rooms.find((r) => r.id === p.roomId)?.kind ?? 'lift']
      const job =
        p.adultAt !== null
          ? 'child'
          : s.pairs.some((v) => v.motherId === p.id || v.fatherId === p.id)
            ? 'pairing'
            : spec.trainingStat
              ? 'training'
              : spec.resource
                ? 'work'
                : 'standby'
      jobs[job]++
    }
    const gear: Record<string, number> = { common: 0, rare: 0, legendary: 0 }
    for (const i of s.items) tally(gear, ITEM_TYPES[i.kind].rarity)
    return {
      rooms,
      attrs,
      jobs,
      pregnant: s.residents.filter((p) => p.pregnancy).length,
      gear,
      store: itemStorage(s),
      holders: new Set(s.items.flatMap((i) => (i.holderId ? [i.holderId] : []))).size,
      owned: s.items.length,
      burns: s.incidents.length,
      minHP: Math.min(...s.residents.map((p) => p.hp)),
      capacity: capacity(s),
      perSecond: consumption(s),
    }
  }
  const daily = [],
    checkpoints = []
  try {
    for (let day = 1; day <= c.days; day++) {
      const begin = start + (day - 1) * 86400000,
        loginCount = visits(c, day),
        priorCash = cashIn.credits,
        priorPop = s.residents.length,
        priorBuild = (counts.build ?? 0) + (counts.upgrade ?? 0)
      for (let v = 0; v < loginCount; v++) {
        const at =
          begin + (loginCount === 1 ? 0 : Math.floor((v * 14 * 3600) / (loginCount - 1)) * 1000)
        if (at > s.lastTick) clock(at, true)
        ledger.visits++
        for (let second = 0; second <= c.minutes * 60; second += 30) {
          if (second) clock(at + second * 1000, false)
          clicks = c.recoverDay && day >= c.recoverDay ? 10 : c.clicks
          field?.visit(s, act, second === 0, second ? 30 : 0)
          decide(s, c, act, second % 60 === 0, (reason) => tally(failures, reason), field?.held)
        }
      }
      clock(begin + 86400000, true)
      if (
        priorCash === cashIn.credits &&
        priorPop === s.residents.length &&
        priorBuild === (counts.build ?? 0) + (counts.upgrade ?? 0)
      )
        ledger.stagnantDays++
      const point = {
        day,
        pop: s.residents.length,
        peak: s.peakPopulation,
        beds: populationCap(s),
        stock: { ...s.resources },
        ledger: structuredClone(ledger),
        items: s.items.length,
        rooms: s.rooms.length,
        seed: seedTrace(),
      }
      daily.push(point)
      if ([1, 7, 14, 30, 90, c.days].includes(day))
        checkpoints.push({
          ...point,
          ...summary(),
          ...(field ? { future: { ...field.stats } } : {}),
          counts: { ...counts },
          costs: { ...costs },
          failures: { ...failures },
        })
      onDay?.(day)
    }
    onFinish?.(s)
    return {
      c,
      daily,
      checkpoints,
      milestones,
      unlocks,
      events,
      actions,
      failures,
      counts,
      costs,
      decisions,
    }
  } finally {
    delete hooks.ecoStep
    delete hooks.ecoNote
    delete hooks.ecoPay
  }
}

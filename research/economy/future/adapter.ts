import { Frontier, Raids } from './pr25'
import { ITEM_TYPES, ROOM_TYPES } from '../../../src/config/balance'
import { equipmentOf, maxHP, reserves } from '../../../src/systems/game'
import type { ItemKind, State } from '../../../src/core/types'
import type { Act } from '../policy'
const kinds: ItemKind[][] = [
  ['workGloves', 'surveyCoat', 'valleyMantle'],
  ['signalPistol', 'arcCarbine', 'beaconCaster'],
]
// Future counterfactual. Goods, injuries, fees and medical stock stay in this ledger.
export class FieldTeam {
  held = new Set<string>()
  private until = new Map<string, number>()
  private trip?: { id: string; at: number; t: Frontier.Trip }
  private departures: number[] = []
  private stock: Partial<Record<ItemKind, number>> = {}
  private cooldown: number
  private clinic = 0
  readonly stats = {
    trips: 0,
    deaths: 0,
    kits: 4,
    used: 0,
    missedKits: 0,
    cash: 0,
    dropValue: 0,
    drops: 0,
    replaced: 0,
    avoidedCost: 0,
    awayHours: 0,
    raids: 0,
    escapes: 0,
    wounds: 0,
  }
  constructor(private seed: number) {
    this.cooldown = Raids.cooldown(seed, false)
  }
  ordered(kind: ItemKind) {
    if ((this.stock[kind] ?? 0) > 0) {
      this.stock[kind]!--
      this.stats.replaced++
      this.stats.avoidedCost += ITEM_TYPES[kind].price
    }
  }
  private drop(kind: ItemKind) {
    this.stock[kind] = (this.stock[kind] ?? 0) + 1
    this.stats.drops++
    this.stats.dropValue += ITEM_TYPES[kind].price
  }
  private release(s: State) {
    const now = (s.lastTick - s.started) / 1000
    for (const [id, end] of this.until)
      if (now >= end) {
        this.until.delete(id)
        this.held.delete(id)
      }
    const hours = Math.floor(now / 21600)
    this.stats.kits = Math.min(12, this.stats.kits + (hours - this.clinic) * 2)
    this.clinic = hours
    if (this.trip && now >= this.trip.at) {
      const { t, id } = this.trip
      this.stats.cash += t.credits
      this.stats.kits = Math.min(12, this.stats.kits + t.meds)
      for (const item of t.items) this.drop(kinds[Number(item.weapon)][item.tier])
      this.held.delete(id)
      this.trip = undefined
    }
  }
  visit(s: State, act: Act, login: boolean, activeSeconds: number) {
    this.release(s)
    const now = (s.lastTick - s.started) / 1000
    const fit = s.residents.filter(
      (p) =>
        p.adultAt === null &&
        !p.pregnancy &&
        !this.held.has(p.id) &&
        !s.pairs.some((v) => v.motherId === p.id || v.fatherId === p.id),
    )
    const working = fit.filter((p) =>
      s.rooms.some((r) => r.id === p.roomId && ROOM_TYPES[r.kind].resource),
    )
    const reserve = reserves(s)
    if (
      Raids.eligible(
        s.residents.length,
        fit.length,
        s.resources.water >= reserve.water && s.resources.food >= reserve.food,
        true,
        !!s.incidents.length,
      )
    )
      this.cooldown -= activeSeconds
    if (this.cooldown <= 0 && fit.length >= 4) {
      const raid = new Raids.Raid(
        s.residents.length,
        Math.ceil(fit.reduce((sum, p) => sum + p.level, 0) / fit.length),
        2,
        true,
        this.seed + 1009 * this.stats.raids,
        false,
      )
      raid.support(0)
      while (!raid.done) raid.tick()
      this.stats.raids++
      this.stats.cash += raid.reward
      if (raid.drop) this.drop('workGloves')
      if (raid.done === '撤走') this.stats.escapes++
      for (const p of working.slice(0, Math.min(raid.wounded, fit.length - 4))) {
        if (act({ type: 'assign', residentId: p.id, roomId: null }, '未来插件：伤员休养')) {
          this.held.add(p.id)
          this.until.set(p.id, now + 1800)
          this.stats.wounds++
        }
      }
      this.cooldown = Raids.cooldown(this.seed + 1009 * this.stats.raids, raid.done === '撤走')
    }
    if (!login || this.trip || s.residents.length < 12 || fit.length - this.until.size <= 4) return
    if (this.stats.kits < 2) {
      this.stats.missedKits++
      return
    }
    const minute = Math.floor(now / 60),
      p = working.find((p) => !this.held.has(p.id))
    if (
      !p ||
      Frontier.dispatchBlock(minute, this.departures, [], s.resources.credits + this.stats.cash)
    )
      return
    const gear = equipmentOf(s, p.id)!
    const tier = (k: ItemKind | undefined) =>
      k ? ['common', 'rare', 'legendary'].indexOf(ITEM_TYPES[k].rarity) + 1 : 0
    const t = new Frontier.Trip(
      {
        attributes: [...'SPECIAL'].map((k) => p.stats[k as keyof typeof p.stats]),
        weapon: tier(gear.weapon?.kind),
        outfit: tier(gear.outfit?.kind),
        maxHP: maxHP(p),
        hp: p.hp,
        meds: 2,
        limit: 120,
      },
      Frontier.defaults,
      this.seed,
      this.stats.trips,
      false,
    )
    if (!act({ type: 'assign', residentId: p.id, roomId: null }, '未来插件：派出一名生产者')) return
    t.advance(1440)
    if (t.phase === 'dead') {
      this.stats.deaths++
      t.rescue()
      t.advance(60)
    }
    t.claim()
    this.stats.trips++
    this.stats.used += t.used
    this.stats.kits -= 2
    this.stats.awayHours += t.elapsed / 60
    this.stats.cash -= Frontier.rationCost
    this.departures.push(minute)
    this.held.add(p.id)
    this.trip = { id: p.id, at: now + t.elapsed * 60, t }
  }
}

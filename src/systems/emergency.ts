import { ROOM_TYPES, RULES } from '../config/balance'
import type { Action, Result, State } from '../core/types'
import { isAway } from './expedition-presence'
import { buildCost, buildReason, connected } from './layout'
import { consumption, populationCap } from './metrics'

type Execute = (s: State, a: Action) => Result

// This search is entered only for an insolvent, fully dead roster. No workers
// remain to generate new batches. Positive ordinary outcomes must actually
// buy a bed or fund a revival; an eight-credit batch alone is not a way out.
function normalRoute(s: State, execute: Execute, visited: Map<string, number>): string | null {
  if (s.resources.credits >= RULES.medical.reviveCost) return '可支付常规复活费用'
  if (populationCap(s) > s.residents.length) return '有空余床位，可等待并招募居民'
  const wallet = s.resources.credits
  // Layout and remaining batches determine future liquidation. Ignore fresh
  // IDs, timestamps and logs so buying then reselling a lift cannot loop.
  const board = s.rooms.map(r => [r.y, r.x, r.kind, r.size, r.level, r.progress,
    s.incidents.some(i => i.roomId === r.id)]).sort((a,b) => Number(a[0])-Number(b[0]) || Number(a[1])-Number(b[1]))
  const unclaimed = s.raidRewards.map(reward => [reward.credits, reward.item]).sort()
  const storedItems = s.items.filter(item => item.holderId === null).length
  const key = JSON.stringify([board, s.resources.food, s.resources.water, s.resources.power, s.medical.kits, unclaimed, storedItems])
  if ((visited.get(key) ?? -1) >= wallet) return null
  visited.set(key, wallet)

  function tryAction(action: Action, label: string, requireIncome = false) {
    const next = structuredClone(s)
    if (!execute(next, action).ok || requireIncome && next.resources.credits <= wallet) return null
    // With nobody alive only electricity continues to drain. The player can
    // wait between collections until each completed generator can pay again.
    if (consumption(next).power > 0) next.resources.power = 0
    return normalRoute(next, execute, visited) ? label : null
  }
  for (const reward of s.raidRewards) {
    // Equipment is not currency. The real claim also retains any component
    // that does not fit, so forecasts obey the same wallet and storage limits.
    if (reward.credits <= 0) continue
    const route = tryAction({type:'claimRaidReward', raidId:reward.raidId}, '可先领取外袭战果筹券', true)
    if (route) return route
  }
  for (const r of s.rooms) {
    if (r.progress >= 1) {
      const route = tryAction({type:'collect', roomId:r.id}, '先领取' + ROOM_TYPES[r.kind].name + '的批次筹券', true)
      if (route) return route
    }
  }
  for (const r of s.rooms) {
    if (r.kind === 'entrance') continue
    const route = tryAction({type:'demolish', roomId:r.id}, '可先拆除' + ROOM_TYPES[r.kind].name + '，回收建设券', true)
    if (route) return route
  }
  // Below 90 credits, housing upgrades are unaffordable. A new housing
  // unit or a bridge permitting sale of an existing facility may still help.
  for (const kind of Object.keys(ROOM_TYPES) as (keyof typeof ROOM_TYPES)[]) {
    const price = buildCost(s, kind)
    if (kind === 'entrance' || price > wallet) continue
    const { floors, minX, endX } = RULES.grid
    for (let y = 0; y < floors; y++) for (let x = minX; x < endX; x++) {
      if (buildReason(s, kind, x, y)) continue
      const site = {kind,x,y,size:1,level:1,id:'',progress:0,heat:0}
      // A lone leaf buys neither a new route nor income. When two affordable
      // tiles could form a bridge, also search the first tile of that bridge.
      if (kind !== 'quarters' && wallet-price < buildCost(s,'lift') &&
          s.rooms.filter(r => connected(r,site)).length < 2) continue
      const route = tryAction({type:'build',kind,x,y}, '可先建造' + ROOM_TYPES[kind].name + '恢复经营')
      if (route) return route
    }
  }
  return null
}

export function rescueQuote(s: State, id: string, execute: Execute) {
  const resident = s.residents.find(p => p.id === id)
  let reason: string | null = null
  if (!resident || resident.hp > 0 || resident.adultAt !== null && resident.adultAt > s.lastTick)
    reason = '仅能救援已故的成年居民'
  else if (isAway(s, id)) reason = '请先接回外勤遗体并等待抵达'
  else if (s.residents.some(p => p.hp > 0)) reason = '仍有存活居民（含外勤和返程人员）'
  else if (s.resources.credits >= RULES.medical.reviveCost) reason = '建设券足以常规复活'
  else {
    // All residents are dead. On the foreground clock an unopposed external
    // group departs within its route budget, and unattended fires expire.
    // Indoor infestations persist. Never invent a reward for an active raid.
    const afterWait = { ...s, raid: null, incidents: s.incidents.filter(i => i.type !== 'fire') }
    if (consumption(s).power > 0) afterWait.resources = { ...s.resources, power: 0 }
    const claims: Action[] = [
      ...s.expeditions.filter(t => t.phase === 'arrived' && t.credits > 0)
        .map(t => ({ type: 'claimExpedition' as const, tripId: t.id })),
      ...s.raidRewards.filter(r => r.credits > 0)
        .map(r => ({ type: 'claimRaidReward' as const, raidId: r.raidId })),
    ]
    const future = claims.length ? structuredClone(afterWait) : afterWait
    for (const claim of claims) execute(future, claim)
    const income = future.resources.credits - s.resources.credits
    reason = income > 0 ? '请先领取可兑现的 ' + income + ' 建设券，再按实际余额复核救援'
      : normalRoute(future, execute, new Map())
    if (reason && s.raid && s.raid.phase !== 'resolved')
      reason += '（被占房间可在敌群撤离后操作）'
  }
  return { eligible: reason === null, cost: s.resources.credits, reason }
}

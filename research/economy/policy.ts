import { ROOM_TYPES, ITEM_TYPES, RULES } from '../../src/config/balance'
import {
  buildingUnlock,
  buildReason,
  buildCost,
  capacity,
  consumption,
  equipmentOf,
  itemStorage,
  isPowered,
  lifeStatus,
  output,
  pairReason,
  populationCap,
  recruitWait,
  roomWidth,
  staff,
  trainingStatus,
  workerCap,
} from '../../src/systems/game'
import { effectiveStat } from '../../src/systems/attributes'
import { isCloseKin } from '../../src/systems/population'
import type { Action, ItemKind, Kind, Resident, Room, State } from '../../src/core/types'
import type { Config } from './config'
export type Act = (action: Action, reason: string) => boolean
const producers = ['power', 'diner', 'water'] as const
export function decide(
  s: State,
  c: Config,
  act: Act,
  major: boolean,
  blocked: (reason: string) => void,
  held?: Set<string>,
) {
  const rooms = (kind: Kind) => s.rooms.filter((r) => r.kind === kind)
  const hasFire = (r: Room) => s.incidents.some((f) => f.roomId === r.id)
  const caps = capacity(s)
  const fullness = (r: Room) => {
    const resource = ROOM_TYPES[r.kind].resource!
    return s.resources[resource] / caps[resource]
  }
  const ready = s.rooms
    .filter((r) => ROOM_TYPES[r.kind].resource && r.progress >= 1)
    .sort((a, b) => fullness(a) - fullness(b))
  for (const r of ready.filter(
    (r) =>
      (!c.skipFull || s.resources.credits < 150 || fullness(r) < 0.9) &&
      (!c.powerOnlyDays ||
        s.lastTick - s.started >= c.powerOnlyDays * 86400000 ||
        r.kind === 'power'),
  ))
    act({ type: 'collect', roomId: r.id }, '收取已满批次')
  for (const p of s.residents) {
    if (p.trainingSeconds && trainingStatus(s, p.id)?.status === 'ready')
      act({ type: 'claimTraining', residentId: p.id }, '领取训练')
    if (p.pregnancy) {
      const life = lifeStatus(s, p.id)!
      if (life.phase === 'birthReady') {
        if (life.birthBlock) {
          if (major) blocked('待产受阻 ' + life.birthBlock)
        } else act({ type: 'giveBirth', motherId: p.id }, '接生')
      }
    }
  }
  const n = s.residents.length,
    beds = populationCap(s),
    reserve = c.goal === 'equipment' ? 40 : 85
  const build = (kind: Kind) => {
    if (!buildingUnlock(s, kind)?.unlocked) {
      blocked('人口尚未解锁 ' + kind)
      return false
    }
    if (s.resources.credits < buildCost(s, kind)) {
      blocked('预算不足 ' + kind)
      return false
    }
    // Prefer an adjacent room of the same type, then extend either edge of occupied floors.
    const anchors = [...s.rooms].sort(
      (a, b) => Number(b.kind === kind) - Number(a.kind === kind) || a.y - b.y,
    )
    for (const r of anchors)
      for (const x of [r.x + roomWidth(r), r.x - 2]) {
        if (!buildReason(s, kind, x, r.y))
          return act({ type: 'build', kind, x, y: r.y }, '扩展 ' + kind)
      }
    for (const r of rooms('lift'))
      if (!buildReason(s, 'lift', r.x, r.y + 1))
        return act({ type: 'build', kind: 'lift', x: r.x, y: r.y + 1 }, '延伸垂直通路')
    blocked('无可用连通地块')
    return false
  }
  const needs = consumption(s)
  const buffer = c.goal === 'safety' ? 1.35 : c.goal === 'expansion' ? 0.75 : 1.05
  const gaps = producers
    .map((kind) => {
      const resource = ROOM_TYPES[kind].resource!
      const supply = rooms(kind).reduce((a, r) => a + output(r), 0)
      return {
        kind,
        ratio: (needs[resource] * (RULES.clock.offlineDrainSeconds + 30) * buffer) / supply,
      }
    })
    .sort((a, b) => b.ratio - a.ratio)
  const trainKinds = (Object.keys(ROOM_TYPES) as Kind[]).filter(
    (k) => ROOM_TYPES[k].trainingStat && buildingUnlock(s, k)?.unlocked,
  )
  const trainingGoal = c.goal === 'training' ? 7 : c.goal === 'balanced' ? 3 : 1
  const newTrain = trainKinds.find((k) => !rooms(k).length)
  const facility = (kind: Kind) => {
    const r = rooms(kind)
      .filter((r) => r.level < 3 && !hasFire(r))
      .sort((a, b) => a.level - b.level)[0]
    if (r && r.level === 1 && rooms(kind).reduce((a, r) => a + r.size, 0) >= 2)
      return act({ type: 'upgrade', roomId: r.id }, '增加单批产量及库容')
    return build(kind)
  }
  if (major) {
    if (
      c.goal === 'training' &&
      newTrain &&
      s.resources.credits > 200 &&
      rooms('strengthRoom').length === 0
    )
      build(newTrain)
    else if (n >= beds - 1 && beds < 96 && (gaps[0].ratio < 1.5 || c.goal === 'expansion'))
      build('quarters')
    else if (gaps[0].ratio > 1) facility(gaps[0].kind)
    else if (c.goal !== 'expansion' && n >= 8 && !rooms('storageRoom').length) build('storageRoom')
    else if (
      newTrain &&
      s.rooms.filter((r) => ROOM_TYPES[r.kind].trainingStat).length < trainingGoal &&
      s.resources.credits > 150 + reserve
    )
      build(newTrain)
  }
  const allowGrowth = c.goal !== 'safety' || gaps[0].ratio < 1.05
  const reserved = s.residents.filter((p) => p.pregnancy).length + s.pairs.length
  if (n + reserved < populationCap(s) && allowGrowth && !recruitWait(s))
    act({ type: 'recruit' }, '接待访客')
  else if (n < 96 && major)
    blocked(!allowGrowth ? '安全策略暂缓招募' : n >= beds ? '床位已满' : '招募冷却')
  const free = () =>
    s.residents.filter(
      (p) =>
        !held?.has(p.id) &&
        p.adultAt === null &&
        (!p.roomId ||
          s.rooms.some(
            (r) => r.id === p.roomId && ['quarters', 'entrance', 'storageRoom'].includes(r.kind),
          )) &&
        !s.pairs.some((v) => v.motherId === p.id || v.fatherId === p.id),
    )
  const move = (p: Resident, r: Room, why: string) =>
    act({ type: 'assign', residentId: p.id, roomId: r.id }, why)
  for (const r of s.rooms.filter((r) => hasFire(r) && !staff(s, r).some((p) => !p.pregnancy))) {
    const p = free().find((p) => !p.pregnancy)
    if (p) move(p, r, '支援火场')
  }
  for (const r of s.rooms.filter((r) => ROOM_TYPES[r.kind].trainingStat))
    for (const p of staff(s, r)) {
      if (p.stats[ROOM_TYPES[r.kind].trainingStat!] >= RULES.people.statLimit)
        act({ type: 'assign', residentId: p.id, roomId: null }, '训练满级轮换')
    }
  function train() {
    if (c.noTrain) return
    for (const r of s.rooms.filter((r) => ROOM_TYPES[r.kind].trainingStat && !hasFire(r))) {
      const stat = ROOM_TYPES[r.kind].trainingStat!
      if (staff(s, r).length >= (c.goal === 'training' ? 2 : 1)) continue
      const p = free()
        .filter((p) => p.stats[stat] < 10)
        .sort((a, b) => a.stats[stat] - b.stats[stat])[0]
      if (p) move(p, r, '培训 ' + stat)
    }
  }
  if (c.goal === 'training') train()
  // First staff every production room, then fill the second post per unit.
  for (const fraction of [0.5, 1])
    for (const { kind } of gaps)
      for (const r of rooms(kind)) {
        const stat = ROOM_TYPES[kind].stat!
        while (staff(s, r).length < Math.ceil(workerCap(r) * fraction)) {
          const p = free().sort((a, b) => effectiveStat(s, b, stat) - effectiveStat(s, a, stat))[0]
          if (!p || !move(p, r, '按有效岗位属性派工')) break
        }
      }
  if (c.goal !== 'training') train()
  if (major && n + reserved < populationCap(s) && allowGrowth && !s.pairs.length) {
    const home = rooms('quarters').find(
      (r) => !hasFire(r) && isPowered(s, r) && staff(s, r).length <= workerCap(r) - 2,
    )
    const idle = free().filter((p) => !p.pregnancy),
      mom = idle.find((p) => p.sex === 'female')
    const dad = mom && idle.find((p) => p.sex === 'male' && !isCloseKin(s, mom, p))
    if (home && mom && dad) {
      move(mom, home, '配对准备')
      move(dad, home, '配对准备')
      if (!pairReason(s, mom.id, dad.id))
        act({ type: 'startPair', motherId: mom.id, fatherId: dad.id }, '配对')
    }
  }
  if (!major) return
  const adults = s.residents.filter((p) => !held?.has(p.id) && p.adultAt === null)
  if (c.goal === 'equipment' && itemStorage(s).used < itemStorage(s).capacity) {
    const coat = s.items.find((i) => i.kind === 'surveyCoat' && !i.holderId)
    const worker =
      coat &&
      adults.find(
        (p) =>
          s.rooms.some((r) => r.id === p.roomId && r.kind === 'water') &&
          equipmentOf(s, p.id)?.outfit?.kind === 'workGloves',
      )
    if (
      worker &&
      coat &&
      act({ type: 'unequipItem', residentId: worker.id, slot: 'outfit' }, '净水岗换装')
    )
      act({ type: 'equipItem', residentId: worker.id, itemId: coat.id }, '提高净水岗位感知')
  }
  for (const item of s.items.filter((i) => !i.holderId)) {
    const spec = ITEM_TYPES[item.kind],
      p = adults
        .filter((p) => !equipmentOf(s, p.id)?.[spec.slot])
        .sort((a, b) => {
          const benefit = (p: Resident) => {
            const stat = ROOM_TYPES[s.rooms.find((r) => r.id === p.roomId)?.kind ?? 'lift'].stat
            return stat ? (spec.bonus[stat] ?? 0) : 0
          }
          return benefit(b) - benefit(a)
        })[0]
    if (p) act({ type: 'equipItem', itemId: item.id, residentId: p.id }, '库存装备派发')
  }
  if (!rooms('storageRoom').length || s.resources.credits < reserve + 85) return
  const catalog: ItemKind[] =
    c.goal === 'equipment'
      ? ['workGloves', 'surveyCoat', 'signalPistol', 'arcCarbine', 'valleyMantle', 'beaconCaster']
      : ['workGloves', 'surveyCoat']
  const target = c.goal === 'equipment' ? 2 * adults.length : Math.min(8, adults.length)
  if (s.items.length < target && itemStorage(s).used < itemStorage(s).capacity) {
    const kind = catalog[(s.items.length - 1) % catalog.length]
    act({ type: 'orderItem', kind }, '按装备预算订领')
  }
}

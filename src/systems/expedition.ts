import { EXPLORATION, ROOM_TYPES } from '../config/balance'
import type { Expedition, ExpeditionReceipt, ExpeditionAction, State, Result } from '../core/types'
import { residentRadar } from './attributes'
import { equipmentOf, weaponDamage } from './equipment'
import { isAway } from './expedition-presence'
import { cargoIntake } from './expedition-cargo'
import { isProductionRoom, maxHP, staff } from './metrics'
import { canRescue } from './population'
import { allocateId, note, random } from './shared'

function recentDepartures(state: State) {
  const cutoff = state.lastTick - EXPLORATION.windowSeconds * 1000
  return state.expeditionDepartures.filter(time => time > cutoff)
}

export function dispatchQuote(state: State, residentId: string, durationSeconds: number, kits: number) {
  const person = state.residents.find(p => p.id === residentId)
  const maxKits = Math.min(EXPLORATION.maxKits, state.medical.kits)
  const room = person?.roomId ? state.rooms.find(r => r.id === person.roomId) : null
  const post = room ? { name: ROOM_TYPES[room.kind].name, workers: staff(state, room).length,
    production: isProductionRoom(room), training: Boolean(ROOM_TYPES[room.kind].trainingStat) } : null
  function reason() {
    if (!person) return '未找到该居民'
    if (state.expeditions.some(t => t.residentId === residentId)) return '请先结束本次外勤并领取行囊'
    if (person.hp <= 0) return '已故居民无法外出'
    if (person.adultAt !== null) return '成年后才能外出'
    if (person.pregnancy) return '怀孕期间不能外出'
    if (state.pairs.some(p => p.motherId === residentId || p.fatherId === residentId)) return '请先结束配对'
    if (person.hp <= maxHP(person) * EXPLORATION.retreatThreshold) return '请先治疗伤势'
    if (!EXPLORATION.durations.some(t => t === durationSeconds)) return '请选择有效探索时限'
    if (!Number.isInteger(kits) || kits < 0 || kits > maxKits) return '随行医疗包超出库存或携带上限'
    if (state.expeditions.length >= EXPLORATION.maxConcurrent) return '外勤名额已满'
    if (state.residents.filter(p => p !== person && canRescue(p) && !isAway(state,p.id)).length < EXPLORATION.minimumHomeAdults)
      return '前哨至少需留守 ' + EXPLORATION.minimumHomeAdults + ' 名可行动成年人'
    if (recentDepartures(state).length >= EXPLORATION.maxDepartures) return '最近 24 小时派遣次数已满'
    if (state.resources.credits < EXPLORATION.cost) return '整备建设券不足'
    return null
  }
  return {
    residentId, durationSeconds, cost: EXPLORATION.cost, maxKits, homeKits: state.medical.kits, post, reason: reason(),
    equipment: structuredClone(equipmentOf(state, residentId)), damage: weaponDamage(state, residentId),
    hp: person?.hp ?? 0, maxHP: person ? maxHP(person) : 0, stats: residentRadar(state,residentId),
  }
}

export function dispatchExpedition(state: State, action: Extract<ExpeditionAction,{type:'dispatchExpedition'}>): Result {
  const {residentId, durationSeconds, kits} = action
  const quote = dispatchQuote(state, residentId, durationSeconds, kits)
  if (quote.reason) return { ok:false, message:quote.reason }
  const person = state.residents.find(p => p.id === residentId)!
  const trip: Expedition = {
    id: allocateId(state, 'x'), residentId, phase:'exploring',
    seed: Math.floor(random(state) * 0x100000000), startedAt: state.lastTick, durationSeconds,
    elapsedSeconds:0, remainingSeconds:EXPLORATION.eventSeconds, events:0, kits,
    credits:0, loot:[], enemy:null, log:[{time:state.lastTick,text:'离开前哨，开始探索'}],
  }
  state.expeditionDepartures = [...recentDepartures(state),state.lastTick]
  state.medical.kits -= kits
  state.resources.credits -= quote.cost
  person.roomId = null
  person.trainingSeconds = 0
  person.awaitingAssignment = false
  state.expeditions.push(trip)
  const message = person.name + ' 已携带 ' + kits + ' 包药出发探索'
  note(state,message)
  return {ok:true,message}
}

function view(state: State, trip: Expedition) {
  const person = state.residents.find(p => p.id === trip.residentId)!
  // ETA if recalled now, actual remaining transit, or time to recover a body.
  const etaSeconds = trip.phase === 'returning' ? trip.remainingSeconds : trip.phase === 'arrived' ? 0
    : trip.phase === 'dead' ? EXPLORATION.recoverySeconds : Math.ceil(trip.elapsedSeconds * EXPLORATION.returnFraction)
  return {
    intake: trip.phase === 'arrived' ? cargoIntake(state, trip) : null,
    ...structuredClone(trip), name: person.name, hp: person.hp, maxHP: maxHP(person), etaSeconds,
    equipment: structuredClone(equipmentOf(state,person.id)), damage: weaponDamage(state,person.id), stats: residentRadar(state,person.id),
  }
}

export function expeditionStatus(state: State, tripId: string) {
  const trip = state.expeditions.find(t => t.id === tripId)
  return trip ? view(state,trip) : null
}
export function expeditionList(state: State) {
  return state.expeditions.map(t => view(state,t))
}

export function expeditionCommits(previous: State, next: State, receipt?: ExpeditionReceipt) {
  const ids = new Set([...previous.expeditions, ...next.expeditions].map(t => t.id))
  return Array.from(ids).flatMap(tripId => {
    const a = previous.expeditions.find(t => t.id === tripId)
    const b = next.expeditions.find(t => t.id === tripId)
    if (a && b && a.phase === b.phase && a.events === b.events && a.kits === b.kits &&
        a.credits === b.credits && a.loot.length === b.loot.length && a.enemy?.hp === b.enemy?.hp &&
        (a.phase !== 'combat' || previous.residents.find(p => p.id === a.residentId)?.hp === next.residents.find(p => p.id === b.residentId)?.hp))
      return []
    return [{tripId, residentId:(b ?? a)!.residentId, previousPhase:a?.phase ?? null, phase:b?.phase ?? null, time:next.lastTick,
      ...(receipt?.tripId === tripId ? { receipt } : {})}]
  })
}

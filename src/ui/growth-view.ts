import type { Action, Controller, Kind, Resident, Resource, Result, Room, Stat, State } from '../core/types'
import * as balanceModule from '../config/balance'
import * as gameModule from '../systems/game'

export type PresentationKind = Kind | 'strengthRoom'
export type GearKind = 'workGloves'

export interface GearView {
  kind: GearKind
  holderId: string | null
}

export interface StatBreakdown {
  base: number
  bonus: number
  effective: number
}

export type TrainingStatusKind = 'unassigned' | 'max' | 'fire' | 'ready' | 'noPower' | 'active'

export interface TrainingView {
  status: TrainingStatusKind
  elapsedSeconds: number
  requiredSeconds: number
}

export type GrowthAction =
  | { type: 'equip'; residentId: string }
  | { type: 'unequip'; residentId: string }
  | { type: 'claimTraining'; residentId: string }

export type PresentationAction =
  | Action
  | GrowthAction
  | { type: 'build'; kind: PresentationKind; x: number; y: number }

export type PresentationRoom = Omit<Room, 'kind'> & { kind: PresentationKind }

export type PresentationResident = Resident & { trainingSeconds?: number }

export type PresentationState = Omit<State, 'version' | 'rooms' | 'residents'> & {
  version: number
  rooms: PresentationRoom[]
  residents: PresentationResident[]
  gear?: GearView
}

export interface PresentationController {
  state: () => PresentationState
  act: (action: PresentationAction) => Promise<Result>
  open: Controller['open']
  close: Controller['close']
  place: (kind: PresentationKind | null) => void
  zoom: Controller['zoom']
  home: Controller['home']
  focus: Controller['focus']
  toast: Controller['toast']
  save: Controller['save']
  exportSave: Controller['exportSave']
  importSave: Controller['importSave']
  restart: Controller['restart']
}

export interface RoomSpecView {
  name: string
  resource: Resource | null
  stat: Stat | null
  maxLevel: number
  cost: number
  baseYield: number
  baseSeconds: number
  storage: number
  draw: number
}

export interface GearSpecView {
  name: string
  icon: string
  stat: Stat
  bonus: number
}

export interface GrowthViewAdapter {
  gear?: (state: PresentationState) => GearView | null
  statBreakdown?: (state: PresentationState, residentId: string, stat: Stat) => StatBreakdown | null
  trainingStatus?: (state: PresentationState, residentId: string) => TrainingView | null
  enableStrengthBuild?: boolean
  buildCost?: (state: PresentationState, kind: PresentationKind) => number
  canBuild?: (state: PresentationState, kind: PresentationKind, x: number, y: number) => boolean
  isPowered?: (state: PresentationState, room: PresentationRoom) => boolean
  unpoweredRooms?: (state: PresentationState) => Set<string>
  roomStatus?: (state: PresentationState, room: PresentationRoom) => string
}

interface ModelGrowthExports {
  statBreakdown?: (state: State, residentId: string, stat: Stat) => StatBreakdown | null
  trainingStatus?: (state: State, residentId: string) => TrainingView | null
}

interface BalanceGrowthExports {
  GEAR_TYPES?: Record<string, GearSpecView | undefined>
  RULES: typeof balanceModule.RULES & {
    growth?: {
      effectiveLimit?: number
      trainingStat?: Stat
    }
  }
}

const STRENGTH_DISPLAY_FALLBACK: RoomSpecView = {
  name: '力量训练室',
  resource: null,
  stat: null,
  maxLevel: 1,
  cost: 150,
  baseYield: 0,
  baseSeconds: 0,
  storage: 0,
  draw: 0.04,
}

const GLOVES_DISPLAY_FALLBACK: GearSpecView = {
  name: '工作手套',
  icon: 'workGloves',
  stat: 'S',
  bonus: 2,
}

const modelGrowth = gameModule as unknown as ModelGrowthExports
const balanceGrowth = balanceModule as unknown as BalanceGrowthExports
const roomTypesMap = balanceModule.ROOM_TYPES as unknown as Record<string, RoomSpecView | undefined>

export function hasModelRoomKind(kind: PresentationKind): boolean {
  return Object.hasOwn(roomTypesMap, kind)
}

export function roomSpec(kind: PresentationKind): RoomSpecView {
  return roomTypesMap[kind] ?? STRENGTH_DISPLAY_FALLBACK
}

export function gearSpec(kind: GearKind): GearSpecView {
  return balanceGrowth.GEAR_TYPES?.[kind] ?? GLOVES_DISPLAY_FALLBACK
}

export function trainingTargetStat(): Stat {
  return balanceGrowth.RULES.growth?.trainingStat ?? 'S'
}

export function baseStatLimit(): number {
  return balanceModule.RULES.people.statLimit
}

export function effectiveStatLimit(): number {
  return balanceGrowth.RULES.growth?.effectiveLimit ?? 12
}

export function readState(c: Controller | PresentationController): PresentationState {
  return c.state() as PresentationState
}

export function dispatchAction(
  c: Controller | PresentationController,
  action: PresentationAction
): Promise<Result> {
  return (c.act as (a: PresentationAction) => Promise<Result>)(action)
}

export function placeRoomKind(
  c: Controller | PresentationController,
  kind: PresentationKind | null
): void {
  ;(c.place as (k: PresentationKind | null) => void)(kind)
}

function modelCompatibleState(state: PresentationState): State {
  if (state.rooms.every((r) => hasModelRoomKind(r.kind))) return state as unknown as State
  return {
    ...state,
    rooms: state.rooms.filter((r) => hasModelRoomKind(r.kind)),
  } as unknown as State
}

export function readGear(state: PresentationState, adapter?: GrowthViewAdapter): GearView | null {
  if (adapter?.gear) return adapter.gear(state)
  return state.gear ?? null
}

export function queryStatBreakdown(
  state: PresentationState,
  residentId: string,
  stat: Stat,
  adapter?: GrowthViewAdapter
): StatBreakdown | null {
  if (adapter?.statBreakdown) return adapter.statBreakdown(state, residentId, stat)
  if (modelGrowth.statBreakdown) return modelGrowth.statBreakdown(modelCompatibleState(state), residentId, stat)
  const person = state.residents.find((p) => p.id === residentId)
  if (!person) return null
  const value = person.stats[stat]
  return { base: value, bonus: 0, effective: value }
}

export function queryTrainingStatus(
  state: PresentationState,
  residentId: string,
  adapter?: GrowthViewAdapter
): TrainingView | null {
  if (adapter?.trainingStatus) return adapter.trainingStatus(state, residentId)
  if (modelGrowth.trainingStatus) return modelGrowth.trainingStatus(modelCompatibleState(state), residentId)
  const person = state.residents.find((p) => p.id === residentId)
  if (!person) return null
  return { status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
}

export function isStrengthBuildEnabled(adapter?: GrowthViewAdapter): boolean {
  return Boolean(adapter?.enableStrengthBuild || hasModelRoomKind('strengthRoom'))
}

export function queryBuildCost(
  state: PresentationState,
  kind: PresentationKind,
  adapter?: GrowthViewAdapter
): number {
  if (adapter?.buildCost) return adapter.buildCost(state, kind)
  if (hasModelRoomKind(kind)) return gameModule.buildCost(modelCompatibleState(state), kind as Kind)
  return roomSpec(kind).cost
}

export function queryCanBuild(
  state: PresentationState,
  kind: PresentationKind,
  x: number,
  y: number,
  adapter?: GrowthViewAdapter
): boolean {
  if (adapter?.canBuild) return adapter.canBuild(state, kind, x, y)
  if (!hasModelRoomKind(kind)) return false
  return gameModule.canBuild(modelCompatibleState(state), kind as Kind, x, y)
}

export function queryRoomWidth(room: Pick<PresentationRoom, 'kind' | 'size'>): number {
  return gameModule.roomWidth(room as Pick<Room, 'kind' | 'size'>)
}

export function queryCapacity(state: PresentationState) {
  return gameModule.capacity(modelCompatibleState(state))
}

export function queryConsumption(state: PresentationState) {
  return gameModule.consumption(modelCompatibleState(state))
}

export function queryReserves(state: PresentationState, demand?: Record<Resource, number>) {
  return gameModule.reserves(modelCompatibleState(state), demand)
}

export function queryUnpoweredRooms(state: PresentationState, adapter?: GrowthViewAdapter): Set<string> {
  if (adapter?.unpoweredRooms) return adapter.unpoweredRooms(state)
  return gameModule.unpoweredRooms(modelCompatibleState(state))
}

export function queryIsPowered(
  state: PresentationState,
  room: PresentationRoom,
  adapter?: GrowthViewAdapter
): boolean {
  if (adapter?.isPowered) return adapter.isPowered(state, room)
  return !queryUnpoweredRooms(state, adapter).has(room.id)
}

export function queryRoomStatus(
  state: PresentationState,
  room: PresentationRoom,
  adapter?: GrowthViewAdapter
): string {
  if (adapter?.roomStatus) return adapter.roomStatus(state, room)
  if (hasModelRoomKind(room.kind)) {
    const status = gameModule.roomStatus(modelCompatibleState(state), room as Room)
    if (status) return status
  }
  if (state.incidents.some((i) => i.roomId === room.id)) return '火灾中'
  if (!queryIsPowered(state, room, adapter)) return '停电'
  if (room.kind === 'strengthRoom') {
    return state.residents.some((p) => p.roomId === room.id) ? '训练中' : '待分配'
  }
  return '运行中'
}

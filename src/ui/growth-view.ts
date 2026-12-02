import type { TestCommand, Action, Controller, Kind, Resident, Resource, Result, Room, Stat, State } from '../core/types'
import * as balanceModule from '../config/balance'
import * as gameModule from '../systems/game'

export type TrainingRoomKind =
  | 'strengthRoom'
  | 'perceptionRoom'
  | 'agilityRoom'
  | 'intelligenceRoom'
  | 'enduranceRoom'
  | 'charismaRoom'
  | 'luckRoom'

export type PresentationKind = Kind | TrainingRoomKind
export type GearKind = 'workGloves'
export type Sex = 'female' | 'male'
export type LifePhase = 'dead' | 'adult' | 'pairing' | 'pregnant' | 'birthReady' | 'child'
export type BirthBlock = 'raid' | 'infestation' | 'fire' | 'full' | null
export type PairReasonKind =
  | 'dead'
  | 'raid'
  | 'infestation'
  | 'missing'
  | 'sameResident'
  | 'child'
  | 'sex'
  | 'busy'
  | 'kin'
  | 'quarters'
  | 'fire'
  | 'noPower'

export interface GearView {
  kind: GearKind
  holderId: string | null
}

export interface StatBreakdown {
  base: number
  bonus: number
  effective: number
}

export type TrainingStatusKind = 'raid' | 'infestation' | 'unassigned' | 'max' | 'fire' | 'ready' | 'noPower' | 'active'

export interface TrainingView {
  stat?: Stat | null
  status: TrainingStatusKind
  elapsedSeconds: number
  requiredSeconds: number
}

export interface PairView {
  motherId: string
  fatherId: string
  elapsedSeconds: number
}

export interface LifeStatusView {
  phase: LifePhase
  partnerId: string | null
  remainingSeconds: number
  canAssign: boolean
  canRescue: boolean
  birthBlock: BirthBlock
}

export interface PopulationStatusView {
  count: number
  capacity: number
  peak: number
}

export interface BuildingUnlockView {
  required: number
  peak: number
  unlocked: boolean
}

export type GrowthAction =
  | { type: 'equip'; residentId: string }
  | { type: 'unequip'; residentId: string }
  | { type: 'claimTraining'; residentId: string }

export type PopulationAction =
  | { type: 'startPair'; motherId: string; fatherId: string }
  | { type: 'cancelPair'; residentId: string }
  | { type: 'giveBirth'; motherId: string }

export type PresentationAction =
  | Action
  | GrowthAction
  | PopulationAction
  | { type: 'build'; kind: PresentationKind; x: number; y: number }

export type PresentationRoom = Omit<Room, 'kind'> & { kind: PresentationKind }

export type PresentationResident = Omit<
  Resident,
  'trainingSeconds' | 'sex' | 'parents' | 'adultAt' | 'pregnancy' | 'awaitingAssignment'
> & {
  awaitingAssignment?: boolean
  trainingSeconds?: number
  training?: Partial<Record<Stat, number>>
  sex?: Sex
  parents?: [string, string] | null
  adultAt?: number | null
  pregnancy?: { fatherId: string; dueAt: number } | null
}

export type PresentationState = Omit<State, 'version' | 'rooms' | 'residents' | 'items' | 'medical'> & {
  version: number
  rooms: PresentationRoom[]
  residents: PresentationResident[]
  items?: State['items']
  medical?: State['medical']
  gear?: GearView
  peakPopulation?: number
  pairs?: PairView[]
}

export type { TestCommand } from '../core/types'

export interface RadarAxisView extends StatBreakdown {
  stat: Stat
  label: string
}

export interface ResidentRadarView {
  max: number
  axes: RadarAxisView[]
}

export interface PresentationController {
  testCommand?: (command: TestCommand) => Promise<Result>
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
  unlockPopulation?: number
  trainingStat?: Stat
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
  portraitIndex?: (person: Pick<PresentationResident, 'sex' | 'look'>) => number
  residentRadar?: (state: PresentationState, residentId: string) => ResidentRadarView | null
  trainingStatus?: (state: PresentationState, residentId: string) => TrainingView | null
  lifeStatus?: (state: PresentationState, residentId: string) => LifeStatusView | null
  pairReason?: (state: PresentationState, motherId: string, fatherId: string) => PairReasonKind | null
  populationStatus?: (state: PresentationState) => PopulationStatusView
  buildingUnlock?: (state: PresentationState, kind: PresentationKind) => BuildingUnlockView | null
  enableStrengthBuild?: boolean
  enablePopulationV03?: boolean
  buildCost?: (state: PresentationState, kind: PresentationKind) => number
  canBuild?: (state: PresentationState, kind: PresentationKind, x: number, y: number) => boolean
  isPowered?: (state: PresentationState, room: PresentationRoom) => boolean
  unpoweredRooms?: (state: PresentationState) => Set<string>
  roomStatus?: (state: PresentationState, room: PresentationRoom) => string
}

interface ModelPopulationExports {
  statBreakdown?: (state: State, residentId: string, stat: Stat) => StatBreakdown | null
  portraitIndex?: (person: { sex: Sex; look: number }) => number
  residentRadar?: (state: State, residentId: string) => ResidentRadarView | null
  trainingStatus?: (state: State, residentId: string) => TrainingView | null
  lifeStatus?: (state: State, residentId: string) => LifeStatusView | null
  pairReason?: (state: State, motherId: string, fatherId: string) => PairReasonKind | null
  populationStatus?: (state: State) => PopulationStatusView
  buildingUnlock?: (state: State, kind: Kind) => BuildingUnlockView | null
}

interface BalancePopulationExports {
  GEAR_TYPES?: Record<string, GearSpecView | undefined>
  RULES: typeof balanceModule.RULES & {
    growth?: {
      effectiveLimit?: number
      trainingStat?: Stat
      secondsPerRank?: number
    }
    population?: {
      pairSeconds?: number
      pregnancyMs?: number
      childMs?: number
    }
  }
}

function makeTrainingSpec(name: string, trainingStat: Stat, unlockPopulation: number): RoomSpecView {
  return {
    name,
    trainingStat,
    unlockPopulation,
    resource: null,
    stat: null,
    maxLevel: 1,
    cost: 150,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0.04,
  }
}

export const TRAINING_ROOM_KINDS: readonly TrainingRoomKind[] = [
  'strengthRoom',
  'perceptionRoom',
  'agilityRoom',
  'intelligenceRoom',
  'enduranceRoom',
  'charismaRoom',
  'luckRoom',
] as const

const TRAINING_SPECS_FALLBACK: Record<TrainingRoomKind, RoomSpecView> = {
  strengthRoom: makeTrainingSpec('力量训练室', 'S', 6),
  perceptionRoom: makeTrainingSpec('感知训练室', 'P', 8),
  agilityRoom: makeTrainingSpec('敏捷训练室', 'A', 10),
  intelligenceRoom: makeTrainingSpec('智力训练室', 'I', 12),
  enduranceRoom: makeTrainingSpec('耐力训练室', 'E', 14),
  charismaRoom: makeTrainingSpec('魅力训练室', 'C', 16),
  luckRoom: makeTrainingSpec('幸运训练室', 'L', 18),
}

const DEFAULT_UNLOCK_POPULATION: Record<PresentationKind, number> = {
  medbay: 10,
  storageRoom: 8,
  entrance: 0,
  lift: 0,
  power: 0,
  quarters: 0,
  diner: 4,
  water: 5,
  strengthRoom: 6,
  perceptionRoom: 8,
  agilityRoom: 10,
  intelligenceRoom: 12,
  enduranceRoom: 14,
  charismaRoom: 16,
  luckRoom: 18,
}

const GLOVES_DISPLAY_FALLBACK: GearSpecView = {
  name: '工作手套',
  icon: 'workGloves',
  stat: 'S',
  bonus: 2,
}

const modelExports = gameModule as unknown as ModelPopulationExports
const balanceExports = balanceModule as unknown as BalancePopulationExports
const roomTypesMap = balanceModule.ROOM_TYPES as unknown as Record<string, RoomSpecView | undefined>

export function isTrainingRoomKind(kind: PresentationKind | string | undefined): kind is TrainingRoomKind {
  return Boolean(kind && (TRAINING_ROOM_KINDS as readonly string[]).includes(kind))
}

export function hasModelRoomKind(kind: PresentationKind): boolean {
  return Object.hasOwn(roomTypesMap, kind)
}

export function roomSpec(kind: PresentationKind): RoomSpecView {
  const fromModel = roomTypesMap[kind]
  if (fromModel) {
    if (isTrainingRoomKind(kind) && !fromModel.trainingStat) {
      return {
        ...fromModel,
        trainingStat: TRAINING_SPECS_FALLBACK[kind].trainingStat,
        unlockPopulation: fromModel.unlockPopulation ?? DEFAULT_UNLOCK_POPULATION[kind],
      }
    }
    return fromModel
  }
  if (isTrainingRoomKind(kind)) return TRAINING_SPECS_FALLBACK[kind]
  return TRAINING_SPECS_FALLBACK.strengthRoom
}

export function roomTrainingStat(kind: PresentationKind | undefined): Stat | null {
  if (!kind) return null
  const spec = roomSpec(kind)
  if (spec.trainingStat) return spec.trainingStat
  if (isTrainingRoomKind(kind)) return TRAINING_SPECS_FALLBACK[kind].trainingStat!
  return null
}

export function gearSpec(kind: GearKind): GearSpecView {
  return balanceExports.GEAR_TYPES?.[kind] ?? GLOVES_DISPLAY_FALLBACK
}

export function trainingTargetStat(kind?: PresentationKind): Stat {
  return roomTrainingStat(kind) ?? balanceExports.RULES.growth?.trainingStat ?? 'S'
}

export function pairRequiredSeconds(): number {
  return balanceExports.RULES.population?.pairSeconds ?? 60
}

export function baseStatLimit(): number {
  return balanceModule.RULES.people.statLimit
}

export function effectiveStatLimit(): number {
  return balanceExports.RULES.growth?.effectiveLimit ?? 12
}

export function isStrengthBuildEnabled(adapter?: GrowthViewAdapter): boolean {
  return Boolean(
    adapter?.enableStrengthBuild ||
      adapter?.enablePopulationV03 ||
      hasModelRoomKind('strengthRoom')
  )
}

export function isPopulationV03Enabled(
  state: PresentationState,
  adapter?: GrowthViewAdapter
): boolean {
  return Boolean(
    adapter?.enablePopulationV03 ||
      adapter?.lifeStatus ||
      adapter?.pairReason ||
      adapter?.populationStatus ||
      adapter?.buildingUnlock ||
      hasModelRoomKind('perceptionRoom') ||
      state.version >= 3 ||
      typeof state.peakPopulation === 'number' ||
      Array.isArray(state.pairs) ||
      state.residents.some((p) => p.sex !== undefined || p.adultAt !== undefined || p.pregnancy !== undefined)
  )
}

export function readState(c: Controller | PresentationController): PresentationState {
  const state = c.state() as PresentationState
  if (Array.isArray(state.items)) return state
  // Legacy preview harnesses keep gear in their original snapshots. Supply a read-only model input.
  const items: State['items'] = state.gear ? [{ ...state.gear, id: 'preview-gloves' }] : []
  return { ...state, version: Math.min(3, state.version), items }
}

export function getTestCommand(
  c: Controller | PresentationController
): ((command: TestCommand) => Promise<Result>) | undefined {
  const candidate = (c as PresentationController).testCommand
  return typeof candidate === 'function' ? candidate.bind(c) : undefined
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

/**
 * Maps preview-only training room kinds onto strengthRoom when running on a v2 baseline
 * so geometry, connectivity, workerCap (2 * size), and power draw (0.04 * size) stay exact.
 */
function modelCompatibleState(state: PresentationState): State {
  if (state.rooms.every((r) => hasModelRoomKind(r.kind))) return state as unknown as State
  const fallbackKind: Kind = hasModelRoomKind('strengthRoom') ? ('strengthRoom' as Kind) : 'quarters'
  return {
    ...state,
    rooms: state.rooms.map((r) =>
      hasModelRoomKind(r.kind) ? r : { ...r, kind: isTrainingRoomKind(r.kind) ? fallbackKind : 'quarters' }
    ),
  } as unknown as State
}

function hasV3ModelRuntime(state: PresentationState): boolean {
  return (
    typeof state.peakPopulation === 'number' &&
    Array.isArray(state.pairs) &&
    state.residents.every((p) => p.sex === 'female' || p.sex === 'male')
  )
}

export function readGear(state: PresentationState, adapter?: GrowthViewAdapter): GearView | null {
  if (adapter?.gear) return adapter.gear(state)
  return state.gear ?? null
}

export function queryPortraitIndex(
  person: Pick<PresentationResident, 'sex' | 'look'>,
  adapter?: GrowthViewAdapter
): number {
  if (adapter?.portraitIndex) return adapter.portraitIndex(person)
  if (modelExports.portraitIndex && (person.sex === 'female' || person.sex === 'male')) {
    return modelExports.portraitIndex({ sex: person.sex, look: person.look })
  }
  const normalized = ((Math.trunc(person.look) % 6) + 6) % 6
  if (person.sex === 'female' || person.sex === 'male') {
    const pair = Math.floor(normalized / 2)
    return pair * 2 + (person.sex === 'female' ? 1 : 0)
  }
  return normalized
}

export function queryStatBreakdown(
  state: PresentationState,
  residentId: string,
  stat: Stat,
  adapter?: GrowthViewAdapter
): StatBreakdown | null {
  if (adapter?.statBreakdown) return adapter.statBreakdown(state, residentId, stat)
  if (modelExports.statBreakdown)
    return modelExports.statBreakdown(modelCompatibleState(state), residentId, stat)
  const person = state.residents.find((p) => p.id === residentId)
  if (!person) return null
  const value = person.stats[stat]
  return { base: value, bonus: 0, effective: value }
}

const RADAR_STATS: readonly Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']

export function queryResidentRadar(
  state: PresentationState,
  residentId: string,
  adapter?: GrowthViewAdapter
): ResidentRadarView | null {
  if (adapter?.residentRadar) return adapter.residentRadar(state, residentId)
  if (modelExports.residentRadar && !adapter?.statBreakdown) {
    return modelExports.residentRadar(modelCompatibleState(state), residentId)
  }
  const person = state.residents.find((p) => p.id === residentId)
  if (!person) return null
  return {
    max: effectiveStatLimit(),
    axes: RADAR_STATS.map((stat) => {
      const breakdown = queryStatBreakdown(state, residentId, stat, adapter) ?? {
        base: person.stats[stat],
        bonus: 0,
        effective: person.stats[stat],
      }
      return {
        stat,
        label: balanceModule.STAT_NAMES[stat],
        ...breakdown,
      }
    }),
  }
}

export function queryTrainingStatus(
  state: PresentationState,
  residentId: string,
  adapter?: GrowthViewAdapter
): TrainingView | null {
  const person = state.residents.find((p) => p.id === residentId)
  const assigned = person ? state.rooms.find((r) => r.id === person.roomId) : undefined
  const inferredStat = roomTrainingStat(assigned?.kind)

  if (adapter?.trainingStatus) {
    const res = adapter.trainingStatus(state, residentId)
    if (!res) return null
    return { ...res, stat: res.stat !== undefined ? res.stat : inferredStat }
  }
  if (person && assigned && isTrainingRoomKind(assigned.kind) && !hasModelRoomKind(assigned.kind)) {
    const stat = inferredStat!
    if (person.stats[stat] >= baseStatLimit()) {
      return { stat, status: 'max', elapsedSeconds: 0, requiredSeconds: 0 }
    }
    const secondsPerRank = balanceExports.RULES.growth?.secondsPerRank ?? 60
    const requiredSeconds = secondsPerRank * (person.stats[stat] + 1)
    const elapsedSeconds = person.trainingSeconds ?? 0
    let status: TrainingStatusKind = 'active'
    if (state.incidents.some((i) => i.roomId === assigned.id)) status = 'fire'
    else if (elapsedSeconds >= requiredSeconds) status = 'ready'
    else if (!queryIsPowered(state, assigned, adapter)) status = 'noPower'
    return { stat, status, elapsedSeconds, requiredSeconds }
  }
  if (modelExports.trainingStatus) {
    const res = modelExports.trainingStatus(modelCompatibleState(state), residentId)
    if (!res) return null
    return { ...res, stat: res.stat !== undefined ? res.stat : inferredStat }
  }
  if (!person) return null
  return { stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
}

export function queryPopulationStatus(
  state: PresentationState,
  adapter?: GrowthViewAdapter
): PopulationStatusView {
  if (adapter?.populationStatus) return adapter.populationStatus(state)
  if (modelExports.populationStatus && hasV3ModelRuntime(state)) {
    return modelExports.populationStatus(modelCompatibleState(state))
  }
  const capacity = gameModule.populationCap(modelCompatibleState(state))
  const count = state.residents.length
  const peak = Math.max(state.peakPopulation ?? 0, count)
  return { count, capacity, peak }
}

export function queryBuildingUnlock(
  state: PresentationState,
  kind: PresentationKind,
  adapter?: GrowthViewAdapter
): BuildingUnlockView | null {
  if (kind === 'entrance') return null
  if (adapter?.buildingUnlock) return adapter.buildingUnlock(state, kind)
  if (modelExports.buildingUnlock && hasModelRoomKind(kind) && hasV3ModelRuntime(state)) {
    return modelExports.buildingUnlock(modelCompatibleState(state), kind as Kind)
  }
  const pop = queryPopulationStatus(state, adapter)
  const required = roomSpec(kind).unlockPopulation ?? DEFAULT_UNLOCK_POPULATION[kind] ?? 0
  return { required, peak: pop.peak, unlocked: pop.peak >= required }
}

export function queryLifeStatus(
  state: PresentationState,
  residentId: string,
  adapter?: GrowthViewAdapter
): LifeStatusView | null {
  if (adapter?.lifeStatus) return adapter.lifeStatus(state, residentId)
  if (modelExports.lifeStatus && hasV3ModelRuntime(state)) {
    return modelExports.lifeStatus(modelCompatibleState(state), residentId)
  }
  const person = state.residents.find((p) => p.id === residentId)
  if (!person) return null
  const isChild = person.adultAt != null
  if (isChild) {
    const remainingSeconds = Math.max(0, Math.ceil((person.adultAt! - state.lastTick) / 1000))
    return {
      phase: 'child',
      partnerId: null,
      remainingSeconds,
      canAssign: false,
      canRescue: false,
      birthBlock: null,
    }
  }
  if (person.pregnancy) {
    const remainingSeconds = Math.max(0, Math.ceil((person.pregnancy.dueAt - state.lastTick) / 1000))
    const phase: LifePhase = remainingSeconds > 0 ? 'pregnant' : 'birthReady'
    let birthBlock: BirthBlock = null
    if (phase === 'birthReady') {
      if (person.roomId && state.incidents.some((i) => i.roomId === person.roomId)) birthBlock = 'fire'
      else if (state.residents.length >= gameModule.populationCap(modelCompatibleState(state)))
        birthBlock = 'full'
    }
    return {
      phase,
      partnerId: person.pregnancy.fatherId,
      remainingSeconds,
      canAssign: true,
      canRescue: false,
      birthBlock,
    }
  }
  const pair = state.pairs?.find((pr) => pr.motherId === residentId || pr.fatherId === residentId)
  if (pair) {
    return {
      phase: 'pairing',
      partnerId: pair.motherId === residentId ? pair.fatherId : pair.motherId,
      remainingSeconds: Math.max(0, pairRequiredSeconds() - pair.elapsedSeconds),
      canAssign: true,
      canRescue: true,
      birthBlock: null,
    }
  }
  return {
    phase: 'adult',
    partnerId: null,
    remainingSeconds: 0,
    canAssign: true,
    canRescue: true,
    birthBlock: null,
  }
}

function isCloseKinFallback(
  state: PresentationState,
  a: PresentationResident,
  b: PresentationResident
): boolean {
  if (a.parents?.some((pid) => b.parents?.includes(pid))) return true
  const byId = new Map(state.residents.map((p) => [p.id, p]))
  const descendsFrom = (child: PresentationResident, targetId: string): boolean => {
    const queue = [...(child.parents ?? [])]
    const visited = new Set<string>()
    while (queue.length > 0 && visited.size < 128) {
      const cur = queue.pop()!
      if (cur === targetId) return true
      if (visited.has(cur)) continue
      visited.add(cur)
      const parent = byId.get(cur)
      if (parent?.parents) queue.push(...parent.parents)
    }
    return false
  }
  return descendsFrom(a, b.id) || descendsFrom(b, a.id)
}

export function queryPairReason(
  state: PresentationState,
  motherId: string,
  fatherId: string,
  adapter?: GrowthViewAdapter
): PairReasonKind | null {
  if (adapter?.pairReason) return adapter.pairReason(state, motherId, fatherId)
  if (modelExports.pairReason && hasV3ModelRuntime(state)) {
    return modelExports.pairReason(modelCompatibleState(state), motherId, fatherId)
  }
  const mother = state.residents.find((p) => p.id === motherId)
  const father = state.residents.find((p) => p.id === fatherId)
  if (!mother || !father) return 'missing'
  if (mother.id === father.id) return 'sameResident'
  if (mother.adultAt != null || father.adultAt != null) return 'child'
  if (mother.sex !== 'female' || father.sex !== 'male') return 'sex'
  const pairs = state.pairs ?? []
  if (
    mother.pregnancy ||
    pairs.some(
      (pr) =>
        pr.motherId === motherId ||
        pr.fatherId === motherId ||
        pr.motherId === fatherId ||
        pr.fatherId === fatherId
    )
  ) {
    return 'busy'
  }
  if (isCloseKinFallback(state, mother, father)) return 'kin'
  const room = state.rooms.find((r) => r.id === mother.roomId)
  if (room?.kind !== 'quarters' || room.id !== father.roomId) return 'quarters'
  if (state.incidents.some((i) => i.roomId === room.id)) return 'fire'
  return queryIsPowered(state, room, adapter) ? null : 'noPower'
}

export function describePairReason(reason: PairReasonKind | null): string {
  switch (reason) {
    case null:
      return '可开始配对'
    case 'dead':
      return '已故居民不能配对'
    case 'raid':
    case 'infestation':
      return '居住区正在交战'
    case 'missing':
      return '居民不在册'
    case 'sameResident':
      return '不能选择同一名居民'
    case 'child':
      return '未成年居民不可配对'
    case 'sex':
      return '需一女一男成年居民配对'
    case 'busy':
      return '正在配对或已有身孕'
    case 'kin':
      return '近亲属不可配对'
    case 'quarters':
      return '须同处本间居住区'
    case 'fire':
      return '居住区起火，请先灭火'
    case 'noPower':
      return '居住区停电，恢复供电后可配对'
  }
}

export function queryBuildCost(
  state: PresentationState,
  kind: PresentationKind,
  adapter?: GrowthViewAdapter
): number {
  if (adapter?.buildCost) return adapter.buildCost(state, kind)
  if (hasModelRoomKind(kind)) return gameModule.buildCost(modelCompatibleState(state), kind as Kind)
  const spec = roomSpec(kind)
  const units = state.rooms
    .filter((r) => r.kind === kind)
    .reduce((sum, r) => sum + r.size, 0)
  return Math.ceil(spec.cost * (1 + units * balanceModule.RULES.economy.buildGrowth))
}

export function queryCanBuild(
  state: PresentationState,
  kind: PresentationKind,
  x: number,
  y: number,
  adapter?: GrowthViewAdapter
): boolean {
  if (adapter?.canBuild) return adapter.canBuild(state, kind, x, y)
  if (hasModelRoomKind(kind)) {
    const unlock = queryBuildingUnlock(state, kind, adapter)
    if (isPopulationV03Enabled(state, adapter) && unlock && !unlock.unlocked) return false
    return gameModule.canBuild(modelCompatibleState(state), kind as Kind, x, y)
  }
  if (!isPopulationV03Enabled(state, adapter)) return false
  const unlock = queryBuildingUnlock(state, kind, adapter)
  if (unlock && !unlock.unlocked) return false
  if (state.resources.credits < queryBuildCost(state, kind, adapter)) return false
  const proxyKind: Kind = hasModelRoomKind('strengthRoom') ? ('strengthRoom' as Kind) : 'quarters'
  const proxyState: State = {
    ...(modelCompatibleState(state) as unknown as Record<string, unknown>),
    resources: { ...state.resources, credits: 999_999 },
  } as unknown as State
  return gameModule.canBuild(proxyState, proxyKind, x, y)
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
  if (isTrainingRoomKind(room.kind)) {
    const stat = roomTrainingStat(room.kind)!
    const people = state.residents.filter((p) => p.roomId === room.id)
    if (!people.length) return '待分配'
    const trainees = people.filter((p) => p.stats[stat] < baseStatLimit())
    if (!trainees.length) return balanceModule.STAT_NAMES[stat] + '已满'
    if (trainees.some((p) => queryTrainingStatus(state, p.id, adapter)?.status === 'ready')) return '待领取'
    return queryIsPowered(state, room, adapter) ? '训练中' : '停电'
  }
  if (!queryIsPowered(state, room, adapter)) return '停电'
  return '运行中'
}

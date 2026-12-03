export type Kind = 'entrance' | 'lift' | 'power' | 'diner' | 'water' | 'quarters'
  | 'medbay' | 'storageRoom' | 'strengthRoom' | 'perceptionRoom' | 'agilityRoom' | 'intelligenceRoom' | 'enduranceRoom' | 'charismaRoom' | 'luckRoom'
export type Resource = 'power' | 'food' | 'water' | 'credits'
export type Product = Exclude<Resource, 'credits'> | 'kits'
export interface BatchSummary {
  rooms: { roomId: string; product: Product; amount: number; credits: number }[]
  received: Record<Product, number>
  credits: number
  skipped: { roomId: string; reason: 'full' | 'unfinished' | 'incident' | 'unselected' }[]
}
export type Stat = 'S' | 'P' | 'E' | 'C' | 'I' | 'A' | 'L'
export interface Gear {
  kind: 'workGloves'
  holderId: string | null
}
export type ItemKind = 'workGloves' | 'signalPistol' | 'arcCarbine' | 'beaconCaster' | 'surveyCoat' | 'valleyMantle'
export type EquipmentSlot = 'weapon' | 'outfit'
export type Rarity = 'common' | 'rare' | 'legendary'
export interface DamageRange {
  min: number
  max: number
}
export interface Item {
  id: string
  kind: ItemKind
  holderId: string | null
}
export type Equipment = Record<EquipmentSlot, Item | null>
export type EquipmentAction =
  | { type: 'orderItem'; kind: ItemKind }
  | { type: 'equipItem'; residentId: string; itemId: string }
  | { type: 'unequipItem'; residentId: string; slot: EquipmentSlot; itemId?: string }
  | { type: 'transferItem'; itemId: string; fromId: string; toId: string }
export interface StatBreakdown {
  base: number
  bonus: number
  effective: number
}
export interface TrainingView {
  stat: Stat | null
  status: 'unassigned' | 'max' | 'fire' | 'infestation' | 'raid' | 'ready' | 'noPower' | 'active'
  elapsedSeconds: number
  requiredSeconds: number
}
export type GrowthAction =
  | { type: 'equip'; residentId: string }
  | { type: 'unequip'; residentId: string }
  | { type: 'claimTraining'; residentId: string }

export interface Room {
  id: string
  kind: Kind
  x: number
  y: number
  size: number
  level: number
  progress: number
  heat: number
}
export type Sex = 'female' | 'male'
export interface Pair {
  motherId: string
  fatherId: string
  elapsedSeconds: number
}
export type PairReason = 'raid' | 'dead' | 'infestation' | 'missing' | 'sameResident' | 'child' | 'sex' | 'busy' | 'kin' | 'quarters' | 'fire' | 'noPower'
export interface LifeStatus {
  phase: 'dead' | 'adult' | 'pairing' | 'pregnant' | 'birthReady' | 'child'
  partnerId: string | null
  remainingSeconds: number
  canAssign: boolean
  canRescue: boolean
  birthBlock: 'raid' | 'infestation' | 'fire' | 'full' | null
}
export interface Resident {
  awaitingAssignment: boolean
  sex: Sex
  parents: [string, string] | null
  adultAt: number | null
  pregnancy: { fatherId: string; dueAt: number } | null
  id: string
  name: string
  look: number
  hp: number
  happiness: number
  level: number
  xp: number
  trainingSeconds: number
  stats: Record<Stat, number>
  roomId: string | null
}
export interface FireIncident {
  type: 'fire'
  roomId: string
  strength: number
  age: number
  spread: boolean
}
export type EnemyKind = 'shaleMite' | 'glowMoth'
export interface Enemy {
  id: string
  kind: EnemyKind
  hp: number
}
export interface InfestationIncident {
  type: 'infestation'
  roomId: string
  enemies: Enemy[]
  elapsedSeconds: number
}
export type Incident = FireIncident | InfestationIncident
export interface Raider {
  id: string
  kind: 'raider'
  hp: number
}
export interface Raid {
  id: string
  phase: 'warning' | 'breaching' | 'combat' | 'moving' | 'resolved'
  remaining: number
  gateHp: number
  gateMaxHp: number
  roomId: string
  targetId: string | null
  visited: string[]
  enemies: Raider[]
  deadIds: string[]
  moves: number
  outcome: 'repelled' | 'escaped' | null
}
export interface RaidReward {
  raidId: string
  credits: number
  item: ItemKind | null
}
export interface Expedition {
  id: string
  residentId: string
  phase: 'exploring' | 'encounter' | 'combat' | 'returning' | 'dead' | 'arrived'
  seed: number
  startedAt: number
  durationSeconds: number
  elapsedSeconds: number
  remainingSeconds: number
  events: number
  kits: number
  credits: number
  loot: ItemKind[]
  enemy: Enemy | null
  log: { time: number; text: string; damage?: number }[]
}
export type ExpeditionAction =
  | { type: 'dispatchExpedition'; residentId: string; durationSeconds: number; kits: number }
  | { type: 'recallExpedition'; tripId: string }
  | { type: 'recoverExpedition'; tripId: string }
  | { type: 'claimExpedition'; tripId: string }
export interface State {
  version: 7
  expeditions: Expedition[]
  expeditionDepartures: number[]
  raid: Raid | null
  raidRewards: RaidReward[]
  raidCooldown: number
  medical: { kits: number }
  peakPopulation: number
  pairs: Pair[]
  items: Item[]
  name: string
  started: number
  lastTick: number
  seed: number
  nextId: number
  rooms: Room[]
  residents: Resident[]
  resources: Record<Resource, number>
  incidents: Incident[]
  log: { time: number; text: string }[]
  tutorial: number
  recruitedAt: number
}
export type Action =
  | ExpeditionAction
  | GrowthAction
  | EquipmentAction
  | { type: 'collectBatch'; products?: Product[] }
  | { type: 'claimRaidReward'; raidId: string }
  | { type: 'heal'; residentId: string; expectedHp?: number }
  | { type: 'revive'; residentId: string }
  | { type: 'emergencyRescue'; residentId: string }
  | { type: 'startPair'; motherId: string; fatherId: string }
  | { type: 'cancelPair'; residentId: string }
  | { type: 'giveBirth'; motherId: string }
  | { type: 'build'; kind: Kind; x: number; y: number }
  | { type: 'upgrade'; roomId: string; expectedLevel?: number }
  | { type: 'demolish' | 'collect' | 'rush'; roomId: string }
  | { type: 'assign'; residentId: string; roomId: string | null }
  | { type: 'recruit' }
  | { type: 'guide'; step: number }
export interface ExpeditionReceipt {
  tripId: string
  residentId: string
  credits: number
  kits: number
  items: Pick<Item, 'id' | 'kind'>[]
  remaining: { credits: number; kits: number; loot: ItemKind[] }
}
export interface Result {
  expeditionReceipt?: ExpeditionReceipt
  ok: boolean
  message: string
  roomId?: string
  batch?: BatchSummary & { experience: { residentId: string; level: number; xp: number }[] }
}
export type View = 'build' | 'people' | 'log' | 'settings' | 'room' | 'resident' | 'storage'
export type TestCommand =
  | { type: 'triggerRaid'; kind: 'raider'; count: number }
  | { type: 'advanceRaidTo'; phase: Raid['phase'] }
  | { type: 'setGateHP'; hp: number }
  | { type: 'prepareRaidReward'; fullStorage: boolean }
  | { type: 'setCredits'; amount: number }
  | { type: 'generateResident' }
  | { type: 'adjustStat'; residentId: string; stat: Stat; delta: 1 | -1 }
  | { type: 'setStat'; residentId: string; stat: Stat; value: number }
  | { type: 'advanceTime'; seconds: number; mode: 'foreground' | 'offline' }
  | { type: 'triggerInfestation'; roomId: string; kind: EnemyKind; count: number }
  | { type: 'setHP'; residentId: string; value: number }
  | { type: 'adjustKits'; delta: number }
  | { type: 'generateItem'; kind: ItemKind }
  | { type: 'triggerFire'; roomId: string }
  | { type: 'resetTestSave'; confirm: true }

export interface Controller {
  testCommand?: (command: TestCommand) => Promise<Result>
  state: () => State
  act: (action: Action) => Promise<Result>
  open: (view: View, id?: string) => void
  close: () => void
  place: (kind: Kind | null) => void
  zoom: (factor: number) => void
  home: () => void
  focus: (id: string) => void
  toast: (message: string) => void
  save: () => Promise<void>
  exportSave: () => void
  importSave: (file: File) => Promise<void>
  restart: () => Promise<void>
}

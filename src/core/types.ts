export type Kind = 'entrance' | 'lift' | 'power' | 'diner' | 'water' | 'quarters'
  | 'storageRoom' | 'strengthRoom' | 'perceptionRoom' | 'agilityRoom' | 'intelligenceRoom' | 'enduranceRoom' | 'charismaRoom' | 'luckRoom'
export type Resource = 'power' | 'food' | 'water' | 'credits'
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
  status: 'unassigned' | 'max' | 'fire' | 'ready' | 'noPower' | 'active'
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
export type PairReason = 'missing' | 'sameResident' | 'child' | 'sex' | 'busy' | 'kin' | 'quarters' | 'fire' | 'noPower'
export interface LifeStatus {
  phase: 'adult' | 'pairing' | 'pregnant' | 'birthReady' | 'child'
  partnerId: string | null
  remainingSeconds: number
  canAssign: boolean
  canRescue: boolean
  birthBlock: 'fire' | 'full' | null
}
export interface Resident {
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
export interface Incident {
  type: 'fire'
  roomId: string
  strength: number
  age: number
  spread: boolean
}
export interface State {
  version: 4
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
  | GrowthAction
  | EquipmentAction
  | { type: 'startPair'; motherId: string; fatherId: string }
  | { type: 'cancelPair'; residentId: string }
  | { type: 'giveBirth'; motherId: string }
  | { type: 'build'; kind: Kind; x: number; y: number }
  | { type: 'upgrade' | 'demolish' | 'collect' | 'rush'; roomId: string }
  | { type: 'assign'; residentId: string; roomId: string | null }
  | { type: 'recruit' }
  | { type: 'guide'; step: number }
export interface Result {
  ok: boolean
  message: string
  roomId?: string
}
export type View = 'build' | 'people' | 'log' | 'settings' | 'room' | 'resident' | 'storage'
export type TestCommand =
  | { type: 'setCredits'; amount: number }
  | { type: 'generateResident' }
  | { type: 'adjustStat'; residentId: string; stat: Stat; delta: 1 | -1 }
  | { type: 'setStat'; residentId: string; stat: Stat; value: number }
  | { type: 'advanceTime'; seconds: number; mode: 'foreground' | 'offline' }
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

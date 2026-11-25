export type Kind = 'entrance' | 'lift' | 'power' | 'diner' | 'water' | 'quarters' | 'strengthRoom'
export type Resource = 'power' | 'food' | 'water' | 'credits'
export type Stat = 'S' | 'P' | 'E' | 'C' | 'I' | 'A' | 'L'
export interface Gear {
  kind: 'workGloves'
  holderId: string | null
}
export interface StatBreakdown {
  base: number
  bonus: number
  effective: number
}
export interface TrainingView {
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
export interface Resident {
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
  version: 2
  gear: Gear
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
export type View = 'build' | 'people' | 'log' | 'settings' | 'room' | 'resident'
export interface Controller {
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

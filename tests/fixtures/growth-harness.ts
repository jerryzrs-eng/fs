import type { Result, Stat, State } from '../../src/core/types'
import { decodeSave } from '../../src/storage/codec'
import { createGame, perform } from '../../src/systems/game'
import {
  hasModelRoomKind,
  type GearView,
  type GrowthViewAdapter,
  type PresentationAction,
  type PresentationController,
  type PresentationKind,
  type PresentationRoom,
  type PresentationState,
  type TrainingView,
} from '../../src/ui/growth-view'
import { createPanels } from '../../src/ui/panels'
import { createShell } from '../../src/ui/shell'
import { createWorld } from '../../src/scenes/world'
import '../../src/ui/shell.css'
import starterEnvelope from './saves/starter-v1.json'
import previewData from './growth-preview.json'

interface HarnessControl {
  recorded: PresentationAction[]
  snapshot: () => PresentationState
  setTraining: (residentId: string, view: TrainingView) => void
  setGear: (holderId: string | null) => void
  setPowerCut: (roomIds: string[]) => void
  setFire: (roomId: string | null) => void
  rejectNext: (message: string) => void
}

declare global {
  interface Window {
    __growthHarness?: HarnessControl
  }
}

const initialV1: State = decodeSave(JSON.stringify(starterEnvelope))
const runtimeModelVersion = createGame(0).version

function buildPreviewState(): PresentationState {
  const base = structuredClone(initialV1)
  base.tutorial = 99
  base.resources.credits = 620
  const rooms: PresentationRoom[] = [
    ...base.rooms,
    { id: 'r20', kind: 'lift', x: 0, y: 2, size: 1, level: 1, progress: 0, heat: 0 },
    { id: 'r21', kind: 'strengthRoom', x: -4, y: 1, size: 1, level: 1, progress: 0, heat: 0 },
    { id: 'r22', kind: 'strengthRoom', x: 1, y: 2, size: 2, level: 1, progress: 0, heat: 0 },
  ]
  const residents = structuredClone(base.residents).map((p) => ({ ...p, trainingSeconds: 0 }))
  // Configure preview residents:
  // residents[0] ('林岑'): in power room, Base S = 4, wears workGloves -> Effective S = 6
  residents[0]!.stats.S = previewData.strength.base
  // residents[1] ('杜衡'): in B02 strengthRoom r21 (ready to claim: 300/300s, Base S = 4)
  residents[1]!.roomId = 'r21'
  residents[1]!.stats.S = 4
  residents[1]!.trainingSeconds = 300
  // residents[4] ('方禾'): in B02 strengthRoom r21 (active training: 120/300s, Base S = 4)
  residents[4]!.roomId = 'r21'
  residents[4]!.stats.S = 4
  residents[4]!.trainingSeconds = 120
  // residents[5] ('陶青'): in B03 2-wide strengthRoom r22 (active training: 120/300s, Base S = 4)
  residents[5]!.roomId = 'r22'
  residents[5]!.stats.S = 4
  residents[5]!.trainingSeconds = 120

  return {
    ...base,
    version: 2,
    gear: { kind: 'workGloves', holderId: residents[0]!.id },
    rooms,
    residents,
  }
}

let state = buildPreviewState()
const recorded: PresentationAction[] = []
const trainingMap = new Map<string, TrainingView>([
  [state.residents[1]!.id, { ...(previewData.training[3] as TrainingView) }], // ready 300/300
  [state.residents[4]!.id, { ...(previewData.training[0] as TrainingView) }], // active 120/300
  [state.residents[5]!.id, { ...(previewData.training[0] as TrainingView) }], // active 120/300
])
let unpoweredSet = new Set<string>()
let nextRejection: string | null = null

const adapter: GrowthViewAdapter = {
  enableStrengthBuild: true,
  gear: (s) => s.gear ?? null,
  statBreakdown: (s, residentId, stat: Stat) => {
    const p = s.residents.find((item) => item.id === residentId)
    if (!p) return null
    const base = p.stats[stat]
    const bonus = stat === 'S' && s.gear?.holderId === residentId ? previewData.strength.bonus : 0
    return { base, bonus, effective: Math.min(12, base + bonus) }
  },
  trainingStatus: (s, residentId) => {
    const p = s.residents.find((item) => item.id === residentId)
    if (!p) return null
    const room = s.rooms.find((r) => r.id === p.roomId)
    if (room?.kind !== 'strengthRoom') {
      return { status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
    }
    if (s.incidents.some((i) => i.roomId === room.id)) {
      const prev = trainingMap.get(residentId)
      return { status: 'fire', elapsedSeconds: prev?.elapsedSeconds ?? 120, requiredSeconds: prev?.requiredSeconds ?? 300 }
    }
    const custom = trainingMap.get(residentId)
    if (custom) {
      if (custom.status === 'active' && unpoweredSet.has(room.id)) {
        return { ...custom, status: 'noPower' }
      }
      return custom
    }
    if (p.stats.S >= 10) return { status: 'max', elapsedSeconds: 0, requiredSeconds: 0 }
    return {
      status: unpoweredSet.has(room.id) ? 'noPower' : 'active',
      elapsedSeconds: 120,
      requiredSeconds: 300,
    }
  },
  unpoweredRooms: () => unpoweredSet,
  isPowered: (_s, room) => !unpoweredSet.has(room.id),
  canBuild: (s, kind, x, y) => {
    const width = kind === 'lift' ? 1 : 2
    if (y < 0 || y >= 12 || x < -24 || x + width > 25) return false
    const overlaps = s.rooms.some((r) => {
      const rw = r.kind === 'lift' ? 1 : r.size * 2
      return r.y === y && x < r.x + rw && r.x < x + width
    })
    if (overlaps) return false
    if (kind === 'lift') {
      return s.rooms.some((r) => {
        const rw = r.kind === 'lift' ? 1 : r.size * 2
        return (
          (r.y === y && (r.x + rw === x || x + width === r.x)) ||
          (r.kind === 'lift' && r.x === x && Math.abs(r.y - y) === 1)
        )
      })
    }
    return s.rooms.some((r) => {
      const rw = r.kind === 'lift' ? 1 : r.size * 2
      return r.y === y && (r.x + rw === x || x + width === r.x)
    })
  },
}

let shell!: ReturnType<typeof createShell>
let panels!: ReturnType<typeof createPanels>
let world!: ReturnType<typeof createWorld>

function refreshAll() {
  shell.refresh()
  panels.refresh()
}

const controller: PresentationController = {
  state: () => state,
  async act(action: PresentationAction): Promise<Result> {
    recorded.push(action)
    if (nextRejection) {
      const message = nextRejection
      nextRejection = null
      shell.toast(message)
      return { ok: false, message }
    }
    if (action.type === 'equip') {
      if (state.gear?.holderId) {
        const message = '工作手套正由其他居民佩戴，请先卸下'
        shell.toast(message)
        return { ok: false, message }
      }
      state = { ...state, gear: { kind: 'workGloves', holderId: action.residentId } }
      refreshAll()
      shell.toast('已穿戴工作手套')
      return { ok: true, message: '已穿戴工作手套' }
    }
    if (action.type === 'unequip') {
      if (state.gear?.holderId !== action.residentId) {
        const message = '该居民未佩戴工作手套'
        shell.toast(message)
        return { ok: false, message }
      }
      state = { ...state, gear: { kind: 'workGloves', holderId: null } }
      refreshAll()
      shell.toast('已卸下工作手套')
      return { ok: true, message: '已卸下工作手套' }
    }
    if (action.type === 'claimTraining') {
      const person = state.residents.find((r) => r.id === action.residentId)
      const tv = trainingMap.get(action.residentId)
      if (!person || tv?.status !== 'ready') {
        const message = '当前训练轮次尚未完成'
        shell.toast(message)
        return { ok: false, message }
      }
      const next = structuredClone(state)
      const target = next.residents.find((r) => r.id === action.residentId)!
      target.stats.S = Math.min(10, target.stats.S + 1)
      trainingMap.set(action.residentId, {
        status: target.stats.S >= 10 ? 'max' : 'active',
        elapsedSeconds: 0,
        requiredSeconds: target.stats.S >= 10 ? 0 : 360,
      })
      state = next
      refreshAll()
      const msg = `${target.name} 基础力量提升至 ${target.stats.S}`
      shell.toast(msg)
      return { ok: true, message: msg }
    }
    if (action.type === 'assign') {
      const next = structuredClone(state)
      const person = next.residents.find((r) => r.id === action.residentId)
      const dest = action.roomId ? next.rooms.find((r) => r.id === action.roomId) : null
      if (!person || (action.roomId !== null && !dest)) {
        return { ok: false, message: '无法完成岗位调配' }
      }
      if (person.roomId !== action.roomId) trainingMap.delete(person.id)
      person.roomId = action.roomId
      state = next
      refreshAll()
      const msg = dest ? `${person.name} 已调往新岗位` : `${person.name} 正在待命`
      shell.toast(msg)
      return { ok: true, message: msg, roomId: dest?.id }
    }
    if (action.type === 'build' && action.kind === 'strengthRoom') {
      const next = structuredClone(state)
      const id = 'r' + next.nextId++
      next.resources.credits = Math.max(0, next.resources.credits - 150)
      next.rooms.push({
        id,
        kind: 'strengthRoom',
        x: action.x,
        y: action.y,
        size: 1,
        level: 1,
        progress: 0,
        heat: 0,
      })
      state = next
      refreshAll()
      shell.toast('力量训练室 已建成')
      return { ok: true, message: '力量训练室 已建成', roomId: id }
    }
    if (action.type === 'demolish') {
      const target = state.rooms.find((r) => r.id === action.roomId)
      if (target?.kind === 'strengthRoom') {
        const next = structuredClone(state)
        next.rooms = next.rooms.filter((r) => r.id !== action.roomId)
        for (const p of next.residents) {
          if (p.roomId === action.roomId) {
            p.roomId = null
            trainingMap.delete(p.id)
          }
        }
        state = next
        refreshAll()
        shell.toast('已拆除力量训练室')
        return { ok: true, message: '已拆除力量训练室' }
      }
    }
    const clone = structuredClone(state)
    const candidate: State = hasModelRoomKind('strengthRoom')
      ? (clone as unknown as State)
      : ({
          ...(clone as unknown as State),
          version: runtimeModelVersion,
          rooms: clone.rooms.filter((r) => hasModelRoomKind(r.kind)) as State['rooms'],
        })
    const res = perform(candidate, action as Parameters<typeof perform>[1])
    if (res.ok) {
      state = hasModelRoomKind('strengthRoom')
        ? (candidate as unknown as PresentationState)
        : {
            ...clone,
            resources: candidate.resources,
            residents: candidate.residents.map((p, idx) => ({
              ...p,
              trainingSeconds: clone.residents[idx]?.trainingSeconds ?? 0,
            })),
            tutorial: candidate.tutorial,
          }
      refreshAll()
      shell.toast(res.message)
    } else {
      shell.toast(res.message)
    }
    return res
  },
  open(view, id) {
    world.place(null)
    shell.place(null)
    shell.markView(view)
    panels.open(view, id)
  },
  close() {
    panels.close()
    shell.markView('home')
  },
  place(kind: PresentationKind | null) {
    controller.close()
    world.place(kind)
    shell.place(kind)
  },
  zoom: (f) => world.zoom(f),
  home: () => world.home(),
  focus: (id) => world.focus(id),
  toast: (msg) => shell.toast(msg),
  save: async () => {},
  exportSave: () => {},
  importSave: async () => {},
  restart: async () => {},
}

document.documentElement.dataset.offline = 'ready'
shell = createShell(controller, adapter)
panels = createPanels(document.querySelector<HTMLElement>('#panels')!, controller, adapter)
world = createWorld(document.querySelector<HTMLElement>('#world')!, controller, adapter)
document.querySelector<HTMLElement>('#startup')!.hidden = true

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    controller.place(null)
    controller.close()
  }
})

window.__shelterSnapshot = () => structuredClone(state) as unknown as State
window.__growthHarness = {
  recorded,
  snapshot: () => structuredClone(state),
  setTraining(residentId, view) {
    trainingMap.set(residentId, view)
    refreshAll()
  },
  setGear(holderId) {
    const gear: GearView = { kind: 'workGloves', holderId }
    state = { ...state, gear }
    refreshAll()
  },
  setPowerCut(roomIds) {
    unpoweredSet = new Set(roomIds)
    refreshAll()
  },
  setFire(roomId) {
    state = {
      ...state,
      incidents: roomId ? [{ type: 'fire', roomId, strength: 24, age: 4, spread: false }] : [],
    }
    refreshAll()
  },
  rejectNext(message) {
    nextRejection = message
  },
}

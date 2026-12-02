import type { Result, Stat, State } from '../../src/core/types'
import { setupLandscape } from '../../src/orientation'
import '../../src/orientation.css'
import { createWorld } from '../../src/scenes/world'
import { decodeSave } from '../../src/storage/codec'
import { createGame, perform, populationCap, workerCap } from '../../src/systems/game'
import {
  hasModelRoomKind,
  isTrainingRoomKind,
  pairRequiredSeconds,
  queryBuildCost,
  queryBuildingUnlock,
  queryCanBuild,
  queryLifeStatus,
  queryPairReason,
  queryPopulationStatus,
  roomSpec,
  roomTrainingStat,
  type GrowthViewAdapter,
  type PresentationAction,
  type PresentationController,
  type PresentationKind,
  type PresentationResident,
  type PresentationRoom,
  type PresentationState,
  type TestCommand,
  type TrainingView,
} from '../../src/ui/growth-view'
import { createPanels } from '../../src/ui/panels'
import { createShell } from '../../src/ui/shell'
import '../../src/ui/shell.css'
import previewData from './population-preview.json'
import starterEnvelope from './saves/starter-v1.json'

interface PopulationHarnessControl {
  recorded: PresentationAction[]
  testCommands: TestCommand[]
  snapshot: () => PresentationState
  advanceSeconds: (seconds: number) => void
  setPowerCut: (roomIds: string[]) => void
  setFire: (roomId: string | null) => void
  setFireStrength: (roomId: string | null, strength?: number, spread?: boolean) => void
  tickFireDamage: (seconds: number) => void
  rejectNext: (message: string) => void
  setPeakPopulation: (peak: number) => void
  showcaseAllTrainingRooms: () => void
  showcaseActiveAnimations: () => void
}

declare global {
  interface Window {
    __populationHarness?: PopulationHarnessControl
  }
}

setupLandscape()

const initialV1: State = decodeSave(JSON.stringify(starterEnvelope))
const runtimeModelVersion = createGame(0).version
const PREGNANCY_MS = 3 * 3600_000
const CHILD_MS = 3 * 3600_000
const CHILD_NAMES = ['林小芽', '沈新苗', '周小岚', '方初晴']

function buildPreviewState(): PresentationState {
  const base = structuredClone(initialV1)
  base.tutorial = 99
  base.resources.credits = 1200
  base.resources.food = 90
  base.resources.water = 90
  base.resources.power = 95

  const rooms: PresentationRoom[] = [
    ...base.rooms,
    { id: 'r20', kind: 'lift', x: 0, y: 2, size: 1, level: 1, progress: 0, heat: 0 },
    { id: 'r21', kind: 'strengthRoom', x: -2, y: 2, size: 1, level: 1, progress: 0, heat: 0 },
  ]

  const baseResidents = structuredClone(base.residents)
  const residents: PresentationResident[] = baseResidents.map((p, idx) => ({
    ...p,
    sex: idx % 2 === 0 ? 'female' : 'male',
    parents: null,
    adultAt: null,
    pregnancy: null,
    training: {},
    trainingSeconds: 0,
  }))

  // Add 7th resident so count=7, capacity=8 (entrance 2 + r6 quarters 6), peak=7 matching population-preview.json
  const extraResident: PresentationResident = {
    id: 'p14',
    name: '周荇',
    sex: 'female',
    roomId: 'r7',
    look: 3,
    hp: 100,
    happiness: 84,
    level: 2,
    xp: 12,
    stats: { S: 3, P: 4, E: 4, C: 3, I: 5, A: 4, L: 3 },
    parents: null,
    adultAt: null,
    pregnancy: null,
    training: {},
    trainingSeconds: 0,
  }
  residents.push(extraResident)

  // Configure initial roles & matching looks (female: 1/3/5, male: 0/2/4):
  // p8 (林岑, female) & p9 (杜衡, male) in r6 quarters -> ready for pairing!
  residents[0]!.sex = 'female'
  residents[0]!.look = 1
  residents[0]!.roomId = 'r6'
  residents[1]!.sex = 'male'
  residents[1]!.look = 0
  residents[1]!.roomId = 'r6'

  // p10 (周芒, female) in r5 diner -> pregnant (partner p11 莫澄), ready to test P4 fire evasion & concurrent birth!
  residents[2]!.sex = 'female'
  residents[2]!.look = 5
  residents[2]!.roomId = 'r5'
  residents[2]!.pregnancy = {
    fatherId: residents[3]!.id,
    dueAt: base.lastTick + PREGNANCY_MS,
  }

  // p11 (莫澄, male) in r4 power wearing workGloves
  residents[3]!.sex = 'male'
  residents[3]!.look = 2
  residents[3]!.roomId = 'r4'
  residents[3]!.stats.S = 5

  // p12 (方禾, female) in r4 power
  residents[4]!.sex = 'female'
  residents[4]!.look = 3
  residents[4]!.roomId = 'r4'

  // p13 (陶青, male) in r21 strengthRoom (active S training 120/300)
  residents[5]!.sex = 'male'
  residents[5]!.look = 4
  residents[5]!.roomId = 'r21'
  residents[5]!.stats.S = 4
  residents[5]!.training = { S: 120 }
  residents[5]!.trainingSeconds = 120

  return {
    ...base,
    version: 3,
    nextId: 30,
    gear: { kind: 'workGloves', holderId: residents[3]!.id },
    peakPopulation: previewData.populationStatus.peak, // 7
    pairs: [],
    rooms,
    residents,
  }
}

let state = buildPreviewState()
const recorded: PresentationAction[] = []
let unpoweredSet = new Set<string>()
let nextRejection: string | null = null
let childCounter = 0

function modelFallbackState(s: PresentationState): State {
  return {
    ...(s as unknown as State),
    version: runtimeModelVersion,
    rooms: s.rooms.filter((r) => hasModelRoomKind(r.kind)) as State['rooms'],
  }
}

function currentCapacity(s: PresentationState): number {
  return populationCap(modelFallbackState(s))
}

const adapter: GrowthViewAdapter = {
  enablePopulationV03: true,
  enableStrengthBuild: true,
  gear: (s) => s.gear ?? null,
  statBreakdown: (s, residentId, stat: Stat) => {
    const p = s.residents.find((item) => item.id === residentId)
    if (!p) return null
    const base = p.stats[stat]
    const bonus = stat === 'S' && s.gear?.holderId === residentId ? 2 : 0
    return { base, bonus, effective: Math.min(12, base + bonus) }
  },
  trainingStatus: (s, residentId): TrainingView | null => {
    const p = s.residents.find((item) => item.id === residentId)
    if (!p) return null
    if (p.adultAt != null && p.adultAt > s.lastTick) {
      return { stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
    }
    const room = s.rooms.find((r) => r.id === p.roomId)
    const stat = roomTrainingStat(room?.kind)
    if (!room || !stat) {
      return { stat: null, status: 'unassigned', elapsedSeconds: 0, requiredSeconds: 0 }
    }
    const baseRank = p.stats[stat]
    if (baseRank >= 10) {
      return { stat, status: 'max', elapsedSeconds: 0, requiredSeconds: 0 }
    }
    const requiredSeconds = (baseRank + 1) * 60
    const elapsedSeconds = Math.min(requiredSeconds, p.training?.[stat] ?? (stat === 'S' ? (p.trainingSeconds ?? 0) : 0))
    if (s.incidents.some((i) => i.roomId === room.id)) {
      return { stat, status: 'fire', elapsedSeconds, requiredSeconds }
    }
    if (elapsedSeconds >= requiredSeconds) {
      return { stat, status: 'ready', elapsedSeconds: requiredSeconds, requiredSeconds }
    }
    if (unpoweredSet.has(room.id)) {
      return { stat, status: 'noPower', elapsedSeconds, requiredSeconds }
    }
    return { stat, status: 'active', elapsedSeconds, requiredSeconds }
  },
  unpoweredRooms: () => unpoweredSet,
  isPowered: (_s, room) => !unpoweredSet.has(room.id),
  populationStatus: (s) => {
    const capacity = currentCapacity(s)
    const count = s.residents.length
    const peak = Math.max(s.peakPopulation ?? 0, count)
    return { count, capacity, peak }
  },
}

let shell!: ReturnType<typeof createShell>
let panels!: ReturnType<typeof createPanels>
let world!: ReturnType<typeof createWorld>

function refreshAll(mergedFrom?: string, mergedInto?: string) {
  shell.refresh()
  panels.refresh(mergedFrom, mergedInto)
}

function tryMergeRoom(next: PresentationState, created: PresentationRoom): { mergedFrom?: string; mergedInto?: string } {
  if (created.kind === 'lift' || created.kind === 'entrance') return {}
  let target = created
  let mergedFrom: string | undefined
  let mergedInto: string | undefined
  while (target.size < 3) {
    const neighbor = next.rooms.find(
      (r) =>
        r.id !== target.id &&
        r.kind === target.kind &&
        r.y === target.y &&
        r.level === target.level &&
        target.size + r.size <= 3 &&
        !next.incidents.some((inc) => inc.roomId === r.id || inc.roomId === target.id) &&
        (r.x + r.size * 2 === target.x || target.x + target.size * 2 === r.x)
    )
    if (!neighbor) break
    const keepLeft = neighbor.x < target.x ? neighbor : target
    const absorbed = keepLeft === neighbor ? target : neighbor
    keepLeft.size += absorbed.size
    for (const p of next.residents) {
      if (p.roomId === absorbed.id) p.roomId = keepLeft.id
    }
    next.rooms = next.rooms.filter((r) => r.id !== absorbed.id)
    mergedFrom = absorbed.id
    mergedInto = keepLeft.id
    target = keepLeft
  }
  return { mergedFrom, mergedInto }
}

function stepSimulation(seconds: number) {
  const dt = Math.max(0, Math.floor(seconds))
  if (dt <= 0) return
  const next = structuredClone(state)
  next.lastTick += dt * 1000

  // 1) Children reaching adultAt become adult (unassigned)
  for (const r of next.residents) {
    if (r.adultAt != null && next.lastTick >= r.adultAt) {
      r.adultAt = null
      r.roomId = null
      next.log.push({ time: next.lastTick, text: `${r.name} 已成年，可安排工作与训练。` })
    }
  }

  // 2) Active pairs in powered, safe quarters advance toward 60s -> pregnancy
  const reqPair = pairRequiredSeconds()
  const remainingPairs: NonNullable<PresentationState['pairs']> = []
  for (const pr of next.pairs ?? []) {
    const mother = next.residents.find((p) => p.id === pr.motherId)
    const father = next.residents.find((p) => p.id === pr.fatherId)
    const room = mother?.roomId ? next.rooms.find((rm) => rm.id === mother.roomId) : undefined
    if (!mother || !father || room?.kind !== 'quarters' || father.roomId !== room.id) {
      continue
    }
    const burning = next.incidents.some((inc) => inc.roomId === room.id)
    const powered = !unpoweredSet.has(room.id)
    if (!burning && powered) {
      pr.elapsedSeconds += dt
    }
    if (pr.elapsedSeconds >= reqPair) {
      mother.pregnancy = {
        fatherId: father.id,
        dueAt: next.lastTick + PREGNANCY_MS,
      }
      next.log.push({ time: next.lastTick, text: `${mother.name} 已进入孕期。` })
    } else {
      remainingPairs.push(pr)
    }
  }
  next.pairs = remainingPairs

  // 3) Training progress advances in powered, non-burning training rooms
  for (const r of next.residents) {
    if (r.adultAt != null) continue
    const room = r.roomId ? next.rooms.find((rm) => rm.id === r.roomId) : undefined
    const tStat = roomTrainingStat(room?.kind)
    if (!room || !tStat) continue
    if (next.incidents.some((inc) => inc.roomId === room.id) || unpoweredSet.has(room.id)) continue
    if (r.stats[tStat] >= 10) continue
    const req = (r.stats[tStat] + 1) * 60
    const prev = r.training?.[tStat] ?? (tStat === 'S' ? (r.trainingSeconds ?? 0) : 0)
    const updated = Math.min(req, prev + dt)
    r.training = { ...(r.training ?? {}), [tStat]: updated }
    if (tStat === 'S') r.trainingSeconds = updated
  }

  state = next
  refreshAll()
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

    if (action.type === 'startPair') {
      const reason = queryPairReason(state, action.motherId, action.fatherId, adapter)
      if (reason !== null) {
        const msg = '当前条件无法开始配对'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      const next = structuredClone(state)
      next.pairs = [...(next.pairs ?? []), { motherId: action.motherId, fatherId: action.fatherId, elapsedSeconds: 0 }]
      const mother = next.residents.find((r) => r.id === action.motherId)!
      const father = next.residents.find((r) => r.id === action.fatherId)!
      const msg = `${mother.name} 与 ${father.name} 开始在居住区配对`
      next.log.push({ time: next.lastTick, text: msg })
      state = next
      refreshAll()
      shell.toast(msg)
      return { ok: true, message: msg, roomId: mother.roomId ?? undefined }
    }

    if (action.type === 'cancelPair') {
      const next = structuredClone(state)
      const before = next.pairs?.length ?? 0
      next.pairs = (next.pairs ?? []).filter(
        (pr) => pr.motherId !== action.residentId && pr.fatherId !== action.residentId
      )
      if ((next.pairs?.length ?? 0) === before) {
        return { ok: false, message: '未找到进行中的配对' }
      }
      state = next
      refreshAll()
      shell.toast('已取消配对')
      return { ok: true, message: '已取消配对' }
    }

    if (action.type === 'giveBirth') {
      const life = queryLifeStatus(state, action.motherId, adapter)
      const mother = state.residents.find((r) => r.id === action.motherId)
      if (!mother || life?.phase !== 'birthReady') {
        return { ok: false, message: '该居民尚未到待产阶段' }
      }
      if (life.birthBlock === 'full') {
        const msg = '居住区床位已满，请先扩建居住区'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      if (life.birthBlock === 'fire') {
        const msg = '所在房间正在救火，暂缓接生'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      const next = structuredClone(state)
      const m = next.residents.find((r) => r.id === action.motherId)!
      const fatherId = m.pregnancy?.fatherId ?? 'p9'
      m.pregnancy = null
      const babyId = 'p' + next.nextId++
      const babyName = CHILD_NAMES[childCounter % CHILD_NAMES.length]!
      childCounter++
      const baby: PresentationResident = {
        id: babyId,
        name: babyName,
        sex: childCounter % 2 === 1 ? 'female' : 'male',
        roomId: null,
        look: (m.look + childCounter) % 6,
        hp: 100,
        happiness: 86,
        level: 1,
        xp: 0,
        stats: { S: 2, P: 3, E: 2, C: 2, I: 3, A: 2, L: 2 },
        parents: [m.id, fatherId],
        adultAt: next.lastTick + CHILD_MS,
        pregnancy: null,
        training: {},
        trainingSeconds: 0,
      }
      next.residents.push(baby)
      next.peakPopulation = Math.max(next.peakPopulation ?? 0, next.residents.length)
      const msg = `${baby.name} 平安出生`
      next.log.push({ time: next.lastTick, text: msg })
      state = next
      refreshAll()
      shell.toast(msg)
      return { ok: true, message: msg }
    }

    if (action.type === 'equip') {
      const life = queryLifeStatus(state, action.residentId, adapter)
      if (life?.phase === 'child') return { ok: false, message: '未成年居民不可穿戴装备' }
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
        return { ok: false, message: '该居民未佩戴工作手套' }
      }
      state = { ...state, gear: { kind: 'workGloves', holderId: null } }
      refreshAll()
      shell.toast('已卸下工作手套')
      return { ok: true, message: '已卸下工作手套' }
    }

    if (action.type === 'claimTraining') {
      const tv = adapter.trainingStatus!(state, action.residentId)
      if (!tv || tv.status !== 'ready' || !tv.stat) {
        const msg = '当前训练轮次尚未完成'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      const next = structuredClone(state)
      const target = next.residents.find((r) => r.id === action.residentId)!
      const st = tv.stat
      target.stats[st] = Math.min(10, target.stats[st] + 1)
      target.training = { ...(target.training ?? {}), [st]: 0 }
      if (st === 'S') target.trainingSeconds = 0
      const msg = `${target.name} 基础${st}提升至 ${target.stats[st]}`
      next.log.push({ time: next.lastTick, text: msg })
      state = next
      refreshAll()
      shell.toast(msg)
      return { ok: true, message: msg, roomId: target.roomId ?? undefined }
    }

    if (action.type === 'assign') {
      const life = queryLifeStatus(state, action.residentId, adapter)
      if (life && !life.canAssign) {
        const msg = '未成年居民暂不可分配工作'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      const dest = action.roomId ? state.rooms.find((r) => r.id === action.roomId) : null
      if (action.roomId !== null && !dest) {
        return { ok: false, message: '目标房间不存在' }
      }
      if (dest && state.incidents.some((inc) => inc.roomId === dest.id) && life && !life.canRescue) {
        const msg = '孕妇避险中，不可调入起火房间'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      if (dest) {
        const countInDest = state.residents.filter((p) => p.roomId === dest.id && p.id !== action.residentId).length
        if (countInDest >= workerCap(dest as State['rooms'][number])) {
          const msg = '目标房间人员已满'
          shell.toast(msg)
          return { ok: false, message: msg }
        }
      }
      const next = structuredClone(state)
      const person = next.residents.find((r) => r.id === action.residentId)!
      if (person.roomId !== action.roomId) {
        const oldRoom = person.roomId ? next.rooms.find((r) => r.id === person.roomId) : undefined
        const oldStat = roomTrainingStat(oldRoom?.kind)
        if (oldStat && person.training?.[oldStat] && person.training[oldStat]! < (person.stats[oldStat] + 1) * 60) {
          person.training[oldStat] = 0
          if (oldStat === 'S') person.trainingSeconds = 0
        }
        next.pairs = (next.pairs ?? []).filter(
          (pr) => pr.motherId !== person.id && pr.fatherId !== person.id
        )
      }
      person.roomId = action.roomId
      const msg = dest ? `${person.name} 已前往${roomSpec(dest.kind).name}` : `${person.name} 正在待命`
      state = next
      refreshAll()
      shell.toast(msg)
      return { ok: true, message: msg, roomId: dest?.id }
    }

    if (action.type === 'build') {
      const unlock = queryBuildingUnlock(state, action.kind, adapter)
      if (unlock && !unlock.unlocked) {
        const msg = `需历史人口达到 ${unlock.required} 人方可建造`
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      if (!queryCanBuild(state, action.kind, action.x, action.y, adapter)) {
        const msg = '当前位置无法建造该设施'
        shell.toast(msg)
        return { ok: false, message: msg }
      }
      const cost = queryBuildCost(state, action.kind, adapter)
      const next = structuredClone(state)
      next.resources.credits = Math.max(0, next.resources.credits - cost)
      const created: PresentationRoom = {
        id: 'r' + next.nextId++,
        kind: action.kind,
        x: action.x,
        y: action.y,
        size: 1,
        level: 1,
        progress: 0,
        heat: 0,
      }
      next.rooms.push(created)
      const { mergedFrom, mergedInto } = tryMergeRoom(next, created)
      const finalId = mergedInto ?? created.id
      const finalRoom = next.rooms.find((r) => r.id === finalId)!
      const label = roomSpec(action.kind).name
      const msg = finalRoom.size > 1 ? `${label} 已合并为 ${finalRoom.size} 联房` : `${label} 已建成`
      next.log.push({ time: next.lastTick, text: msg })
      state = next
      refreshAll(mergedFrom, mergedInto)
      shell.toast(msg)
      return { ok: true, message: msg, roomId: finalId }
    }

    if (action.type === 'demolish') {
      const target = state.rooms.find((r) => r.id === action.roomId)
      if (target && isTrainingRoomKind(target.kind)) {
        const next = structuredClone(state)
        const tStat = roomTrainingStat(target.kind)
        next.rooms = next.rooms.filter((r) => r.id !== action.roomId)
        for (const p of next.residents) {
          if (p.roomId === action.roomId) {
            p.roomId = null
            if (tStat && p.training) p.training[tStat] = 0
          }
        }
        const msg = `已拆除${roomSpec(target.kind).name}`
        state = next
        refreshAll()
        shell.toast(msg)
        return { ok: true, message: msg }
      }
    }

    const clone = structuredClone(state)
    const candidate = modelFallbackState(clone)
    const res = perform(candidate, action as Parameters<typeof perform>[1])
    if (res.ok) {
      const updatedResidents = candidate.residents.map((p) => {
        const existing = clone.residents.find((ep) => ep.id === p.id)
        return existing
          ? { ...existing, ...p }
          : ({
              ...p,
              sex: (clone.residents.length % 2 === 0 ? 'female' : 'male') as 'female' | 'male',
              parents: null,
              adultAt: null,
              pregnancy: null,
              training: {},
            } satisfies PresentationResident)
      })
      const nonModelRooms = clone.rooms.filter((r) => !hasModelRoomKind(r.kind))
      state = {
        ...clone,
        nextId: Math.max(clone.nextId, candidate.nextId),
        resources: candidate.resources,
        incidents: candidate.incidents,
        tutorial: candidate.tutorial,
        recruitedAt: candidate.recruitedAt,
        peakPopulation: Math.max(clone.peakPopulation ?? 0, updatedResidents.length),
        rooms: [...(candidate.rooms as PresentationRoom[]), ...nonModelRooms],
        residents: updatedResidents,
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
    panels.close()
    world.place(kind)
    shell.place(kind)
    shell.markView(kind ? 'build' : 'home')
  },
  zoom(delta) {
    world.zoom(delta)
  },
  home() {
    world.home()
    shell.markView('home')
  },
  focus(id) {
    world.focus(id)
  },
  toast(message) {
    shell.toast(message)
  },
  async save() {},
  exportSave() {},
  async importSave() {},
  async restart() {
    state = buildPreviewState()
    unpoweredSet = new Set()
    refreshAll()
    world.home()
  },
}

const testCommands: TestCommand[] = []
if (new URLSearchParams(location.search).get('console') === '1') {
  controller.testCommand = async (cmd: TestCommand): Promise<Result> => {
    testCommands.push(cmd)
    if (nextRejection) {
      const msg = nextRejection
      nextRejection = null
      return { ok: false, message: msg }
    }
    switch (cmd.type) {
      case 'setCredits': {
        if (!Number.isSafeInteger(cmd.amount) || cmd.amount < 0 || cmd.amount > 999_999) {
          return { ok: false, message: '建设券数量超出范围' }
        }
        state = { ...state, resources: { ...state.resources, credits: cmd.amount } }
        refreshAll()
        return { ok: true, message: '测试命令已执行' }
      }
      case 'generateResident': {
        const cap = currentCapacity(state)
        if (state.residents.length >= cap) {
          return { ok: false, message: '床位不足' }
        }
        const next = structuredClone(state)
        const newId = 'p' + next.nextId++
        const sex: 'female' | 'male' = next.residents.length % 2 === 0 ? 'female' : 'male'
        const newResident: PresentationResident = {
          id: newId,
          name: `测试员${next.residents.length + 1}`,
          sex,
          roomId: null,
          look: (next.residents.length * 5 + 3) % 32,
          hp: 100,
          happiness: 82,
          level: 1,
          xp: 0,
          stats: { S: 3, P: 4, E: 3, C: 4, I: 3, A: 4, L: 3 },
          parents: null,
          adultAt: null,
          pregnancy: null,
          training: {},
          trainingSeconds: 0,
        }
        next.residents.push(newResident)
        next.peakPopulation = Math.max(next.peakPopulation ?? 0, next.residents.length)
        state = next
        refreshAll()
        return { ok: true, message: '测试命令已执行' }
      }
      case 'adjustStat':
      case 'setStat': {
        const next = structuredClone(state)
        const p = next.residents.find((r) => r.id === cmd.residentId)
        const value = cmd.type === 'setStat' ? cmd.value : (p?.stats[cmd.stat] ?? 0) + cmd.delta
        if (!p || !Number.isSafeInteger(value) || value < 1 || value > 10) {
          return { ok: false, message: '居民或属性值无效' }
        }
        p.stats[cmd.stat] = value
        state = next
        refreshAll()
        return { ok: true, message: '测试命令已执行' }
      }
      case 'advanceTime': {
        const maxSec = cmd.mode === 'offline' ? 604800 : 3600
        if (!Number.isSafeInteger(cmd.seconds) || cmd.seconds < 1 || cmd.seconds > maxSec) {
          return { ok: false, message: '时间模式或秒数无效' }
        }
        stepSimulation(cmd.seconds)
        return { ok: true, message: '测试命令已执行' }
      }
      case 'triggerFire': {
        const room = state.rooms.find((r) => r.id === cmd.roomId)
        if (!room || state.incidents.length > 0) {
          return { ok: false, message: '请选择可起火的房间并先处理现有火情' }
        }
        if (room.kind === 'entrance' || room.kind === 'lift') {
          return { ok: false, message: '该房间无法起火' }
        }
        state = {
          ...state,
          incidents: [{ type: 'fire', roomId: room.id, strength: 24, age: 1, spread: false }],
        }
        refreshAll()
        return { ok: true, message: '测试命令已执行' }
      }
      case 'triggerRaid':
      case 'advanceRaidTo':
      case 'setGateHP':
      case 'prepareRaidReward':
      case 'triggerInfestation':
      case 'generateItem':
      case 'adjustKits':
      case 'setHP':
        return { ok: false, message: '此人口预览仅提供旧版测试命令' }
      case 'resetTestSave': {
        if (cmd.confirm !== true) return { ok: false, message: '请确认重置测试存档' }
        state = buildPreviewState()
        unpoweredSet = new Set()
        controller.place(null)
        world.home()
        refreshAll()
        return { ok: true, message: '测试命令已执行' }
      }
    }
  }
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

window.__populationHarness = {
  recorded,
  testCommands,
  snapshot: () => structuredClone(state),
  advanceSeconds: (seconds) => stepSimulation(seconds),
  setPowerCut(roomIds) {
    unpoweredSet = new Set(roomIds)
    refreshAll()
  },
  setFire(roomId) {
    state = {
      ...state,
      incidents: roomId ? [{ type: 'fire', roomId, strength: 20, age: 4, spread: false }] : [],
    }
    refreshAll()
  },
  setFireStrength(roomId, strength = 38, spread = false) {
    state = {
      ...state,
      incidents: roomId ? [{ type: 'fire', roomId, strength, age: spread ? 24 : 4, spread }] : [],
    }
    refreshAll()
  },
  tickFireDamage(seconds) {
    const burningRooms = new Set(state.incidents.map((i) => i.roomId))
    if (!burningRooms.size) return
    const next = structuredClone(state)
    for (const r of next.residents) {
      if (!r.roomId || !burningRooms.has(r.roomId)) continue
      const life = queryLifeStatus(next, r.id, adapter)
      // P4: only adults with canRescue===true participate in firefighting / take fire wear;
      // pregnant & child residents evade fire without taking fire damage.
      if (life?.canRescue) {
        r.hp = Math.max(20, r.hp - Math.max(1, Math.round(seconds * 1.2)))
      }
    }
    state = next
    refreshAll()
  },
  rejectNext(message) {
    nextRejection = message
  },
  setPeakPopulation(peak) {
    state = {
      ...state,
      peakPopulation: Math.max(peak, state.residents.length),
    }
    refreshAll()
  },
  showcaseAllTrainingRooms() {
    const next = structuredClone(state)
    next.peakPopulation = 20
    next.resources.credits = 2400
    next.incidents = []
    unpoweredSet = new Set()

    // Ensure lifts down to y=4 and showcase all 6 new SPECIAL training rooms (including 2-unit merged rooms)
    const extraRooms: PresentationRoom[] = [
      { id: 'r30', kind: 'lift', x: 0, y: 3, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r31', kind: 'lift', x: 0, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r32', kind: 'perceptionRoom', x: 1, y: 2, size: 2, level: 1, progress: 0, heat: 0 },
      { id: 'r33', kind: 'agilityRoom', x: -4, y: 3, size: 2, level: 1, progress: 0, heat: 0 },
      { id: 'r34', kind: 'intelligenceRoom', x: 1, y: 3, size: 2, level: 1, progress: 0, heat: 0 },
      { id: 'r35', kind: 'enduranceRoom', x: -4, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r36', kind: 'charismaRoom', x: -2, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r37', kind: 'luckRoom', x: 1, y: 4, size: 2, level: 1, progress: 0, heat: 0 },
    ]
    next.rooms = [
      ...next.rooms.filter(
        (r) =>
          !['r30', 'r31', 'r32', 'r33', 'r34', 'r35', 'r36', 'r37'].includes(r.id) &&
          r.y < 3 &&
          !(r.y === 2 && r.x >= 1)
      ),
      ...extraRooms,
    ]

    const assignments: Array<{ idx: number; roomId: string; stat: Stat; ready?: boolean }> = [
      { idx: 0, roomId: 'r32', stat: 'P', ready: true },
      { idx: 1, roomId: 'r33', stat: 'A' },
      { idx: 2, roomId: 'r34', stat: 'I' },
      { idx: 3, roomId: 'r35', stat: 'E' },
      { idx: 4, roomId: 'r36', stat: 'C' },
      { idx: 6, roomId: 'r37', stat: 'L', ready: true },
    ]
    for (const item of assignments) {
      const person = next.residents[item.idx]
      if (!person) continue
      person.adultAt = null
      person.pregnancy = null
      person.roomId = item.roomId
      const req = (person.stats[item.stat] + 1) * 60
      person.training = { ...(person.training ?? {}), [item.stat]: item.ready ? req : Math.floor(req * 0.5) }
    }

    state = next
    refreshAll()
    world.home()
    world.focus('r30')
    world.zoom(0.74)
  },
  showcaseActiveAnimations() {
    const next = buildPreviewState()
    next.peakPopulation = 20
    next.resources.credits = 3600
    next.incidents = []
    unpoweredSet = new Set()

    // Ensure r4 power is actively producing (progress < 1) so worker plays `work` and pregnant resident plays `preg-work`
    const powerRoom = next.rooms.find((r) => r.id === 'r4')
    if (powerRoom) powerRoom.progress = 0.42
    // Expand r6 quarters to 2-unit so bed capacity covers 11 residents
    const quarters = next.rooms.find((r) => r.id === 'r6')
    if (quarters) {
      quarters.x = -4
      quarters.size = 2
    }

    const extraRooms: PresentationRoom[] = [
      { id: 'r30', kind: 'lift', x: 0, y: 3, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r31', kind: 'lift', x: 0, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r32', kind: 'perceptionRoom', x: 1, y: 2, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r33', kind: 'agilityRoom', x: -4, y: 3, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r34', kind: 'intelligenceRoom', x: -2, y: 3, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r35', kind: 'enduranceRoom', x: 1, y: 3, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r36', kind: 'charismaRoom', x: -2, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r37', kind: 'luckRoom', x: 1, y: 4, size: 1, level: 1, progress: 0, heat: 0 },
    ]
    next.rooms = [...next.rooms, ...extraRooms]

    // Add 4 extra residents (idle adult, pregnant worker, child, and 7th trainee) with varied looks (including opposite parity looks to verify portraitIndex in scene)
    next.residents.push(
      {
        id: 'p40',
        name: '宁川',
        sex: 'male',
        roomId: 'r1', // entrance -> idle
        look: 1, // odd look on male -> must map to person0
        hp: 100,
        happiness: 85,
        level: 2,
        xp: 0,
        stats: { S: 4, P: 4, E: 4, C: 4, I: 4, A: 4, L: 4 },
        parents: null,
        adultAt: null,
        pregnancy: null,
        training: {},
        trainingSeconds: 0,
      },
      {
        id: 'p41',
        name: '苏穗',
        sex: 'female',
        roomId: 'r4', // power (progress 0.42) -> preg-work
        look: 4, // even look on female -> must map to person5
        hp: 100,
        happiness: 88,
        level: 3,
        xp: 0,
        stats: { S: 5, P: 5, E: 4, C: 6, I: 5, A: 4, L: 4 },
        parents: null,
        adultAt: null,
        pregnancy: { fatherId: 'p40', dueAt: next.lastTick + PREGNANCY_MS },
        training: {},
        trainingSeconds: 0,
      },
      {
        id: 'p42',
        name: '林小苗',
        sex: 'female',
        roomId: null, // entrance -> child-idle
        look: 2, // even look on female child -> must map to person3
        hp: 100,
        happiness: 90,
        level: 1,
        xp: 0,
        stats: { S: 2, P: 3, E: 2, C: 3, I: 3, A: 2, L: 2 },
        parents: ['p8', 'p9'],
        adultAt: next.lastTick + CHILD_MS,
        pregnancy: null,
        training: {},
        trainingSeconds: 0,
      },
      {
        id: 'p43',
        name: '叶原',
        sex: 'male',
        roomId: 'r4', // power -> work
        look: 5, // odd look on male -> must map to person4
        hp: 100,
        happiness: 84,
        level: 2,
        xp: 0,
        stats: { S: 6, P: 3, E: 5, C: 3, I: 4, A: 4, L: 3 },
        parents: null,
        adultAt: null,
        pregnancy: null,
        training: {},
        trainingSeconds: 0,
      }
    )

    // Spawn trainees directly at all 7 training rooms (active mid-round!)
    const trainTargets: Array<{ idx: number; id: string; roomId: string; stat: Stat }> = [
      { idx: 5, id: 'p31', roomId: 'r21', stat: 'S' },
      { idx: 0, id: 'p32', roomId: 'r32', stat: 'P' },
      { idx: 1, id: 'p33', roomId: 'r33', stat: 'A' },
      { idx: 2, id: 'p34', roomId: 'r34', stat: 'I' },
      { idx: 3, id: 'p35', roomId: 'r35', stat: 'E' },
      { idx: 4, id: 'p36', roomId: 'r36', stat: 'C' },
      { idx: 6, id: 'p37', roomId: 'r37', stat: 'L' },
    ]
    for (const item of trainTargets) {
      const person = next.residents[item.idx]!
      person.id = item.id
      person.adultAt = null
      person.pregnancy = null
      person.roomId = item.roomId
      person.training = { [item.stat]: 60 }
      if (item.stat === 'S') person.trainingSeconds = 60
    }

    state = next
    refreshAll()
    world.home()
  },
}

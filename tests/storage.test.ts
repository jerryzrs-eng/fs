import { EXPLORATION, RAID } from '../src/config/balance'
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { advance, createGame, perform } from '../src/systems/game'
import { startRaid } from '../src/systems/raids'
import { describe, expect, it, vi } from 'vitest'
import type { State } from '../src/core/types'
import {
  createSaveStore,
  decodeSave,
  encodeSave,
  SaveConflictError,
  SaveCorruptionError,
  SaveVersionError,
} from '../src/storage/save'

function fixture(): State {
  return {
    version: 7, expeditions: [], expeditionDepartures: [], raid: null, raidRewards: [], raidCooldown: RAID.cooldownSeconds, medical: { kits: 0 },
    peakPopulation: 6,
    pairs: [],
    items: [{ id: 'i6', kind: 'workGloves', holderId: null }],
    name: '岚谷前哨',
    started: 125_000,
    lastTick: 180_000,
    recruitedAt: 0,
    seed: 42,
    nextId: 7,
    tutorial: 1,
    rooms: [
      { id: 'r1', kind: 'entrance', x: -2, y: 0, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r2', kind: 'lift', x: 0, y: 0, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r3', kind: 'quarters', x: 1, y: 0, size: 1, level: 1, progress: 0, heat: 0 },
      { id: 'r4', kind: 'power', x: -4, y: 0, size: 1, level: 2, progress: 0.7, heat: 0.05 },
    ],
    residents: [
      {
        id: 'p5',
        name: '阿青',
        awaitingAssignment: false, sex: 'female', parents: null, adultAt: null, pregnancy: null,
        look: 3,
        hp: 100,
        happiness: 75,
        level: 1,
        xp: 2,
        trainingSeconds: 0,
        stats: { S: 5, P: 1, E: 2, C: 3, I: 4, A: 1, L: 3 },
        roomId: 'r4',
      },
    ],
    resources: { power: 80, food: 30, water: 40, credits: 240 },
    incidents: [{ type: 'fire', roomId: 'r4', strength: 22, age: 3, spread: false }],
    log: [{ time: 180_000, text: '发电站出现火情' }],
  }
}

/** A valid state with a strength room and a resident midway through training. */
function growthFixture(): State {
  const state = fixture()
  state.nextId = 7
  state.items[0].holderId = 'p6'
  state.rooms.push({ id: 'r6', kind: 'strengthRoom', x: 3, y: 0, size: 1, level: 1, progress: 0, heat: 0 })
  state.residents.push({
    id: 'p6',
    name: '训练员',
    awaitingAssignment: false, sex: 'male', parents: null, adultAt: null, pregnancy: null,
    look: 1,
    hp: 100,
    happiness: 78,
    level: 1,
    xp: 0,
    trainingSeconds: 150,
    stats: { S: 4, P: 1, E: 2, C: 3, I: 4, A: 1, L: 3 },
    roomId: 'r6',
  })
  return state
}

let databaseNumber = 0
function newClient() {
  const name = `storage-test-${++databaseNumber}`
  return { name, ...createSaveStore(name) }
}

async function overwriteSlot(name: string, slot: string, value: unknown): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('saves', 'readwrite')
      tx.objectStore('saves').put(value, slot)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

describe('portable save files', () => {
  it('round trips a populated shelter including partial work, injuries, event progress and RNG', () => {
    expect(decodeSave(encodeSave(fixture()))).toEqual(fixture())
  })

  it('round trips a growth state with a held glove and partial training progress', () => {
    expect(decodeSave(encodeSave(growthFixture()))).toEqual(growthFixture())
  })

  it('migrates the pre-release raw v0 format and exports an independent v7 copy', () => {
    const source = fixture()
    const legacy = {
      version: 0,
      name: source.name,
      started: source.started,
      lastTick: source.lastTick,
      seed: source.seed,
      nextId: source.nextId - 1,
      rooms: source.rooms.map(({ heat: _heat, ...r }) => r),
      residents: source.residents.map(({ trainingSeconds: _t, ...p }) => p),
      resources: source.resources,
      log: source.log,
      tutorial: source.tutorial,
    }
    const migrated = decodeSave(JSON.stringify(legacy))
    const expected = { ...source, incidents: [], rooms: source.rooms.map((r) => ({ ...r, heat: 0 })) }
    expect(migrated).toEqual(expected)
    expect(decodeSave(encodeSave(migrated))).toEqual(expected)
  })

  it('detects a changed payload with valid structure and separately reports unsupported schema', () => {
    const copy = JSON.parse(encodeSave(fixture()))
    copy.state.resources.credits++
    expect(() => decodeSave(JSON.stringify(copy))).toThrow('校验和')
    copy.schema = 10
    expect(() => decodeSave(JSON.stringify(copy))).toThrow(SaveVersionError)
  })

  it('rejects a schema-1 envelope whose original CRC was tampered with', () => {
    const source = fixture()
    const v1 = {
      format: 'ridgepost.shelter',
      schema: 1,
      checksum: '00000000',
      state: {
        version: 1,
        name: source.name,
        started: source.started,
        lastTick: source.lastTick,
        seed: source.seed,
        nextId: source.nextId,
        rooms: source.rooms,
        residents: source.residents.map(({ trainingSeconds: _t, ...p }) => p),
        resources: source.resources,
        incidents: source.incidents,
        log: source.log,
        tutorial: source.tutorial,
        recruitedAt: source.recruitedAt,
      },
    }
    expect(() => decodeSave(JSON.stringify(v1))).toThrow('校验和')
  })

  it.each<[string, (state: State) => void]>([
    [
      'NaN',
      (s) => {
        s.rooms[0].heat = NaN
      },
    ],
    [
      'inventory overflow',
      (s) => {
        s.resources.food = 1e9
      },
    ],
    [
      'overlap',
      (s) => {
        s.rooms[1].x = -1
      },
    ],
    [
      'detached floor',
      (s) => {
        s.rooms[1].y = 5
      },
    ],
    [
      'dangling job',
      (s) => {
        s.residents[0].roomId = 'removed'
      },
    ],
    [
      'overcapacity assignment',
      (s) => {
        s.residents[0].roomId = 'r2'
      },
    ],
    [
      'duplicate id',
      (s) => {
        s.residents[0].id = 'r1'
      },
    ],
    [
      'invalid clock',
      (s) => {
        s.lastTick = s.started - 1
      },
    ],
    [
      'unbounded stats',
      (s) => {
        s.residents[0].stats.S = 1_000
      },
    ],
    [
      'dangling incident',
      (s) => {
        s.incidents[0].roomId = 'removed'
      },
    ],
    [
      'unknown gear kind',
      (s) => {
        s.items[0].kind = 'bogus' as 'workGloves'
      },
    ],
    [
      'dangling gear holder',
      (s) => {
        s.items[0].holderId = 'removed'
      },
    ],
    [
      'training progress without post',
      (s) => {
        s.residents[0].trainingSeconds = 60
      },
    ],
    [
      'non-integer training seconds',
      (s) => {
        s.residents[0].trainingSeconds = 1.5
      },
    ],
  ])('rejects %s before serialization', (_, mutate) => {
    const state = fixture()
    mutate(state)
    expect(() => encodeSave(state)).toThrow(SaveCorruptionError)
  })

  it('rejects growth-state inconsistencies introduced in a strength room', () => {
    const overCap = growthFixture()
    overCap.residents[1].trainingSeconds = 301 // S4 round is 300 seconds
    expect(() => encodeSave(overCap)).toThrow('训练进度上限')

    const maxed = growthFixture()
    maxed.residents[1].stats.S = 10
    expect(() => encodeSave(maxed)).toThrow('训练满级进度')

    const busyRoom = growthFixture()
    busyRoom.rooms.find((r) => r.kind === 'strengthRoom')!.progress = 0.5
    expect(() => encodeSave(busyRoom)).toThrow('训练房状态')
  })
})

describe('IndexedDB transactions', () => {
  it('captures state at each call and commits queued writes in order', async () => {
    const client = newClient()
    expect(await client.loadGame()).toEqual({ state: null, recovered: false })
    const state = fixture()
    const a = client.saveGame(state)
    state.resources.credits = 280
    const b = client.saveGame(state)
    state.resources.credits = 300
    await Promise.all([a, b])
    expect((await client.loadGame()).state?.resources.credits).toBe(280)
    await overwriteSlot(client.name, 'current', 'interrupted')
    expect((await client.loadGame()).state?.resources.credits).toBe(240)
  })

  it('preserves a good backup while repairing bad primary data', async () => {
    const client = newClient()
    await client.loadGame()
    const original = fixture()
    await client.saveGame(original)
    await client.saveGame({ ...original, name: '第二个快照' })
    await overwriteSlot(client.name, 'current', '损坏')
    expect(await client.loadGame()).toEqual({ state: original, recovered: true })
    await client.saveGame({ ...original, name: '恢复后的快照' })
    await overwriteSlot(client.name, 'current', null)
    expect(await client.loadGame()).toEqual({ state: original, recovered: true })
  })

  it('rejects a stale client even when both try to commit simultaneously', async () => {
    const a = newClient()
    const b = createSaveStore(a.name)
    await Promise.all([a.loadGame(), b.loadGame()])
    const state = fixture()
    const attempts = await Promise.allSettled([
      a.saveGame({ ...state, name: '第一窗口' }),
      b.saveGame({ ...state, name: '第二窗口' }),
    ])
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = attempts.find((r) => r.status === 'rejected')
    expect(rejected?.reason).toBeInstanceOf(SaveConflictError)
    const latest = (await b.loadGame()).state!
    await b.saveGame({ ...latest, name: '重新载入' })
    expect((await a.loadGame()).state?.name).toBe('重新载入')
  })

  it('leaves both slots intact after a failed transaction, then permits retry', async () => {
    const client = newClient()
    await client.loadGame()
    const original = fixture()
    await client.saveGame(original)
    const realPut = IDBObjectStore.prototype.put
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey
    ) {
      if (key === 'revision') throw new DOMException('存储空间不足', 'QuotaExceededError')
      return realPut.call(this, value, key)
    })
    try {
      await expect(client.saveGame({ ...original, name: '未提交' })).rejects.toThrow('存储空间不足')
    } finally {
      spy.mockRestore()
    }
    expect((await client.loadGame()).state).toEqual(original)
    await client.saveGame({ ...original, name: '重试成功' })
    await overwriteSlot(client.name, 'current', '{')
    expect((await client.loadGame()).state).toEqual(original)
  })

  it('reports two corrupt slots instead of treating them as a new game', async () => {
    const client = newClient()
    await client.loadGame()
    await client.saveGame(fixture())
    await overwriteSlot(client.name, 'current', {})
    await overwriteSlot(client.name, 'backup', '')
    await expect(client.loadGame()).rejects.toThrow(SaveCorruptionError)
  })

  it('protects an unsupported newer primary even with a valid older backup', async () => {
    const client = newClient()
    await client.loadGame()
    const original = fixture()
    await client.saveGame(original)
    await overwriteSlot(
      client.name,
      'current',
      JSON.stringify({ ...JSON.parse(encodeSave(original)), schema: 8 })
    )
    await expect(client.loadGame()).rejects.toThrow(SaveVersionError)
    await expect(client.saveGame(original)).rejects.toThrow(SaveVersionError)
  })
})

const golden = (name: string) => readFileSync(new URL('./fixtures/saves/' + name + '.json', import.meta.url), 'utf8')

async function readSlots(name: string): Promise<Record<string, unknown>> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    const store = db.transaction('saves').objectStore('saves')
    return Object.fromEntries(await Promise.all(['current', 'backup', 'revision'].map(key =>
      new Promise<[string, unknown]>((resolve, reject) => {
        const request = store.get(key)
        request.onsuccess = () => resolve([key, request.result])
        request.onerror = () => reject(request.error)
      })
    )))
  } finally {
    db.close()
  }
}

it('preserves the exact original legacy primary when checkpointing its migrated v7 state', async () => {
  for (const name of ['legacy-v0', 'starter-v1', 'incident-v1', 'training-v2', 'family-v3', 'equipment-v4', 'survival-v5', 'entrance-v5', 'raid-v6']) {
    const store = newClient()
    await store.loadGame()
    const original = golden(name)
    await overwriteSlot(store.name, 'current', original)
    const loaded = await store.loadGame()
    expect(loaded.state).toEqual(decodeSave(original))
    await store.saveGame(loaded.state!)
    expect(await readSlots(store.name)).toEqual({
      current: encodeSave(loaded.state!), backup: original, revision: 1,
    })
    await overwriteSlot(store.name, 'current', '损坏')
    expect(await store.loadGame()).toEqual({ state: loaded.state, recovered: true })
  }
})

it('keeps a failed birth retryable and resolves a race with recruitment for the last bed', async () => {
  const a = newClient()
  await a.loadGame()
  await a.saveGame(decodeSave(golden('family-v3')))
  const before = await readSlots(a.name)
  const b = createSaveStore(a.name)
  const first = (await a.loadGame()).state!
  const second = (await b.loadGame()).state!
  const birth = { type: 'giveBirth', motherId: 'p8' } as const
  const birthCandidate = structuredClone(first)
  expect(perform(birthCandidate, birth).ok).toBe(true)
  expect(perform(second, { type: 'recruit' }).ok).toBe(true)
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw new DOMException('模拟提交中断', 'QuotaExceededError')
  })
  try {
    await expect(a.saveGame(birthCandidate)).rejects.toThrow('模拟提交中断')
  } finally {
    put.mockRestore()
  }
  expect(await readSlots(a.name)).toEqual(before)
  const retry = (await a.loadGame()).state!
  expect(perform(retry, birth).ok).toBe(true)
  expect(retry).toEqual(birthCandidate)
  await a.saveGame(retry)
  await expect(b.saveGame(second)).rejects.toThrow(SaveConflictError)
  const settled = (await b.loadGame()).state!
  expect(settled).toEqual(retry)
  expect(settled.residents).toHaveLength(8)
  expect(perform(settled, birth).ok).toBe(false)
  expect(perform(settled, { type: 'recruit' }).ok).toBe(false)
  expect(await readSlots(a.name)).toEqual({ current: encodeSave(retry), backup: before.current, revision: 2 })
})

it('rolls back an equipment transaction on disk failure, then resolves two residents claiming the same item', async () => {
  const a = newClient()
  await a.loadGame()
  await a.saveGame(decodeSave(golden('family-v3')))
  const b = createSaveStore(a.name)
  const first = (await a.loadGame()).state!
  const rival = (await b.loadGame()).state!
  const itemId = first.items[0].id
  expect(perform(first, { type: 'equipItem', residentId: 'p8', itemId }).ok).toBe(true)
  expect(perform(rival, { type: 'equipItem', residentId: 'p9', itemId }).ok).toBe(true)
  const originalSlots = await readSlots(a.name)
  const realPut = IDBObjectStore.prototype.put
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore, value: unknown, key?: IDBValidKey,
  ) {
    if (key === 'revision') throw new DOMException('模拟写盘失败', 'QuotaExceededError')
    return realPut.call(this, value, key)
  })
  try {
    await expect(a.saveGame(first)).rejects.toThrow('模拟写盘失败')
  } finally {
    spy.mockRestore()
  }
  expect(await readSlots(a.name)).toEqual(originalSlots)
  const attempts = await Promise.allSettled([a.saveGame(first), b.saveGame(rival)])
  expect(attempts.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect(attempts.find(r => r.status === 'rejected')?.reason).toBeInstanceOf(SaveConflictError)
  const expected = attempts[0].status === 'fulfilled' ? first : rival
  expect((await b.loadGame()).state).toEqual(expected)
  const slots = await readSlots(a.name)
  expect(slots.backup).toEqual(originalSlots.current)
  const invalid = structuredClone(expected)
  invalid.items[0].holderId = 'absent'
  await expect(b.saveGame(invalid)).rejects.toThrow(SaveCorruptionError)
  expect(await readSlots(a.name)).toEqual(slots)
})

it.each(['combat', 'heal', 'revive'] as const)('recovers all combat and care fields after failed %s commit', async operation => {
  const store = newClient()
  await store.loadGame()
  const original = decodeSave(golden('survival-v5'))
  await store.saveGame(original)
  const slots = await readSlots(store.name)
  const candidate = structuredClone(original)
  if (operation === 'combat') {
    candidate.residents.find(p => p.id === 'p9')!.hp = 1
    advance(candidate, candidate.lastTick + 2000)
    expect(candidate.residents.find(p => p.id === 'p9')?.hp).toBe(0)
  } else {
    expect(perform(candidate, { type: operation, residentId: operation === 'heal' ? 'p9' : 'p10' }).ok).toBe(true)
  }
  const put = IDBObjectStore.prototype.put
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore, value: unknown, key?: IDBValidKey,
  ) {
    if (key === 'revision') throw new DOMException('事务写入失败', 'QuotaExceededError')
    return put.call(this, value, key)
  })
  try {
    await expect(store.saveGame(candidate)).rejects.toThrow('事务写入失败')
  } finally {
    spy.mockRestore()
  }
  expect(await readSlots(store.name)).toEqual(slots)
  expect((await store.loadGame()).state).toEqual(original)
  const stale = createSaveStore(store.name)
  const rival = (await stale.loadGame()).state!
  expect(perform(rival, { type: 'revive', residentId: 'p10' }).ok).toBe(true)
  await store.saveGame(candidate)
  await expect(stale.saveGame(rival)).rejects.toThrow(SaveConflictError)
  expect((await stale.loadGame()).state).toEqual(candidate)
})

it.each(['recruit', 'assign', 'upgrade', 'breach', 'reward'] as const)(
  'keeps committed raid, roster, equipment and wallet atomic on failed %s write',
  async operation => {
    const original = createGame(1700000000000)
    const door = original.rooms.find(room => room.kind === 'entrance')!
    if (operation === 'breach') {
      startRaid(original, 1)
      original.raid!.phase = 'breaching'
      original.raid!.remaining = 0
      original.raid!.gateHp = RAID.gateDamage
    }
    if (operation === 'reward') {
      original.raidRewards.push({ raidId: 'cleared', credits: RAID.credits, item: 'signalPistol' })
      original.items[0].holderId = original.residents[0].id
    }
    const client = newClient()
    await client.loadGame()
    await client.saveGame(original)
    const slots = await readSlots(client.name)
    const candidate = structuredClone(original)
    switch (operation) {
      case 'recruit': expect(perform(candidate, { type: 'recruit' }).ok).toBe(true); break
      case 'assign': expect(perform(candidate, { type: 'assign', residentId: candidate.residents[0].id, roomId: door.id }).ok).toBe(true); break
      case 'upgrade': expect(perform(candidate, { type: 'upgrade', roomId: door.id, expectedLevel: 1 }).ok).toBe(true); break
      case 'breach': advance(candidate, candidate.lastTick + 1000); expect(candidate.raid?.phase).toBe('combat'); break
      case 'reward': expect(perform(candidate, { type: 'claimRaidReward', raidId: 'cleared' }).ok).toBe(true); break
    }
    const put = IDBObjectStore.prototype.put
    const failure = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore, value: unknown, key?: IDBValidKey,
    ) {
      if (key === 'revision') throw new DOMException('磁盘写满', 'QuotaExceededError')
      return put.call(this, value, key)
    })
    try {
      await expect(client.saveGame(candidate)).rejects.toThrow('磁盘写满')
    } finally {
      failure.mockRestore()
    }
    expect(await readSlots(client.name)).toEqual(slots)
    expect((await client.loadGame()).state).toEqual(original)
    await client.saveGame(candidate)
    expect((await client.loadGame()).state).toEqual(candidate)
  }
)

it.each(['last guard slot', 'same reward'] as const)('serializes competing windows racing for %s', async race => {
  const original = createGame(1700000000000)
  const door = original.rooms.find(room => room.kind === 'entrance')!
  original.raidRewards = [{ raidId: 'cleared', credits: RAID.credits, item: 'signalPistol' }]
  const a = newClient()
  await a.loadGame()
  await a.saveGame(original)
  const b = createSaveStore(a.name)
  const candidates = [(await a.loadGame()).state!, (await b.loadGame()).state!]
  candidates.forEach((state, index) => {
    const result = race === 'last guard slot'
      ? perform(state, { type: 'assign', residentId: state.residents[index].id, roomId: door.id })
      : perform(state, { type: 'claimRaidReward', raidId: 'cleared' })
    expect(result.ok).toBe(true)
  })
  const attempts = await Promise.allSettled([a.saveGame(candidates[0]), b.saveGame(candidates[1])])
  expect(attempts.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(attempts.find(result => result.status === 'rejected')?.reason).toBeInstanceOf(SaveConflictError)
  const final = (await b.loadGame()).state!
  expect(final).toEqual(candidates[attempts[0].status === 'fulfilled' ? 0 : 1])
  if (race === 'last guard slot') {
    expect(final.residents.filter(p => p.roomId === door.id)).toHaveLength(2)
  } else {
    // Starter stash is full. Both tabs may compute a partial claim, but only one wallet credit commits.
    expect(final.resources.credits).toBe(original.resources.credits + RAID.credits)
    expect(final.raidRewards).toEqual([{ raidId: 'cleared', credits: 0, item: 'signalPistol' }])
    const before = structuredClone(final)
    expect(perform(final, { type: 'claimRaidReward', raidId: 'cleared' }).ok).toBe(false)
    expect(final).toEqual(before)
  }
})

it.each(['dispatch', 'recall', 'combat', 'terrain', 'recover', 'claim'] as const)(
  'rolls back the expedition %s candidate and preserves retry inputs on failed IDB commit',
  async operation => {
    const state = createGame(1700000000000)
    const person = state.residents[0]
    const dispatch = {type:'dispatchExpedition', residentId:person.id, durationSeconds:3600, kits:0} as const
    if (operation !== 'dispatch') {
      expect(perform(state, dispatch).ok).toBe(true)
      const trip = state.expeditions[0]
      if (operation === 'claim') {
        trip.phase = 'arrived'
        trip.remainingSeconds = 0
        trip.credits = 3
        trip.loot = ['signalPistol']
        state.items[0].holderId = person.id
      } else if (operation === 'terrain') {
        Object.assign(trip,{phase:'encounter',remainingSeconds:1,elapsedSeconds:900,events:1,seed:1788458791,kits:1})
        state.lastTick+=900000
        person.stats.A=1
        person.hp=44
      } else if (operation === 'combat') {
        trip.phase = 'combat'
        trip.remainingSeconds = 1
        trip.elapsedSeconds = 902
        trip.events = 1
        trip.enemy = {id:'enemy', kind:'glowMoth', hp:10}
        state.lastTick += 902000
        person.hp = 1
      } else if (operation === 'recover') {
        person.hp = 0
        trip.phase = 'dead'
        trip.remainingSeconds = 0
      } else advance(state, state.lastTick + 10000)
    }
    const store = newClient()
    await store.loadGame()
    await store.saveGame(state)
    const before = await readSlots(store.name)
    function act() {
      const candidate = structuredClone(state)
      const trip = candidate.expeditions[0]
      switch (operation) {
        case 'dispatch': expect(perform(candidate, dispatch).ok).toBe(true); break
        case 'claim': expect(perform(candidate, {type:'claimExpedition', tripId:trip.id}).ok).toBe(true); break
        case 'recover': expect(perform(candidate, {type:'recoverExpedition', tripId:trip.id}).ok).toBe(true); break
        case 'recall': expect(perform(candidate, {type:'recallExpedition', tripId:trip.id}).ok).toBe(true); break
        case 'terrain':
          advance(candidate,candidate.lastTick+1000)
          expect(trip.kits).toBe(0)
          expect(candidate.residents[0].hp).toBe(77)
          break
        case 'combat':
          advance(candidate, candidate.lastTick + 1000)
          expect(trip.phase).toBe('dead')
          break
      }
      return candidate
    }
    const candidate = act()
    const realPut = IDBObjectStore.prototype.put
    const failed = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore, value: unknown, key?: IDBValidKey,
    ) {
      if (key === 'revision') throw new DOMException('探索事务中止', 'QuotaExceededError')
      return realPut.call(this, value, key)
    })
    try {
      await expect(store.saveGame(candidate)).rejects.toThrow('探索事务中止')
    } finally {
      failed.mockRestore()
    }
    expect(await readSlots(store.name)).toEqual(before)
    expect((await store.loadGame()).state).toEqual(state)
    const retry = act()
    expect(retry).toEqual(candidate)
    await store.saveGame(retry)
    expect((await store.loadGame()).state).toEqual(candidate)
  }
)

it.each(['dispatch', 'claim'] as const)('commits only one of two windows racing to %s an expedition', async operation => {
  const original = createGame(1700000000000)
  const action = {type:'dispatchExpedition', residentId:original.residents[0].id, durationSeconds:3600, kits:0} as const
  if (operation === 'claim') {
    expect(perform(original, action).ok).toBe(true)
    const trip = original.expeditions[0]
    Object.assign(trip, {phase:'arrived', remainingSeconds:0, credits:2, loot:['signalPistol']})
  }
  const a = newClient()
  await a.loadGame()
  await a.saveGame(original)
  const b = createSaveStore(a.name)
  const candidates = [(await a.loadGame()).state!, (await b.loadGame()).state!]
  for (const state of candidates) {
    const result = operation === 'dispatch' ? perform(state, action) :
      perform(state, {type:'claimExpedition', tripId:state.expeditions[0].id})
    expect(result.ok).toBe(true)
  }
  const results = await Promise.allSettled([a.saveGame(candidates[0]), b.saveGame(candidates[1])])
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(r => r.status === 'rejected')?.reason).toBeInstanceOf(SaveConflictError)
  const final = (await b.loadGame()).state!
  expect(final.expeditions).toHaveLength(1)
  expect(final.expeditionDepartures).toHaveLength(1)
  if (operation === 'dispatch') {
    expect(final.resources.credits).toBe(original.resources.credits - EXPLORATION.cost)
    expect(final.nextId).toBe(original.nextId + 1)
  } else {
    expect(final.resources.credits).toBe(original.resources.credits + 2)
    const trip = final.expeditions[0]
    expect(trip).toMatchObject({credits:0,loot:['signalPistol']})
    expect(perform(final, {type:'claimExpedition',tripId:trip.id}).ok).toBe(false)
    final.items[0].holderId = action.residentId
    expect(perform(final, {type:'claimExpedition',tripId:trip.id}).ok).toBe(true)
    await b.saveGame(final)
    expect((await b.loadGame()).state?.expeditions).toEqual([])
  }
})

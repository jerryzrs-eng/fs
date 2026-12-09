import type { State } from '../core/types'
import { decodeSave, encodeSave, SaveCorruptionError, SaveVersionError } from './codec'

export { decodeSave, encodeSave, MAX_SAVE_BYTES, SaveCorruptionError, SaveVersionError } from './codec'

export class SaveConflictError extends Error {
  override name = 'SaveConflictError'
  constructor() {
    super('另一窗口已保存更新的进度。请重新载入以继续。')
  }
}

const STORE = 'saves'
interface Slots {
  current: unknown
  backup: unknown
  revision: number
}

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('请关闭其他游戏窗口后重试存档'))
    }
    request.onerror = () => reject(request.error ?? new Error('无法打开本地存档'))
  })
}

// Issue the three reads in one transaction. IndexedDB dispatches their results
// in request order; the last handler can safely issue atomic follow-up writes.
async function withSlots<T>(
  name: string,
  mode: IDBTransactionMode,
  operation: (slots: Slots, store: IDBObjectStore) => T,
  observe?: (phase: string) => void
): Promise<T> {
  observe?.('opening')
  const database = await openDatabase(name)
  try {
    return await new Promise<T>((resolve, reject) => {
      observe?.('reading-slots')
      const transaction = database.transaction(STORE, mode)
      const store = transaction.objectStore(STORE)
      const current = store.get('current')
      const backup = store.get('backup')
      const revision = store.get('revision')
      let result: T
      let failure: unknown
      revision.onsuccess = () => {
        try {
          const version = revision.result === undefined ? 0 : revision.result
          if (!Number.isSafeInteger(version) || version < 0) throw new SaveCorruptionError('存档修订号损坏')
          observe?.(mode === 'readwrite' ? 'writing-slots' : 'reading-slots')
          result = operation({ current: current.result, backup: backup.result, revision: version }, store)
        } catch (error) {
          failure = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve(result)
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('存档事务已中止'))
    })
  } finally {
    database.close()
  }
}

function readSlot(slot: unknown): State | null {
  if (typeof slot !== 'string') return null
  try {
    return decodeSave(slot)
  } catch (error) {
    // An older installed app must never overwrite newer-format saves.
    if (error instanceof SaveVersionError) throw error
    if (error instanceof SaveCorruptionError) return null
    throw error
  }
}

/** One instance per active game client. Writes compare the last loaded revision. */
export function createSaveStore(databaseName = 'ridgepost-shelter', observe?: (phase: string) => void) {
  let expectedRevision: number | undefined
  let tail = Promise.resolve()

  function sequence<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task)
    tail = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  function loadGame(): Promise<{ state: State | null; recovered: boolean }> {
    return sequence(async () => {
      const slots = await withSlots(databaseName, 'readonly', (value) => value, observe)
      expectedRevision = slots.revision
      const state = readSlot(slots.current)
      if (state) return { state, recovered: false }
      const previous = readSlot(slots.backup)
      if (previous) return { state: previous, recovered: true }
      if (slots.current === undefined && slots.backup === undefined && slots.revision === 0) {
        return { state: null, recovered: false }
      }
      throw new SaveCorruptionError('主存档与备份均无法读取，请导入已导出的存档')
    })
  }

  async function saveGame(state: State): Promise<void> {
    // Snapshot at the call boundary, before queued writes and later simulation ticks.
    const current = encodeSave(state)
    await sequence(async () => {
      if (expectedRevision === undefined) throw new Error('请先读取本地存档')
      const revision = await withSlots(databaseName, 'readwrite', (slots, store) => {
        if (slots.revision !== expectedRevision) throw new SaveConflictError()
        if (slots.current === current) return slots.revision

        if (readSlot(slots.current)) store.put(slots.current, 'backup')
        else if (!readSlot(slots.backup)) store.put(current, 'backup')
        const next = slots.revision + 1
        store.put(current, 'current')
        store.put(next, 'revision')
        return next
      }, observe)
      expectedRevision = revision
    })
  }

  return { loadGame, saveGame }
}

export const { loadGame, saveGame } = createSaveStore()

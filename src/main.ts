import { RULES } from './config/balance'
import { gameAudio } from './presentation/audio/game-audio'
import { presentationMode } from './presentation/mode'
import { presentationDiagnostics } from './presentation/resources'
import type { Action, Controller, State } from './core/types'
import { raidCommit } from './systems/raid-events'
import { advance, createGame, perform } from './systems/game'
import {
  decodeSave,
  encodeSave,
  createSaveStore,
  MAX_SAVE_BYTES,
  SaveConflictError,
  SaveCorruptionError,

} from './storage/save'
import { createPanels } from './ui/panels'
import { createShell } from './ui/shell'
import { createWorld } from './scenes/world'
import { setupLandscape } from './orientation'
import './ui/shell.css'
import './orientation.css'

const startup = document.querySelector<HTMLElement>('#startup')!
const autosaveInterval = 15_000
const errorText = (error: unknown) => (error instanceof Error ? error.message : '无法读写此设备的存档')
const fileState = async (file: File) => {
  if (file.size > MAX_SAVE_BYTES) throw new Error('存档文件过大')
  return decodeSave(await file.text())
}
function exportFile(state: State) {
  const url = URL.createObjectURL(new Blob([encodeSave(state)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '岚谷前哨-' + new Date().toISOString().slice(0, 10) + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
function recoveryScreen(message: string, actions: Record<string, () => void>) {
  startup.hidden = false
  const heading = document.createElement('h2'),
    detail = document.createElement('p')
  heading.textContent = '本地存档'
  detail.textContent = message
  startup.replaceChildren(heading, detail)
  for (const [label, run] of Object.entries(actions)) {
    const button = document.createElement('button')
    button.textContent = label
    button.onclick = run
    startup.append(button)
  }
}

async function start() {
  const query = new URLSearchParams(location.search)
  const diagnostics = query.get('diagnostics') === '1' || query.get('qa') === '1'
  let idbPhase = 'idle'
  let lastWriteError = ''
  let lastWriteMs = 0
  let lastPulse = performance.now()
  let pulseDelay = 0
  const { loadGame, saveGame } = createSaveStore(
    import.meta.env.MODE === 'test-console' ? 'ridgepost-shelter-test-console' : undefined,
    diagnostics ? phase => { idbPhase = phase } : undefined
  )
  let loaded
  try {
    loaded = await loadGame()
  } catch (error) {
    const actions: Record<string, () => void> = { 重新读取: () => location.reload() }
    if (error instanceof SaveCorruptionError) {
      actions['从 JSON 恢复'] = () => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.json,application/json'
        input.onchange = async () => {
          if (!input.files?.[0]) return
          try {
            const replacement = await fileState(input.files[0])
            await saveGame(replacement)
            location.reload()
          } catch (cause) {
            recoveryScreen(errorText(cause), actions)
          }
        }
        input.click()
      }
    }
    recoveryScreen(errorText(error), actions)
    return
  }
  let state = loaded.state ?? createGame()
  const awaySeconds = Math.floor((Date.now() - state.lastTick) / 1000)
  advance(state, Date.now(), true)
  await saveGame(state)
  let persistedTick = state.lastTick
  idbPhase = 'idle'
  gameAudio.start(state)
  let blocked = false,
    suspended = document.hidden
  let pending = 0
  let queue = Promise.resolve()
  let lastAutosave = performance.now()
  let world: ReturnType<typeof createWorld>
  let shell: ReturnType<typeof createShell>
  let panels: ReturnType<typeof createPanels>

  function saveError(error: unknown) {
    if (error instanceof SaveConflictError) {
      blocked = true
      recoveryScreen(error.message, {
        读取最新存档: () => location.reload(),
        导出本窗口进度: () => exportFile(state),
      })
    } else shell.toast('存档失败 · ' + errorText(error))
  }
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    pending++
    const result = queue.then(task).finally(() => {
      pending--
    })
    queue = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }
  async function write(next: State) {
    if (blocked) throw new SaveConflictError()
    const began = diagnostics ? performance.now() : 0
    if (diagnostics) idbPhase = 'encoding'
    try {
      await saveGame(next)
      persistedTick = next.lastTick
      lastWriteError = ''
    } catch (error) {
      if (diagnostics) lastWriteError = errorText(error)
      saveError(error)
      throw error
    } finally {
      if (diagnostics) {
        idbPhase = 'idle'
        lastWriteMs = performance.now() - began
      }
    }
  }
  // A failed wake write must still apply the offline limit on the next attempt.
  let offlineThrough = 0
  function advanceCandidate(next: State, at: number) {
    const silent = next.lastTick < offlineThrough || Math.floor((at - next.lastTick) / 1000) > RULES.clock.stalledSeconds
    const hits = silent ? undefined : gameAudio.capture()
    if (next.lastTick < offlineThrough) advance(next, Math.min(at, offlineThrough), true)
    advance(next, at, false, hits)
    return { silent, hits }
  }
  function persist() {
    return inOrder(async () => {
      await write(state)
      gameAudio.commit(state)
    })
  }
  function refresh(mergedFrom?: string, mergedInto?: string) {
    shell.refresh()
    panels.refresh(mergedFrom, mergedInto)
  }

  function publish(next: State) {
    const delta = raidCommit(state, next)
    state = next
    if (delta) window.dispatchEvent(new CustomEvent('ridgepost:raid-commit', { detail: delta }))
  }

  function replaceState(next: State) {
    return inOrder(async () => {
      advance(next, Date.now(), true)
      await write(next)
      state = next
      gameAudio.rebase(next)
      offlineThrough = 0
      c.place(null)
      world.home()
      refresh()
    })
  }
  const c: Controller = {
    state: () => state,
    async act(action: Action) {
      if (blocked || suspended) return { ok: false, message: '请等待前哨恢复' }
      const at = Date.now()
      return inOrder(async () => {
        if (blocked) return { ok: false, message: '请载入最新进度' }
        const next = structuredClone(state)
        const { silent, hits } = advanceCandidate(next, at)
        const result = perform(next, action)
        if (!result.ok) {
          shell.toast(result.message)
          return result
        }
        const guide = ['collect', 'assign', 'build']
        if (guide[next.tutorial] === (action.type === 'collectBatch' ? 'collect' : action.type))
          perform(next, { type: 'guide', step: next.tutorial === 2 ? 99 : next.tutorial + 1 })
        // The state shown to the player must survive an immediate reload after success.
        try {
          await write(next)
        } catch (error) {
          return { ok: false, message: errorText(error) }
        }
        publish(next)
        if (silent || suspended) gameAudio.rebase(next)
        else gameAudio.commit(next, hits, action)
        const id = result.roomId ?? ('roomId' in action ? action.roomId : null)
        const shownInWorld =
          id && world.feedback(id, document.body.dataset.panelOpen === 'true' ? '' : result.message)
        if (action.type === 'upgrade') refresh(action.roomId, result.roomId)
        else refresh()
        shell.toast(shownInWorld ? '' : result.message)
        return result
      })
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
    place(kind) {
      c.close()
      world.place(kind)
      shell.place(kind)
    },
    zoom: (f) => world.zoom(f),
    home: () => world.home(),
    focus: (id) => world.focus(id),
    toast: (msg) => shell.toast(msg),
    save: persist,
    exportSave: () => exportFile(state),
    async importSave(file) {
      await replaceState(await fileState(file))
      shell.toast('已恢复导入的前哨')
    },
    async restart() {
      await replaceState(createGame())
      shell.toast('新前哨已启用')
    },
  }
  if (import.meta.env.MODE === 'test-console') {
    const { applyTestCommand } = await import('./systems/test-console')
    c.testCommand = command => inOrder(async () => {
      if (blocked || suspended) return { ok: false, message: '请等待前哨恢复' }
      const next = structuredClone(state)
      advanceCandidate(next, Date.now())
      const result = applyTestCommand(next, command)
      if (!result.ok) return result
      try {
        await write(next)
      } catch (error) {
        return { ok: false, message: errorText(error) }
      }
      if (command.type === 'resetTestSave') state = next
      else publish(next)
      if (command.type === 'triggerRaid' || command.type === 'triggerInfestation' || command.type === 'triggerFire') gameAudio.commit(next)
      else gameAudio.rebase(next)
      if (command.type === 'resetTestSave') {
        c.place(null)
        world.home()
      }
      refresh()
      return result
    })
    Object.defineProperty(window, 'shelterTest', { value: c.testCommand })
  }
  shell = createShell(c)
  panels = createPanels(document.querySelector('#panels')!, c)
  world = createWorld(document.querySelector('#world')!, c)
  if (new URLSearchParams(location.search).get('qa') === '1') {
    Object.defineProperty(window, '__shelterSnapshot', { value: () => structuredClone(state) })
  }
  Object.defineProperty(window, '__presentationDiagnostics', { value: presentationDiagnostics })
  if (diagnostics) Object.defineProperty(window, '__clockDiagnostics', { value: () => ({
    wall: Date.now(), lastTick: state.lastTick, persistedTick, visibility: document.visibilityState,
    mode: presentationMode(), suspended, blocked, pending, idbPhase, lastWriteMs, lastWriteError,
    pulseDelay, sincePulseMs: performance.now() - lastPulse,
    raid: state.raid && { phase: state.raid.phase, room: state.raid.roomId, target: state.raid.targetId,
      remaining: state.raid.remaining, enemies: state.raid.enemies.length },
  }) })
  startup.hidden = true
  if (loaded.recovered) shell.toast('已从上一次有效备份恢复前哨')
  else if (awaySeconds >= 60) shell.toast('欢迎回来，离线期间的库存和生产已结算')
  window.setInterval(() => {
    if (diagnostics) {
      const pulse = performance.now()
      pulseDelay = Math.max(0, pulse - lastPulse - 1000)
      lastPulse = pulse
    }
    if (suspended || document.hidden || pending || blocked) return
    const at = Date.now()
    void inOrder(async () => {
      if (blocked || at - state.lastTick < 1000) return
      const next = structuredClone(state)
      const { silent, hits } = advanceCandidate(next, at)
      const mustSave = !!state.raid || !!next.raid || state.incidents.some(i => i.type === 'infestation')
        || next.incidents.some(i => i.type === 'infestation') || next.nextId !== state.nextId
        || state.lastTick < offlineThrough || performance.now() - lastAutosave >= autosaveInterval
      if (mustSave) {
        await write(next)
        lastAutosave = performance.now()
      }
      publish(next)
      if (mustSave) {
        if (silent || suspended) gameAudio.rebase(next)
        else gameAudio.commit(next, hits)
      }
      if (!suspended) refresh()
    }).catch(() => {})
  }, 1000)
  const saveTransition = (offline: boolean) => {
    const at = Date.now()
    void inOrder(async () => {
      if (blocked) return
      if (offline) offlineThrough = Math.max(at, offlineThrough)
      const next = structuredClone(state)
      advanceCandidate(next, at)
      await write(next)
      publish(next)
      gameAudio.rebase(next, false)
      if (!suspended) refresh()
    }).catch(() => {})
  }
  const sleep = () => {
    if (suspended || blocked) return
    suspended = true
    saveTransition(false)
  }
  const wake = () => {
    if (!suspended || document.hidden || blocked) return
    suspended = false
    saveTransition(true)
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()))
  window.addEventListener('pagehide', sleep)
  window.addEventListener('pageshow', wake)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      c.place(null)
      c.close()
    }
  })
}
async function prepareOffline() {
  const root = document.documentElement
  if (!import.meta.env.PROD) {
    root.dataset.offline = 'dev'
    return
  }
  if (!('serviceWorker' in navigator)) {
    root.dataset.offline = 'unavailable'
    return
  }
  root.dataset.offline = 'loading'
  try {
    const registration = await navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), {
      scope: './',
    })
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) root.dataset.offline = 'unavailable'
    })
    await navigator.serviceWorker.ready
    root.dataset.offline = 'ready'
  } catch {
    root.dataset.offline = 'unavailable'
  }
}
setupLandscape()
void prepareOffline()
void start().catch((error) => recoveryScreen(errorText(error), { 重新打开: () => location.reload() }))

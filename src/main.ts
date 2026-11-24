import type { Action, Controller, State } from './core/types'
import { advance, createGame, perform } from './systems/game'
import {
  decodeSave,
  encodeSave,
  loadGame,
  MAX_SAVE_BYTES,
  SaveConflictError,
  SaveCorruptionError,
  saveGame,
} from './storage/save'
import { createPanels } from './ui/panels'
import { createShell } from './ui/shell'
import { createWorld } from './scenes/world'
import './ui/shell.css'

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
  let blocked = false,
    replacing = false,
    suspended = document.hidden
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
  async function persist() {
    if (blocked) throw new SaveConflictError()
    try {
      await saveGame(state)
    } catch (error) {
      saveError(error)
      throw error
    }
  }
  function checkpoint() {
    if (!blocked && !replacing) void persist().catch(() => {})
  }
  function refresh() {
    shell.refresh()
    panels.refresh()
  }

  async function replaceState(next: State) {
    if (blocked || replacing) throw new Error('请等待当前存档操作完成')
    replacing = true
    try {
      advance(next, Date.now(), true)
      await saveGame(next)
      state = next
      c.place(null)
      world.home()
      refresh()
    } catch (error) {
      saveError(error)
      throw error
    } finally {
      replacing = false
    }
  }
  const c: Controller = {
    state: () => state,
    act(action: Action) {
      if (blocked || replacing || suspended) return { ok: false, message: '请等待前哨恢复' }
      advance(state, Date.now())
      const result = perform(state, action)
      let shownInWorld = false
      if (result.ok) {
        const guide = ['collect', 'assign', 'build']
        if (guide[state.tutorial] === action.type)
          perform(state, { type: 'guide', step: state.tutorial === 2 ? 99 : state.tutorial + 1 })
        const id = result.roomId ?? ('roomId' in action ? action.roomId : null)
        if (id)
          shownInWorld = world.feedback(id, document.body.dataset.panelOpen === 'true' ? '' : result.message)
        checkpoint()
      }
      refresh()
      if (!shownInWorld) shell.toast(result.message)
      return result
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
  shell = createShell(c)
  panels = createPanels(document.querySelector('#panels')!, c)
  world = createWorld(document.querySelector('#world')!, c)
  if (new URLSearchParams(location.search).get('qa') === '1') {
    Object.defineProperty(window, '__shelterSnapshot', { value: () => structuredClone(state) })
  }
  startup.hidden = true
  if (loaded.recovered) shell.toast('已从上一次有效备份恢复前哨')
  else if (awaySeconds >= 60) shell.toast('欢迎回来，离线期间的库存和生产已结算')
  window.setInterval(() => {
    if (suspended || document.hidden || replacing || blocked) return
    advance(state, Date.now())
    refresh()
    if (performance.now() - lastAutosave >= autosaveInterval) {
      lastAutosave = performance.now()
      checkpoint()
    }
  }, 1000)
  const sleep = () => {
    if (suspended || replacing || blocked) return
    advance(state, Date.now())
    suspended = true
    checkpoint()
  }
  const wake = () => {
    if (!suspended || document.hidden || replacing || blocked) return
    advance(state, Date.now(), true)
    suspended = false
    checkpoint()
    refresh()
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
void prepareOffline()
void start().catch((error) => recoveryScreen(errorText(error), { 重新打开: () => location.reload() }))

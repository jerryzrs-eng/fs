import { raidRoute } from '../systems/raids'
import { hasDefense, phaseLabels } from './defense'
import { esc } from './html'
import type { Controller, EnemyKind, ItemKind, Raid, Stat } from '../core/types'
import { RAID, ENEMY_TYPES, ITEM_TYPES, RULES, STAT_NAMES } from '../config/balance'
import {
  getTestCommand,
  queryCapacity,
  queryPopulationStatus,
  readState,
  roomSpec,
  type GrowthViewAdapter,
  type PresentationController,
  type PresentationRoom,
  type TestCommand,
} from './growth-view'
import { icon } from './icons'
import './test-console.css'

const STATS: readonly Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']
const FG_PRESETS: ReadonlyArray<{ seconds: number; label: string }> = [
  { seconds: 60, label: '+60秒' },
  { seconds: 300, label: '+5分' },
  { seconds: 1800, label: '+30分' },
  { seconds: 3600, label: '+1时' },
]
const OFFLINE_PRESETS: ReadonlyArray<{ seconds: number; label: string }> = [
  { seconds: 600, label: '+10分' },
  { seconds: 3600, label: '+1时' },
  { seconds: 28800, label: '+8时' },
  { seconds: 86400, label: '+1天' },
]

function floorLabel(y: number): string {
  return `B${String(y + 1).padStart(2, '0')}`
}
function sectionLabel(x: number): string {
  return x < 0 ? `西${-x}` : x > 0 ? `东${x}` : '中轴'
}
function roomOptionLabel(room: PresentationRoom): string {
  return `${floorLabel(room.y)}·${sectionLabel(room.x)} ${roomSpec(room.kind).name}`
}

export interface TestConsoleHandle {
  open: (preferredResidentId?: string) => void
  close: () => void
  toggle: () => void
  isOpen: () => boolean
  onMainPanelOpen: () => void
  refresh: (preferredResidentId?: string) => void
  destroy: () => void
}

export function mountTestConsole(
  container: HTMLElement,
  c: Controller | PresentationController,
  adapter?: GrowthViewAdapter
): TestConsoleHandle | null {
  const runCommand = getTestCommand(c)
  if (!runCommand) return null

  const doc = container.ownerDocument ?? document
  let opened = false
  let busy = false
  let pendingSteps = 0
  let resetArmed = false
  let timeMode: 'foreground' | 'offline' = 'foreground'
  let statusText = ''
  let statusError = false
  let selectedResidentId = ''
  let selectedStat: Stat = 'S'
  let selectedRoomId = ''

  const pill = doc.createElement('button')
  pill.type = 'button'
  pill.id = 'test-console-pill'
  pill.className = 'fs-tc-pill'
  pill.dataset.testConsoleToggle = 'true'
  pill.setAttribute('aria-label', '打开测试控制台')
  pill.setAttribute('aria-expanded', 'false')
  pill.innerHTML = `${icon('console', 17)}<span>测试台</span>`

  const panel = doc.createElement('aside')
  panel.id = 'test-console'
  panel.className = 'fs-test-console'
  panel.hidden = true
  panel.setAttribute('role', 'region')
  panel.setAttribute('aria-label', '开发测试控制台')

  panel.innerHTML = `
    <div class="tc-head">
      ${icon('console', 19)}
      <div class="tc-head-title">
        <strong>测试控制台</strong>
        <small data-tc-status role="status" aria-live="polite">测试库隔离 · 不改正式存档</small>
      </div>
      <button type="button" class="tc-close" data-tc-action="close" aria-label="收起测试控制台" title="收起测试控制台">${icon('close', 17)}</button>
    </div>
    <div class="tc-scroll">
      <section class="tc-card" data-tc-section="credits">
        <div class="tc-card-head"><h3>建设券设定</h3><span data-tc-credits-meta></span></div>
        <div class="tc-row">
          <input type="number" class="tc-input tc-grow" min="0" step="100" data-tc-credits-input aria-label="建设券数量">
          <button type="button" class="tc-btn is-primary" data-tc-action="set-credits">设定</button>
        </div>
        <div class="tc-grid-4">
          <button type="button" class="tc-btn" data-tc-credit-preset="0">0</button>
          <button type="button" class="tc-btn" data-tc-credit-preset="1000">1千</button>
          <button type="button" class="tc-btn" data-tc-credit-preset="5000">5千</button>
          <button type="button" class="tc-btn" data-tc-credit-preset="50000">5万</button>
        </div>
      </section>

      <section class="tc-card" data-tc-section="resident">
        <div class="tc-card-head"><h3>居民生成</h3><span data-tc-pop-meta></span></div>
        <button type="button" class="tc-btn is-primary" data-tc-action="generate-resident">${icon('people', 15)}<span>随机生成一名居民</span></button>
      </section>

      <section class="tc-card" data-tc-section="stat">
        <div class="tc-card-head"><h3>居民属性与生命</h3><span>1 – 10</span></div>
        <select class="tc-select" data-tc-resident aria-label="选择居民"></select>
        <div class="tc-row">
          <select class="tc-select tc-grow" data-tc-stat aria-label="选择属性">
            ${STATS.map((st) => `<option value="${st}">${st} · ${STAT_NAMES[st]}</option>`).join('')}
          </select>
          <button type="button" class="tc-btn" data-tc-action="stat-dec" aria-label="属性减一">${icon('minus', 15)}</button>
          <input type="number" class="tc-input" min="1" max="10" step="1" value="5" data-tc-stat-value aria-label="基础属性值" style="width:58px;text-align:center">
          <button type="button" class="tc-btn" data-tc-action="stat-inc" aria-label="属性加一">${icon('plus', 15)}</button>
        </div>
        <button type="button" class="tc-btn is-primary" data-tc-action="set-stat">应用基础属性</button>
        <div class="tc-row" data-tc-survival>
          <input type="number" class="tc-input tc-grow" min="0" step="1" data-tc-hp aria-label="目标生命值">
          <button type="button" class="tc-btn" data-tc-action="set-hp">设定生命</button>
        </div>
      </section>

      <section class="tc-card" data-tc-section="time">
        <div class="tc-card-head"><h3>时间推进</h3><span data-tc-time-meta>前台 ≤1h</span></div>
        <div class="tc-grid-2">
          <button type="button" class="tc-btn is-active" data-tc-time-mode="foreground" aria-pressed="true">前台逐秒</button>
          <button type="button" class="tc-btn" data-tc-time-mode="offline" aria-pressed="false">离线结算</button>
        </div>
        <div class="tc-grid-4" data-tc-time-presets></div>
        <div class="tc-row">
          <input type="number" class="tc-input tc-grow" min="1" max="3600" step="60" value="120" data-tc-seconds aria-label="推进秒数">
          <button type="button" class="tc-btn is-primary" data-tc-action="advance-custom">推进秒数</button>
        </div>
      </section>

      <section class="tc-card" data-tc-section="fire">
        <div class="tc-card-head"><h3>房间事故</h3><span data-tc-fire-meta></span></div>
        <div class="tc-row">
          <select class="tc-select tc-grow" data-tc-room aria-label="选择事故房间"></select>
          <button type="button" class="tc-btn is-danger" data-tc-action="trigger-fire">点火</button>
        </div>
        <div class="tc-row" data-tc-survival>
          <select class="tc-select tc-grow" data-tc-enemy aria-label="生物类型">${Object.entries(ENEMY_TYPES).map(([key, def]) => `<option value="${key}">${def.name}</option>`).join('')}</select>
          <input type="number" class="tc-input" data-tc-count min="1" max="${RULES.combat.maxEnemies}" step="1" value="1" aria-label="生物数量" style="width:50px">
          <button type="button" class="tc-btn is-danger" data-tc-action="trigger-infestation">触发入侵</button>
        </div>
      </section>
      <section class="tc-card" data-tc-survival>
        <div class="tc-card-head"><h3>医疗与装备库存</h3></div>
        <div class="tc-row">
          <input type="number" class="tc-input tc-grow" data-tc-kits step="1" value="1" aria-label="医疗包增减数量">
          <button type="button" class="tc-btn" data-tc-action="adjust-kits">增减医疗包</button>
        </div>
        <div class="tc-row">
          <select class="tc-select tc-grow" data-tc-item aria-label="装备种类">${Object.entries(ITEM_TYPES).map(([key, def]) => `<option value="${key}">${def.name}</option>`).join('')}</select>
          <button type="button" class="tc-btn" data-tc-action="generate-item">装备入库</button>
        </div>
      </section>

      <section class="tc-card" data-tc-section="raid">
        <div class="tc-card-head"><h3>外部入侵</h3><span data-tc-raid-status></span></div>
        <div class="tc-row">
          <select class="tc-select" aria-label="外敌类型"><option value="raider">${RAID.enemy.name}</option></select>
          <input class="tc-input tc-grow" data-tc-raiders type="number" min="1" max="${RAID.maxEnemies}" value="1" aria-label="外敌数量">
          <button class="tc-btn is-danger" data-tc-action="trigger-raid">触发外袭</button>
        </div>
        <div class="tc-row"><select class="tc-select tc-grow" data-tc-phase aria-label="外袭目标阶段">${Object.entries(phaseLabels).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>
          <button class="tc-btn" data-tc-action="advance-raid">推进至阶段</button></div>
        <div class="tc-row"><input class="tc-input tc-grow" type="number" value="1" min="1" data-tc-gate-hp aria-label="攻门耐久">
          <button class="tc-btn" data-tc-action="gate-hp">设定门体耐久</button></div>
        <p class="tc-hint" data-tc-route></p>
        <div class="tc-row"><label><input type="checkbox" data-tc-full-storage>填满仓库</label>
          <button class="tc-btn" data-tc-action="raid-reward">生成待领战果</button></div>
      </section>
      <section class="tc-card" data-tc-section="reset">
        <div class="tc-card-head"><h3>测试存档管理</h3><span>二次确认</span></div>
        <button type="button" class="tc-btn is-muted" data-tc-action="arm-reset">重置测试存档</button>
        <div data-tc-reset-confirm hidden>
          <p class="tc-hint">确认重建当前测试前哨？正式库存档不受影响。</p>
          <div class="tc-grid-2" style="margin-top:6px">
            <button type="button" class="tc-btn" data-tc-action="cancel-reset">取消</button>
            <button type="button" class="tc-btn is-danger" data-tc-action="confirm-reset">确认重置</button>
          </div>
        </div>
      </section>
    </div>
  `

  container.append(pill, panel)

  const statusEl = panel.querySelector<HTMLElement>('[data-tc-status]')!
  const creditsMeta = panel.querySelector<HTMLElement>('[data-tc-credits-meta]')!
  const creditsInput = panel.querySelector<HTMLInputElement>('[data-tc-credits-input]')!
  const popMeta = panel.querySelector<HTMLElement>('[data-tc-pop-meta]')!
  const residentSelect = panel.querySelector<HTMLSelectElement>('[data-tc-resident]')!
  const statSelect = panel.querySelector<HTMLSelectElement>('[data-tc-stat]')!
  const statValueInput = panel.querySelector<HTMLInputElement>('[data-tc-stat-value]')!
  const timeMeta = panel.querySelector<HTMLElement>('[data-tc-time-meta]')!
  const timePresetsHost = panel.querySelector<HTMLElement>('[data-tc-time-presets]')!
  const secondsInput = panel.querySelector<HTMLInputElement>('[data-tc-seconds]')!
  const fireMeta = panel.querySelector<HTMLElement>('[data-tc-fire-meta]')!
  const roomSelect = panel.querySelector<HTMLSelectElement>('[data-tc-room]')!
  const armResetBtn = panel.querySelector<HTMLButtonElement>('[data-tc-action="arm-reset"]')!
  const resetConfirmBox = panel.querySelector<HTMLElement>('[data-tc-reset-confirm]')!

  let renderedPresetMode: 'foreground' | 'offline' | null = null

  function syncTimePresets() {
    if (renderedPresetMode === timeMode) return
    renderedPresetMode = timeMode
    const presets = timeMode === 'foreground' ? FG_PRESETS : OFFLINE_PRESETS
    timePresetsHost.innerHTML = presets
      .map(
        (p) =>
          `<button type="button" class="tc-btn" data-tc-advance="${p.seconds}">${p.label}</button>`
      )
      .join('')
    secondsInput.max = timeMode === 'foreground' ? '3600' : '604800'
    timeMeta.textContent = timeMode === 'foreground' ? '前台 ≤3600秒' : '离线 ≤7天'
    panel.querySelectorAll<HTMLButtonElement>('[data-tc-time-mode]').forEach((btn) => {
      const active = btn.dataset.tcTimeMode === timeMode
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', String(active))
    })
  }

  function syncStatInputFromState() {
    const s = readState(c)
    const person = s.residents.find((p) => p.id === selectedResidentId)
    if (person && doc.activeElement !== statValueInput) {
      statValueInput.value = String(person.stats[selectedStat])
    }
  }

  function refresh(preferredResidentId?: string) {
    const s = readState(c)
    const caps = queryCapacity(s)
    const pop = queryPopulationStatus(s, adapter)

    creditsMeta.textContent = `${Math.floor(s.resources.credits)} / ${caps.credits}`
    if (doc.activeElement !== creditsInput && (!creditsInput.value || !opened)) {
      creditsInput.value = String(Math.floor(s.resources.credits))
    }
    creditsInput.max = String(caps.credits)

    popMeta.textContent = `${pop.count}/${pop.capacity}床 · 峰${pop.peak}`

    if (!opened && preferredResidentId && s.residents.some((r) => r.id === preferredResidentId)) {
      selectedResidentId = preferredResidentId
    } else if (!s.residents.some((r) => r.id === selectedResidentId)) {
      selectedResidentId = s.residents[0]?.id ?? ''
    }

    if (doc.activeElement !== residentSelect) {
      const nextResidentOptions = s.residents
        .map((r) => {
          const sex = r.sex === 'female' ? '女' : r.sex === 'male' ? '男' : ''
          const label = `${r.name}${sex ? `(${sex})` : ''} · ${selectedStat}:${r.stats[selectedStat]}`
          return `<option value="${esc(r.id)}">${esc(label)}</option>`
        })
        .join('')
      if (residentSelect.innerHTML !== nextResidentOptions) {
        residentSelect.innerHTML = nextResidentOptions
      }
      residentSelect.value = selectedResidentId
    }
    if (doc.activeElement !== statSelect) {
      statSelect.value = selectedStat
    }
    syncStatInputFromState()

    const sortedRooms = [...s.rooms].sort((a, b) => {
      const aBurn = a.kind !== 'entrance' && a.kind !== 'lift' ? 0 : 1
      const bBurn = b.kind !== 'entrance' && b.kind !== 'lift' ? 0 : 1
      return aBurn - bBurn || a.y - b.y || a.x - b.x
    })
    if (!sortedRooms.some((r) => r.id === selectedRoomId)) {
      selectedRoomId = sortedRooms[0]?.id ?? ''
    }
    if (doc.activeElement !== roomSelect) {
      const nextRoomOptions = sortedRooms
        .map((r) => `<option value="${esc(r.id)}">${esc(roomOptionLabel(r))}</option>`)
        .join('')
      if (roomSelect.innerHTML !== nextRoomOptions) {
        roomSelect.innerHTML = nextRoomOptions
      }
      roomSelect.value = selectedRoomId
    }
    fireMeta.textContent = s.incidents.length ? `事故中 (${s.incidents.length})` : '无事故'
    for (const el of panel.querySelectorAll<HTMLElement>('[data-tc-survival]')) el.hidden = s.version < 5

    const defense = panel.querySelector<HTMLElement>('[data-tc-section=raid]')!
    defense.hidden = !hasDefense(s)
    if (opened && hasDefense(s)) {
      const raid = s.raid
      panel.querySelector('[data-tc-raid-status]')!.textContent = raid ? phaseLabels[raid.phase] : '平静'
      const route = raidRoute(s)
      const names = (ids: string[]) => ids.map(id => {
        const room = s.rooms.find(r => r.id === id)
        return room ? roomOptionLabel(room) : id
      }).join(' → ')
      panel.querySelector('[data-tc-route]')!.textContent = raid
        ? `已访问 ${names(raid.visited)}。当前位置 ${names([raid.roomId])}。可达路线 ${names(route) || '无'}。`
        : '等待外袭'
    }
    syncTimePresets()

    armResetBtn.hidden = resetArmed
    resetConfirmBox.hidden = !resetArmed

    const message = statusText || '测试库隔离 · 不改正式存档'
    if (statusEl.textContent !== message) statusEl.textContent = message
    statusEl.classList.toggle('is-error', Boolean(statusText) && statusError)

    panel.querySelectorAll<HTMLButtonElement>('button.tc-btn').forEach((btn) => {
      const step = btn.dataset.tcAction === 'stat-inc' || btn.dataset.tcAction === 'stat-dec'
      btn.disabled = busy || (pendingSteps > 0 && !step)
    })
    residentSelect.disabled = busy || pendingSteps > 0 || s.residents.length === 0
    statSelect.disabled = busy || pendingSteps > 0 || s.residents.length === 0
    roomSelect.disabled = busy || s.rooms.length === 0
  }

  function applyVisibility(nextOpen: boolean) {
    opened = nextOpen
    panel.hidden = !opened
    pill.hidden = opened
    pill.setAttribute('aria-expanded', String(opened))
    if (opened) {
      doc.body.dataset.consoleOpen = 'true'
      creditsInput.value = String(Math.floor(readState(c).resources.credits))
      refresh()
    } else {
      resetArmed = false
      delete doc.body.dataset.consoleOpen
    }
  }

  async function dispatchTest(cmd: TestCommand, okDetail: string) {
    const step = cmd.type === 'adjustStat'
    if (busy || (!step && pendingSteps > 0)) return
    if (step) pendingSteps++
    else busy = true
    statusText = ''
    refresh()
    try {
      const result = await runCommand!(cmd)
      if (!result.ok) {
        statusError = true
        statusText = result.message || '测试命令未生效'
      } else {
        statusError = false
        statusText = okDetail || result.message || '测试命令已执行'
        if (cmd.type === 'setCredits') {
          creditsInput.value = String(Math.floor(readState(c).resources.credits))
        }
        if (cmd.type === 'resetTestSave') {
          resetArmed = false
          creditsInput.value = String(Math.floor(readState(c).resources.credits))
        }
      }
    } catch (error) {
      statusError = true
      statusText = error instanceof Error ? error.message : '测试命令失败'
    } finally {
      if (step) pendingSteps--
      else busy = false
      refresh()
    }
  }

  pill.addEventListener('click', () => applyVisibility(true))

  residentSelect.addEventListener('change', () => {
    selectedResidentId = residentSelect.value
    syncStatInputFromState()
  })

  statSelect.addEventListener('change', () => {
    selectedStat = statSelect.value as Stat
    refresh()
  })

  roomSelect.addEventListener('change', () => {
    selectedRoomId = roomSelect.value
  })

  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault?.()
      e.stopPropagation()
      applyVisibility(false)
      pill.focus({ preventScroll: true })
    }
  })

  panel.addEventListener('click', async (e) => {
    const target = e.target instanceof Element ? e.target : null
    const btn = target?.closest<HTMLButtonElement>('button')
    if (!btn || btn.disabled) return

    if (btn.dataset.tcCreditPreset !== undefined) {
      const amount = Number(btn.dataset.tcCreditPreset)
      creditsInput.value = String(amount)
      await dispatchTest({ type: 'setCredits', amount }, `建设券已设为 ${amount}`)
      return
    }

    if (btn.dataset.tcTimeMode) {
      timeMode = btn.dataset.tcTimeMode as 'foreground' | 'offline'
      statusText = ''
      refresh()
      return
    }

    if (btn.dataset.tcAdvance !== undefined) {
      const seconds = Number(btn.dataset.tcAdvance)
      await dispatchTest(
        { type: 'advanceTime', seconds, mode: timeMode },
        `${timeMode === 'offline' ? '离线' : '前台'}已推进 ${seconds} 秒`
      )
      return
    }

    switch (btn.dataset.tcAction) {
      case 'close':
        applyVisibility(false)
        pill.focus({ preventScroll: true })
        return
      case 'set-credits': {
        const amount = Math.trunc(Number(creditsInput.value))
        await dispatchTest({ type: 'setCredits', amount }, `建设券已设为 ${amount}`)
        return
      }
      case 'generate-resident':
        await dispatchTest({ type: 'generateResident' }, '已生成新居民')
        return
      case 'stat-dec':
      case 'stat-inc': {
        const delta = btn.dataset.tcAction === 'stat-inc' ? 1 : -1
        await dispatchTest(
          { type: 'adjustStat', residentId: selectedResidentId, stat: selectedStat, delta },
          `基础${STAT_NAMES[selectedStat]} ${delta > 0 ? '+1' : '−1'}`
        )
        return
      }
      case 'set-stat': {
        const value = Math.trunc(Number(statValueInput.value))
        await dispatchTest(
          { type: 'setStat', residentId: selectedResidentId, stat: selectedStat, value },
          `已将基础 ${STAT_NAMES[selectedStat]} 设为 ${value}`
        )
        return
      }
      case 'advance-custom': {
        const seconds = Math.trunc(Number(secondsInput.value))
        await dispatchTest(
          { type: 'advanceTime', seconds, mode: timeMode },
          `${timeMode === 'offline' ? '离线' : '前台'}已推进 ${seconds} 秒`
        )
        return
      }
      case 'set-hp':
        await dispatchTest({ type: 'setHP', residentId: selectedResidentId, value: panel.querySelector<HTMLInputElement>('[data-tc-hp]')!.valueAsNumber }, '生命值已设定')
        return
      case 'trigger-raid':
        await dispatchTest({ type: 'triggerRaid', kind: 'raider', count: panel.querySelector<HTMLInputElement>('[data-tc-raiders]')!.valueAsNumber }, '')
        return
      case 'advance-raid':
        await dispatchTest({ type: 'advanceRaidTo', phase: panel.querySelector<HTMLSelectElement>('[data-tc-phase]')!.value as Raid['phase'] }, '')
        return
      case 'gate-hp':
        await dispatchTest({ type: 'setGateHP', hp: panel.querySelector<HTMLInputElement>('[data-tc-gate-hp]')!.valueAsNumber }, '')
        return
      case 'raid-reward':
        await dispatchTest({ type: 'prepareRaidReward', fullStorage: panel.querySelector<HTMLInputElement>('[data-tc-full-storage]')!.checked }, '测试战果已就绪')
        return
      case 'trigger-infestation':
        await dispatchTest({ type: 'triggerInfestation', roomId: selectedRoomId,
          kind: panel.querySelector<HTMLSelectElement>('[data-tc-enemy]')!.value as EnemyKind,
          count: panel.querySelector<HTMLInputElement>('[data-tc-count]')!.valueAsNumber }, '已在目标房间触发生物入侵')
        return
      case 'adjust-kits':
        await dispatchTest({ type: 'adjustKits', delta: panel.querySelector<HTMLInputElement>('[data-tc-kits]')!.valueAsNumber }, '医疗库存已更新')
        return
      case 'generate-item':
        await dispatchTest({ type: 'generateItem', kind: panel.querySelector<HTMLSelectElement>('[data-tc-item]')!.value as ItemKind }, '装备已入库')
        return
      case 'trigger-fire':
        await dispatchTest({ type: 'triggerFire', roomId: selectedRoomId }, '已在目标房间触发火灾')
        return
      case 'arm-reset':
        resetArmed = true
        statusText = ''
        refresh()
        return
      case 'cancel-reset':
        resetArmed = false
        refresh()
        return
      case 'confirm-reset':
        await dispatchTest({ type: 'resetTestSave', confirm: true }, '测试存档已重置')
        return
    }
  })

  refresh()

  return {
    open(preferredResidentId?: string) {
      if (preferredResidentId) selectedResidentId = preferredResidentId
      applyVisibility(true)
    },
    close() {
      applyVisibility(false)
    },
    toggle() {
      applyVisibility(!opened)
    },
    isOpen: () => opened,
    onMainPanelOpen() {
      const width = container.clientWidth || doc.documentElement.clientWidth || 1024
      if (opened && width < 840) applyVisibility(false)
    },
    refresh,
    destroy() {
      delete doc.body.dataset.consoleOpen
      pill.remove()
      panel.remove()
    },
  }
}

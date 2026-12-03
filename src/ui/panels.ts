import { expeditionBoard, hasExploration, residentExpedition, tripLabels } from './exploration'
import { isAway } from '../systems/expedition-presence'
import { EXPLORATION } from '../config/balance'
import { entrancePanel, hasDefense, raidCombatPanel } from './defense'
import { batchFeedback, batchPanel } from './batch'
import { PRODUCTS } from '../systems/production'
import type { Product } from '../core/types'
import './batch.css'
import { environmentArtURL, useClassicImageOnError } from '../presentation/environment-art'
import { audioSettingsMarkup } from '../presentation/audio/preferences'
import { featureEnabled, presentationMode, setPresentationMode } from '../presentation/mode'
import { battlePanel, hasSurvival, medicalStock, residentCare } from './survival'
import { medicalCapacity, medicalCollectReason, medicalStorage } from '../systems/medical'
import { equipmentOf, itemStorage, storageContribution } from '../systems/equipment'
import { equipmentPage, equipmentRoster, hasEquipment, inventory, isItemKind, residentSlots, type EquipmentPage } from './equipment'
import { isRenderQuality, qualityLabels, renderQuality, setRenderQuality } from './render-quality'
import { isMotionMode, motionMode, motionModes, setMotionMode } from './motion'
import { esc } from './html'
import type { Controller, Resident, Resource, Room, Stat, State, View } from '../core/types'
import { ITEM_TYPES, RESOURCE_NAMES, STAT_NAMES } from '../config/balance'
import {
  maxHP,
  output,
  populationCap,
  recruitWait,
  roomSeconds,
  rushRisk,
  staff,
  upgradeCost,
  workerCap,
  xpNeeded,
} from '../systems/game'
import {
  TRAINING_ROOM_KINDS,
  baseStatLimit,
  describePairReason,
  dispatchAction,
  effectiveStatLimit,
  gearSpec,
  getTestCommand,
  hasModelRoomKind,
  isPopulationV03Enabled,
  isStrengthBuildEnabled,
  isTrainingRoomKind,
  pairRequiredSeconds,
  placeRoomKind,
  queryBuildCost,
  queryBuildingUnlock,
  queryCapacity,
  queryConsumption,
  queryIsPowered,
  queryLifeStatus,
  queryPairReason,
  queryPortraitIndex,
  queryPopulationStatus,
  queryResidentRadar,
  queryReserves,
  queryRoomStatus,
  queryStatBreakdown,
  queryTrainingStatus,
  readGear,
  readState,
  roomSpec,
  roomTrainingStat,
  trainingTargetStat,
  type GrowthViewAdapter,
  type LifeStatusView,
  type PresentationController,
  type PresentationKind,
  type PresentationResident,
  type PresentationRoom,
  type PresentationState,
  type ResidentRadarView,
  type TrainingView,
} from './growth-view'
import { icon } from './icons'
import './panels.css'

const catalogOrder: PresentationKind[] = [
  'power',
  'diner',
  'water',
  'quarters',
  'storageRoom',
  'medbay',
  'lift',
  ...TRAINING_ROOM_KINDS,
]
const v02CatalogOrder: PresentationKind[] = ['power', 'diner', 'water', 'quarters', 'strengthRoom', 'lift']
const resources: Resource[] = ['power', 'food', 'water', 'credits']
const descriptions: Record<PresentationKind, string> = {
  medbay: '以智力生产和储存医疗包',
  storageRoom: '扩充装备仓位，订领武器与服装',
  power: '为设施供电',
  diner: '烹饪食物',
  water: '过滤饮用水',
  quarters: '增加居住容量与家庭配对',
  lift: '连接上下楼层',
  entrance: '连接地表与地下通道',
  strengthRoom: '锻炼居民基础力量',
  perceptionRoom: '锻炼居民基础感知',
  agilityRoom: '锻炼居民基础敏捷',
  intelligenceRoom: '锻炼居民基础智力',
  enduranceRoom: '锻炼居民基础耐力',
  charismaRoom: '锻炼居民基础魅力',
  luckRoom: '锻炼居民基础幸运',
}
const accents: Record<PresentationKind, string> = {
  medbay: 'teal',
  storageRoom: 'moss',
  power: 'ochre',
  diner: 'rust',
  water: 'aqua',
  quarters: 'plum',
  lift: 'slate',
  entrance: 'moss',
  strengthRoom: 'cobalt',
  perceptionRoom: 'teal',
  agilityRoom: 'amber',
  intelligenceRoom: 'indigo',
  enduranceRoom: 'olive',
  charismaRoom: 'rose',
  luckRoom: 'jade',
}
const viewNames: Record<View, string> = {
  storage: '装备仓库',
  build: '建造目录',
  people: '居民名册',
  log: '值守记录',
  settings: '前哨设置',
  room: '房间详情',
  resident: '居民档案',
}
const viewIcons: Record<View, string> = {
  storage: 'storageRoom',
  build: 'build',
  people: 'people',
  log: 'log',
  settings: 'settings',
  room: 'home',
  resident: 'people',
}
const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })

function attr(name: string, value: string): string {
  return `data-${name}="${esc(value)}"`
}
function level(n: number): string {
  return `Lv.${n}`
}
function floor(n: number): string {
  return `B${String(n + 1).padStart(2, '0')}`
}
function section(x: number): string {
  return x < 0 ? `西 ${-x}` : x > 0 ? `东 ${x}` : '中轴'
}
function placeName(room: PresentationRoom): string {
  return `${floor(room.y)} · ${section(room.x)} · ${roomSpec(room.kind).name}`
}
function asset(name: string): string {
  return environmentArtURL(name)
}
function portrait(
  resident: PresentationResident,
  isChild = false,
  adapter?: GrowthViewAdapter
): string {
  const idx = queryPortraitIndex(resident, adapter)
  const file = isChild ? `person-${idx}-child` : `person-${idx}`
  return `<span class="fp-portrait tone-${idx}" data-portrait="${idx}" data-portrait-file="${file}"><img alt="" src="${asset(file)}"></span>`
}
function location(s: PresentationState, resident: PresentationResident, isChild = false): string {
  if (hasExploration(s)) {
    const trip = s.expeditions.find(t => t.residentId === resident.id)
    if (trip) return tripLabels[trip.phase]
  }
  if (resident.hp === 0) return '已故 · 保留床位'
  const room = s.rooms.find((r) => r.id === resident.roomId)
  if (room) return placeName(room)
  return isChild ? '前哨成长中 · 待成年' : '待分配'
}
function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '—'
  const value = Math.max(0, Math.ceil(seconds))
  if (value < 60) return `${value} 秒`
  if (value < 3600) return `${Math.floor(value / 60)} 分 ${String(value % 60).padStart(2, '0')} 秒`
  const hours = Math.floor(value / 3600)
  const mins = Math.floor((value % 3600) / 60)
  return mins > 0 ? `${hours} 小时 ${String(mins).padStart(2, '0')} 分` : `${hours} 小时`
}
function shortDuration(seconds: number): string {
  const value = Math.max(0, Math.ceil(seconds))
  if (value < 60) return `${value}秒`
  if (value < 3600) return `${Math.ceil(value / 60)}分`
  const h = Math.floor(value / 3600)
  const m = Math.ceil((value % 3600) / 60)
  return m > 0 && m < 60 ? `${h}h${m}m` : `${m === 60 ? h + 1 : h}h`
}
function sexLabel(sex: PresentationResident['sex']): string {
  return sex === 'female' ? '女' : sex === 'male' ? '男' : ''
}
function phaseBadgeLabel(life: LifeStatusView | null): string {
  if (!life) return ''
  switch (life.phase) {
    case 'dead':
      return '已故'
    case 'child':
      return '未成年'
    case 'pairing':
      return '配对中'
    case 'pregnant':
      return '孕期中'
    case 'birthReady':
      return life.birthBlock === 'full'
        ? '满床待产'
        : life.birthBlock === 'fire'
          ? '火情待产'
          : (life.birthBlock === 'infestation' || life.birthBlock === 'raid') ? '交战待产' : '待接生'
    case 'adult':
      return ''
  }
}
function meter(label: string, value: number, max: number, text: string): string {
  return `<div class="fp-meter"><div><span>${label}</span><b>${text}</b></div><progress max="${max}" value="${Math.min(max, Math.max(0, value))}" aria-label="${label}"></progress></div>`
}
function heading(title: string, extra = ''): string {
  return `<div class="fp-subhead"><h3>${title}</h3>${extra ? `<span>${extra}</span>` : ''}</div>`
}
function hint(text: string): string {
  return `<p class="fp-hint">${text}</p>`
}
function button(action: string, symbol: string, label: string, style = '', disabled = false): string {
  return `<button type="button" class="fp-btn ${style}" ${attr('action', action)} ${disabled ? 'disabled' : ''}>${icon(symbol, 17)}<span>${label}</span></button>`
}
function confirmBox(title: string, detail: string, action: string, label: string, disabled = false): string {
  return `<section class="fp-confirm"><h3>${icon('alert', 18)}${title}</h3>${hint(detail)}<div class="fp-btns">${button('back', 'close', '取消', '', disabled)}${button(action, 'check', label, 'fp-danger', disabled)}</div></section>`
}
function residentRow(
  s: PresentationState,
  r: PresentationResident,
  attrs: string,
  tail = '',
  adapter?: GrowthViewAdapter,
  extraClass = '',
  equipment = ''
): string {
  const life = queryLifeStatus(s, r.id, adapter)
  const isChild = life?.phase === 'child'
  const sex = sexLabel(r.sex)
  const sub = sex ? `${sex} · ${location(s, r, isChild)}` : location(s, r, isChild)
  return `<button class="fp-row fp-person ${extraClass}" type="button" ${attrs}>${portrait(r, isChild, adapter)}<span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${sub}</small>${equipment ? `<small>${esc(equipment)}</small>` : ''}</span><span class="fp-tag">${tail || level(r.level)}</span>${icon('chevron', 14)}</button>`
}
function roomRow(
  s: PresentationState,
  room: PresentationRoom,
  attrs: string,
  tagOverride?: string
): string {
  const current = staff(s as unknown as State, room as Room).length
  const tag = tagOverride ?? `${current}/${workerCap(room as Room)}`
  return `<button class="fp-row" type="button" ${attrs}><span class="fp-tile ${accents[room.kind]}">${icon(room.kind, 21)}</span><span class="fp-row-text"><strong>${roomSpec(room.kind).name}</strong><small>${floor(room.y)} · ${section(room.x)} · ${level(room.level)}</small></span><span class="fp-tag">${tag}</span>${icon('chevron', 14)}</button>`
}

function describeTraining(
  tv: TrainingView,
  targetStat: Stat,
  genericUnassigned = false
): { badge: string; progress: string; detail: string } {
  const statName = STAT_NAMES[targetStat]
  switch (tv.status) {
    case 'active':
      return {
        badge: '训练中',
        progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`,
        detail: `剩余 ${duration(Math.max(0, tv.requiredSeconds - tv.elapsedSeconds))}`,
      }
    case 'raid':
    case 'infestation':
      return { badge: '交战暂停', progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`, detail: '交战结束后继续训练' }
    case 'noPower':
      return {
        badge: '停电暂停',
        progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`,
        detail: '供电恢复后继续练习',
      }
    case 'fire':
      return {
        badge: '火情暂停',
        progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`,
        detail: '正在扑救火情，已练进度保留',
      }
    case 'ready':
      return {
        badge: '可领取',
        progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`,
        detail: `本轮已完成，领取永久 +1 基础${statName}`,
      }
    case 'max':
      return {
        badge: `${statName}已满`,
        progress: '已达上限',
        detail: `基础${statName}已达上限 ${baseStatLimit()}，可留岗支援救火`,
      }
    case 'unassigned':
      return {
        badge: '未派驻',
        progress: '未训练',
        detail: genericUnassigned
          ? '派驻七维训练室可永久提升对应基础属性'
          : `派驻对应训练室可永久提升基础${statName}`,
      }
  }
}

// Keep the scroll area, focused controls and file picker alive while clocks advance.
function patchChildren(current: Element, next: Element) {
  for (let i = 0; i < next.childNodes.length; i += 1) {
    const previous = current.childNodes[i]
    const incoming = next.childNodes[i]!
    if (!previous) {
      current.append(incoming.cloneNode(true))
      continue
    }
    if (previous.isEqualNode(incoming)) continue
    if (previous.nodeName !== incoming.nodeName) {
      current.replaceChild(incoming.cloneNode(true), previous)
    } else if (previous instanceof Element && incoming instanceof Element) {
      for (const name of previous.getAttributeNames()) {
        if (!incoming.hasAttribute(name)) previous.removeAttribute(name)
      }
      for (const name of incoming.getAttributeNames()) {
        const value = incoming.getAttribute(name)!
        if (previous.getAttribute(name) !== value) previous.setAttribute(name, value)
      }
      patchChildren(previous, incoming)
    } else {
      previous.nodeValue = incoming.nodeValue
    }
  }
  while (current.childNodes.length > next.childNodes.length) current.lastChild!.remove()
}

function renderRadarChart(radar: ResidentRadarView): string {
  const cx = 154
  const cy = 107
  const R = 62
  const maxVal = Math.max(1, radar.max)
  const count = Math.max(1, radar.axes.length)
  const stepAngle = (Math.PI * 2) / count
  const angleAt = (i: number) => -Math.PI / 2 + i * stepAngle
  const pt = (i: number, ratio: number) => {
    const a = angleAt(i)
    const r = R * Math.min(1, Math.max(0, ratio))
    return { x: +(cx + Math.cos(a) * r).toFixed(2), y: +(cy + Math.sin(a) * r).toFixed(2) }
  }
  const ringRatios = [4 / maxVal, 8 / maxVal, baseStatLimit() / maxVal, 1]
  const rings = ringRatios
    .map((ratio, idx) => {
      const poly = radar.axes
        .map((_, i) => {
          const p = pt(i, ratio)
          return `${p.x},${p.y}`
        })
        .join(' ')
      const mod = idx === 3 ? 'is-outer' : idx === 2 ? 'is-cap' : ''
      return `<polygon class="fp-radar-ring ${mod}" points="${poly}"/>`
    })
    .join('')
  const spokes = radar.axes
    .map((_, i) => {
      const outer = pt(i, 1)
      return `<line class="fp-radar-spoke" x1="${cx}" y1="${cy}" x2="${outer.x}" y2="${outer.y}"/>`
    })
    .join('')
  const hasBonus = radar.axes.some((ax) => ax.bonus > 0)
  const basePoly = hasBonus
    ? `<polygon class="fp-radar-base" points="${radar.axes
        .map((ax, i) => {
          const p = pt(i, ax.base / maxVal)
          return `${p.x},${p.y}`
        })
        .join(' ')}"/>`
    : ''
  const effPoints = radar.axes.map((ax, i) => {
    const ratio = Math.min(1, Math.max(0, ax.effective / maxVal))
    return { ax, ratio, p: pt(i, ratio) }
  })
  const effPoly = `<polygon class="fp-radar-area" data-radar-polygon points="${effPoints
    .map(({ p }) => `${p.x},${p.y}`)
    .join(' ')}"/>`
  const dots = effPoints
    .map(
      ({ ax, ratio, p }) =>
        `<circle class="fp-radar-dot ${ax.bonus > 0 ? 'is-boosted' : ''}" data-radar-vertex="${ax.stat}" data-ratio="${ratio.toFixed(4)}" cx="${p.x}" cy="${p.y}" r="${ax.bonus > 0 ? 3.8 : 3.1}"/>`
    )
    .join('')
  const labels = effPoints
    .map(({ ax }, i) => {
      const a = angleAt(i)
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const labelR = i === 0 ? R + 20 : sin > 0.7 ? R + 16 : R + 10
      const lx = +(cx + cos * labelR).toFixed(1)
      const ly = +(cy + sin * labelR + (i === 0 ? 2 : sin > 0.7 ? 4 : 3.5)).toFixed(1)
      const anchor = Math.abs(cos) < 0.18 ? 'middle' : cos > 0 ? 'start' : 'end'
      const valText = ax.bonus > 0 ? `${ax.effective}(+${ax.bonus})` : String(ax.effective)
      return `<g class="fp-radar-label ${ax.bonus > 0 ? 'is-boosted' : ''}" data-radar-axis="${ax.stat}" data-radar-value="${ax.effective}">
        <text x="${lx}" y="${ly}" text-anchor="${anchor}">
          <tspan class="fp-radar-code">${ax.stat}</tspan>
          <tspan class="fp-radar-name" dx="2">${esc(ax.label)}</tspan>
          <tspan class="fp-radar-val" dx="3">${valText}</tspan>
        </text>
      </g>`
    })
    .join('')

  return `<div class="fp-radar-card" data-radar-chart data-radar-max="${maxVal}">
    <svg class="fp-radar-svg" viewBox="0 0 308 204" role="img" aria-label="居民七维属性正七边形雷达图">
      ${rings}
      ${spokes}
      ${basePoly}
      ${effPoly}
      ${dots}
      ${labels}
    </svg>
  </div>`
}

export function createPanels(
  root: HTMLElement,
  c: Controller | PresentationController,
  adapter?: GrowthViewAdapter
) {
  let view: View | null = null
  let id: string | undefined
  let selectedProducts: Product[] = [...PRODUCTS]
  let batchReceipt = ''
  let page = ''
  let tripDuration: number = EXPLORATION.durations[0]
  let tripKits = 0
  let recallId: string | null = null
  let equipmentPages: EquipmentPage[] = []
  let pendingFile: File | undefined
  let busy = false
  let pendingAct = ''
  let sessionToken = 0
  let feedback: string | null = null
  let previousMarkup = ''
  let pairMotherId = ''
  let pairFatherId = ''
  let statsListOpen = false
  let testConsole: import('./test-console').TestConsoleHandle | null = null
  let pendingConsoleOpen = false
  const doc = root.ownerDocument ?? document
  let returnFocus: HTMLElement | null = null
  let prePressFocus: HTMLElement | null = null
  let activeExternalTrigger: HTMLElement | null = null
  const template = doc.createElement('div')
  root.addEventListener('error', useClassicImageOnError, true)
  root.classList.add('fs-panel-host')
  root.hidden = true
  root.setAttribute('role', 'region')
  root.tabIndex = -1

  const consoleEnabled = (import.meta.env.MODE === 'test-console' || import.meta.env.MODE === 'test') && !!getTestCommand(c)
  if (consoleEnabled) {
    void import('./test-console').then(({ mountTestConsole }) => {
      const hostContainer = root.parentElement ?? doc.body
      testConsole = mountTestConsole(hostContainer, c, adapter)
      if (pendingConsoleOpen && testConsole) {
        pendingConsoleOpen = false
        testConsole.open(id)
      }
    })
  }

  function isExternalFocusable(el: Element | null | undefined): el is HTMLElement {
    return (
      el instanceof HTMLElement &&
      el !== doc.body &&
      el !== doc.documentElement &&
      !root.contains(el)
    )
  }

  function eventElement(e: Event): Element | null {
    const t = e.target
    if (t instanceof Element) return t
    if (t instanceof Node) return t.parentElement
    return null
  }

  let cleanupTimer: ReturnType<typeof setTimeout> | undefined
  function clearTriggerState() {
    if (cleanupTimer !== undefined) {
      clearTimeout(cleanupTimer)
      cleanupTimer = undefined
    }
    activeExternalTrigger = null
    prePressFocus = null
  }

  if (typeof doc.addEventListener === 'function') {
    const capturePrePressFocus = (e: Event) => {
      if (root.isConnected === false) return
      const target = eventElement(e)
      const active = doc.activeElement
      prePressFocus =
        isExternalFocusable(active) && (!target || active.contains(target)) ? active : null
    }
    doc.addEventListener('pointerdown', capturePrePressFocus, true)
    doc.addEventListener(
      'mousedown',
      (e) => {
        if (!prePressFocus) capturePrePressFocus(e)
      },
      true
    )
    doc.addEventListener(
      'click',
      (e) => {
        if (root.isConnected === false) return
        const candidate =
          eventElement(e)?.closest<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]'
          ) ?? null
        activeExternalTrigger =
          candidate &&
          candidate.getAttribute('tabindex') !== '-1' &&
          isExternalFocusable(candidate)
            ? candidate
            : null
        if (cleanupTimer !== undefined) clearTimeout(cleanupTimer)
        cleanupTimer = setTimeout(clearTriggerState, 0)
      },
      true
    )
    doc.addEventListener('click', clearTriggerState, false)
  }

  function feedbackBanner(): string {
    return feedback
      ? `<div class="fp-feedback" role="alert">${icon('alert', 16)}<span>${esc(feedback)}</span></div>`
      : ''
  }

  function renderBirthCard(s: PresentationState, mother: PresentationResident, life: LifeStatusView): string {
    const pop = queryPopulationStatus(s, adapter)
    const birthing = pendingAct === 'birth:' + mother.id
    const block = life.birthBlock
    const fighting = block === 'infestation' || block === 'raid'
    const detail =
      block === 'full'
        ? `当前满床（${pop.count}/${pop.capacity}），扩建居住区后即可接生`
        : block === 'fire' || fighting
          ? (fighting ? '所在房间交战中，请调离至安全房间或等待战斗结束' : '所在房间起火暂缓，灭火或调离至安全房间后可接生')
          : `${location(s, mother)} · 已足月可安全接生`
    const actions =
      block === 'full'
        ? `${button('expand-quarters', 'quarters', '扩建床位', 'fp-small fp-primary', Boolean(pendingAct))}<button type="button" class="fp-btn fp-small" ${attr('give-birth', mother.id)} disabled>满床</button>`
        : block === 'fire' || fighting
          ? `<button type="button" class="fp-btn fp-small" ${attr('give-birth', mother.id)} disabled>${fighting ? '交战暂缓' : '火情暂缓'}</button>`
          : `<button type="button" class="fp-btn fp-small fp-primary" ${attr('give-birth', mother.id)} ${pendingAct ? 'disabled' : ''}>${icon('baby', 15)}<span>${birthing ? '接生中…' : '接生'}</span></button>`
    return `<div class="fp-birth-card is-${block ?? 'ready'}" ${attr('birth-card', mother.id)} ${attr('birth-block', block ?? 'none')}>
      ${portrait(mother, false, adapter)}
      <div class="fp-row-text"><strong>${esc(mother.name)} · 待接生</strong><small>${detail}</small></div>
      <div class="fp-birth-actions">${actions}</div>
    </div>`
  }

  function buildPanel(s: PresentationState) {
    const v03 = isPopulationV03Enabled(s, adapter)
    const pop = queryPopulationStatus(s, adapter)
    const order = v03 ? catalogOrder : v02CatalogOrder
    const buildable = order.filter((kind) => {
      if (kind === 'medbay') return hasSurvival(s, adapter)
      if (kind === 'storageRoom') return hasEquipment(s, adapter)
      if (v03) return true
      if (kind === 'strengthRoom') return isStrengthBuildEnabled(adapter)
      return hasModelRoomKind(kind)
    })
    const cards = buildable
      .map((kind) => {
        const info = roomSpec(kind)
        const cost = queryBuildCost(s, kind, adapter)
        const unlock = v03 ? queryBuildingUnlock(s, kind, adapter) : null
        const locked = Boolean(unlock && !unlock.unlocked)
        const tStat = roomTrainingStat(kind)
        const statHint = info.stat
          ? ` · ${info.stat} ${STAT_NAMES[info.stat]}`
          : tStat
            ? ` · ${tStat} ${STAT_NAMES[tStat]}`
            : ''
        const desc = locked
          ? `需历史人口达到 ${unlock!.required} 人（当前峰值 ${unlock!.peak} 人）`
          : `${descriptions[kind]}${statHint}`
        const disabled = locked || s.resources.credits < cost
        const rightBlock = v03
          ? `<span class="fp-catalog-right">${locked ? `<span class="fp-lock-pill">${icon('lock', 12)}${unlock!.peak}/${unlock!.required}人</span>` : unlock && unlock.required > 0 ? `<span class="fp-lock-pill">${unlock.required}人已解锁</span>` : ''}<span class="fp-price">${icon('credits', 15)}${cost}</span></span>`
          : `<span class="fp-price">${icon('credits', 15)}${cost}</span>`
        return `<button type="button" class="fp-catalog-row ${locked ? 'is-locked' : ''}" data-build="${kind}" data-unlocked="${String(!locked)}" aria-label="建造${info.name}，${cost}建设券${locked ? `，需历史人口${unlock!.required}人` : ''}" ${disabled ? 'disabled' : ''}>
        <span class="fp-thumb ${accents[kind]}"><img src="${asset(kind)}" alt="">${locked ? `<i class="fp-thumb-lock" aria-hidden="true">${icon('lock', 15)}</i>` : ''}</span>
        <span class="fp-row-text"><strong>${info.name}</strong><small>${desc}</small></span>
        ${rightBlock}${icon('chevron', 13)}</button>`
      })
      .join('')
    const headerRight = v03
      ? `峰值 ${pop.peak} 人 · ${icon('credits', 15)} 可用 ${Math.floor(s.resources.credits)}`
      : `${icon('credits', 15)} 可用 ${Math.floor(s.resources.credits)}`
    return (
      heading('选择设施', headerRight) +
      cards +
      hint(
        v03
          ? '达标人口按历史在册峰值永久解锁。相邻同级同类设施最多三联合并。'
          : '选中设施后，点选地层上的空位施工。相邻同级同类房间会合并，最多三间。'
      )
    )
  }

  function peoplePanel(s: PresentationState) {
    const v03 = isPopulationV03Enabled(s, adapter)
    const wait = recruitWait(s as unknown as State)
    const pop = queryPopulationStatus(s, adapter)
    const full = pop.count >= pop.capacity
    const gear = readGear(s, adapter)
    const arrivals = full
      ? '居住区已满，扩建后可继续招募。'
      : wait
        ? `下一位抵达还需 ${duration(wait)}。`
        : '有一名新居民在入口等候。'

    const birthCards = v03
      ? s.residents
          .map((r) => ({ r, life: queryLifeStatus(s, r.id, adapter) }))
          .filter((item): item is { r: PresentationResident; life: LifeStatusView } => item.life?.phase === 'birthReady')
          .map(({ r, life }) => renderBirthCard(s, r, life))
          .join('')
      : ''

    const roster = s.residents
      .map((r) => {
        const life = v03 ? queryLifeStatus(s, r.id, adapter) : null
        let tail = gear?.holderId === r.id ? `${gearSpec(gear.kind).name} · ${level(r.level)}` : level(r.level)
        if (life) {
          if (life.phase === 'dead') tail = '已故'
          else if (life.phase === 'birthReady') tail = phaseBadgeLabel(life)
          else if (life.phase === 'pregnant') tail = `孕期 · ${shortDuration(life.remainingSeconds)}`
          else if (life.phase === 'pairing') tail = `配对 · ${life.remainingSeconds}秒`
          else if (life.phase === 'child') tail = `未成年 · ${shortDuration(life.remainingSeconds)}`
        }
        const equipment = hasEquipment(s, adapter) ? equipmentRoster(s, r.id) : ''
        return residentRow(s, r, attr('resident', r.id), tail, adapter, '', equipment)
      })
      .join('')

    const countInfo = v03
      ? `在册 ${pop.count} / ${pop.capacity} 床 · 峰值 ${pop.peak} 人`
      : `${pop.count} / ${pop.capacity} 人`

    return (
      feedbackBanner() +
      `<div class="fp-arrival"><span class="fp-tile moss">${icon('entrance', 22)}</span><div><strong>入口接待</strong><small>${arrivals}</small></div>${button('recruit', 'plus', pendingAct === 'recruit' ? '招募中…' : '招募', 'fp-small', Boolean(pendingAct) || full || wait > 0)}</div>` +
      birthCards +
      heading('全体居民', countInfo) +
      roster
    )
  }

  function logPanel(s: PresentationState) {
    const tabs = `<div class="fp-tabs"><button type="button" data-action="journal" aria-pressed="${page !== 'rates' && page !== 'batch'}">事件记录</button><button type="button" data-action="rates" aria-pressed="${page === 'rates'}">资源收支</button>${hasSurvival(s, adapter) ? `<button type="button" data-action="batch" aria-pressed="${page === 'batch'}">智能领取</button>` : ''}</div>`
    if (page === 'batch' && hasSurvival(s, adapter)) return tabs + feedbackBanner() + batchPanel(s, selectedProducts, !!pendingAct) +
      (batchReceipt ? `<p role="status" class="fp-hint">${esc(batchReceipt)}</p>` : '')
    if (page === 'rates') {
      const costs = queryConsumption(s),
        caps = queryCapacity(s),
        levels = queryReserves(s, costs)
      return (
        tabs +
        heading('当前库存', '每分钟') +
        resources
          .map((key) => {
            const producing = s.rooms.filter(
              (r) =>
                roomSpec(r.kind).resource === key &&
                Number.isFinite(roomSeconds(s as unknown as State, r as Room)) &&
                !s.incidents.some((e) => e.roomId === r.id) &&
                staff(s as unknown as State, r as Room).length &&
                queryIsPowered(s, r, adapter)
            )
            const potential = producing.reduce(
              (n, r) => n + (output(r as Room) / roomSeconds(s as unknown as State, r as Room)) * 60,
              0
            )
            const income =
              key === 'credits'
                ? '收取批次时结算'
                : `产能 +${potential.toFixed(1)} / 消耗 −${(costs[key] * 60).toFixed(1)} · 储备线 ${Math.ceil(levels[key])}`
            return `<div class="fp-resource"><span class="fp-tile ${key}">${icon(key, 21)}</span><div><b>${RESOURCE_NAMES[key]}</b><small>${income}</small></div><strong>${Math.floor(s.resources[key])}<small>/ ${caps[key]}</small></strong></div>`
          })
          .join('') +
        hint('产能按当前分工估算。每个工作房间最多保留一批待收资源。')
      )
    }
    const alerts = s.incidents.map(event => {
      const room = s.rooms.find(r => r.id === event.roomId)
      return room ? roomRow(s, room, attr('room', room.id), event.type === 'fire' ? '火情' : '生物入侵') : ''
    }).join('')
    return (
      tabs +
      (alerts ? heading('当前警报') + alerts : '') +
      heading('最近动态', `${s.log.length} 条`) +
      (s.log.length
        ? [...s.log]
            .sort((a, b) => b.time - a.time)
            .map(
              (item) =>
                `<div class="fp-entry"><time>${timeFormat.format(item.time)}</time><span>${esc(item.text)}</span></div>`
            )
            .join('')
        : hint('尚无值守记录。'))
    )
  }

  function trainingRoomSection(
    s: PresentationState,
    room: PresentationRoom,
    crew: PresentationResident[],
    max: number,
    powered: boolean,
    hasIncident: boolean
  ): string {
    const roomStat = trainingTargetStat(room.kind)
    const statusText = queryRoomStatus(s, room, adapter)
    const powerBanner =
      !hasIncident && !powered
        ? `<div class="fp-alert fp-power-notice">${icon('power', 16)} 电力不足，训练已暂停；已完成轮次仍可领取。</div>`
        : ''
    const cards = crew.length
      ? crew
          .map((r) => {
            const tv = queryTrainingStatus(s, r.id, adapter) ?? {
              stat: roomStat,
              status: 'active',
              elapsedSeconds: 0,
              requiredSeconds: 0,
            }
            const tStat = tv.stat ?? roomStat
            const sb = queryStatBreakdown(s, r.id, tStat, adapter) ?? {
              base: r.stats[tStat],
              bonus: 0,
              effective: r.stats[tStat],
            }
            const meta = describeTraining(tv, tStat)
            const claiming = pendingAct === 'claim:' + r.id
            const statSummary =
              sb.bonus > 0
                ? `基础 ${tStat} ${sb.base} · 装备 +${sb.bonus} · 有效 ${sb.effective}`
                : `基础 ${tStat} ${sb.base}`
            const progressBlock =
              tv.requiredSeconds > 0
                ? `<div class="fp-trainee-meter"><div><span>${meta.detail}</span><b>${meta.progress}</b></div><progress class="is-${tv.status}" max="${tv.requiredSeconds}" value="${Math.min(tv.requiredSeconds, Math.max(0, tv.elapsedSeconds))}" aria-label="${esc(r.name)}训练进度"></progress></div>`
                : `<div class="fp-trainee-note"><span>${meta.detail}</span><b>${meta.progress}</b></div>`
            const claimBtn =
              tv.status === 'ready'
                ? `<button type="button" class="fp-btn fp-primary fp-claim-btn" ${attr('claim-training', r.id)} ${pendingAct ? 'disabled' : ''}>${icon('award', 16)}<span>${claiming ? '领取中…' : `领取${STAT_NAMES[tStat]} +1`}</span></button>`
                : ''
            return `<article class="fp-trainee is-${tv.status}" ${attr('trainee', r.id)} ${attr('training-status', tv.status)}>
              <button type="button" class="fp-trainee-person" ${attr('resident', r.id)}>
                ${portrait(r, false, adapter)}
                <span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${statSummary}</small></span>
                <span class="fp-status-pill is-${tv.status}">${meta.badge}</span>
                ${icon('chevron', 14)}
              </button>
              ${progressBlock}
              ${claimBtn}
            </article>`
          })
          .join('')
      : `<div class="fp-empty-train">${icon(room.kind, 20)}<span>暂无受训居民。调入成年居民开始锻炼基础${STAT_NAMES[roomStat]}。</span></div>`

    return (
      powerBanner +
      `<section class="fp-training-section">` +
      heading('个人训练进度', `${statusText} · ${crew.length} / ${max} 人`) +
      cards +
      hint(`每名居民独立计时，满轮后手动领取永久 +1 基础${STAT_NAMES[roomStat]}。装备加成不会缩短训练耗时。`) +
      ((s.raid?.phase === 'combat' && s.raid.roomId === room.id) || s.incidents.some(i => i.roomId === room.id && i.type === 'infestation') ? '' : button(
        'assign-picker',
        'people',
        crew.length >= max ? '训练位已满' : '调入居民',
        'fp-wide',
        Boolean(pendingAct) || crew.length >= max
      )) +
      `</section>`
    )
  }

  function quartersPairPage(
    s: PresentationState,
    room: PresentationRoom,
    crew: PresentationResident[],
    powered: boolean,
    hasIncident: boolean
  ): string {
    if (!crew.length) {
      return (
        button('back', 'arrow', '返回居住区', 'fp-back', Boolean(pendingAct)) +
        feedbackBanner() +
        heading('安排居民配对', roomSpec(room.kind).name) +
        hint('本间居住区暂无驻留居民。请先调入至少一女一男两名成年居民。') +
        button('assign-picker', 'people', '调入居民', 'fp-wide fp-primary', Boolean(pendingAct))
      )
    }

    const femaleCrew = crew.filter((r) => r.sex === 'female')
    const motherPool = femaleCrew.length > 0 ? femaleCrew : crew
    const sortedMothers = [...motherPool].sort((a, b) => {
      const aFemale = a.sex === 'female' ? 0 : 1
      const bFemale = b.sex === 'female' ? 0 : 1
      const aAdult = queryLifeStatus(s, a.id, adapter)?.phase === 'adult' ? 0 : 1
      const bAdult = queryLifeStatus(s, b.id, adapter)?.phase === 'adult' ? 0 : 1
      return aFemale - bFemale || aAdult - bAdult
    })

    const validMotherInCrew = motherPool.some((r) => r.id === pairMotherId)
    const activeMotherId = validMotherInCrew ? pairMotherId : (sortedMothers[0]?.id ?? '')
    pairMotherId = activeMotherId

    const partnerCandidates = crew.filter((r) => r.id !== activeMotherId)
    const evaluatedPartners = partnerCandidates
      .map((candidate) => ({
        candidate,
        reason: activeMotherId ? queryPairReason(s, activeMotherId, candidate.id, adapter) : 'missing',
      }))
      .sort((a, b) => (a.reason === null ? 0 : 1) - (b.reason === null ? 0 : 1))

    if (!pairFatherId || !partnerCandidates.some((c) => c.id === pairFatherId)) {
      const firstValid = evaluatedPartners.find((item) => item.reason === null)
      pairFatherId = firstValid?.candidate.id ?? ''
    }
    const activeFatherId = pairFatherId
    const finalReason =
      activeMotherId && activeFatherId
        ? queryPairReason(s, activeMotherId, activeFatherId, adapter)
        : 'missing'

    const roomAlert = hasIncident
      ? `<div class="fp-alert">${icon('alert', 16)} 居住区受灾，解除警报后可开始配对。</div>`
      : !powered
        ? `<div class="fp-alert fp-power-notice">${icon('power', 16)} 居住区停电中，恢复供电后方可开始配对。</div>`
        : ''

    const motherRows = sortedMothers
      .map((m) => {
        const mLife = queryLifeStatus(s, m.id, adapter)
        const selected = m.id === activeMotherId
        const tag =
          m.sex !== 'female'
            ? '需选女方'
            : mLife?.phase && mLife.phase !== 'adult'
              ? phaseBadgeLabel(mLife)
              : selected
                ? '已选女方'
                : '可选女方'
        return residentRow(
          s,
          m,
          `${attr('pair-mother', m.id)} aria-pressed="${String(selected)}" ${pendingAct ? 'disabled' : ''}`,
          tag,
          adapter,
          selected ? 'is-selected' : ''
        )
      })
      .join('')

    const fatherRows = evaluatedPartners.length
      ? evaluatedPartners
          .map(({ candidate, reason }) => {
            const selected = candidate.id === activeFatherId && reason === null
            const disabled = Boolean(pendingAct) || reason !== null
            const tag = reason === null ? (selected ? '已选男方' : '可配对') : describePairReason(reason)
            return residentRow(
              s,
              candidate,
              `${attr('pair-father', candidate.id)} ${attr('pair-reason', reason ?? 'ok')} aria-pressed="${String(selected)}" ${disabled ? 'disabled' : ''}`,
              tag,
              adapter,
              selected ? 'is-selected' : ''
            )
          })
          .join('')
      : hint('本间居住区尚无第二名居民，请再调入一名成年异性居民。')

    return (
      button('back', 'arrow', '返回居住区', 'fp-back', Boolean(pendingAct)) +
      feedbackBanner() +
      roomAlert +
      heading('1. 选择女方居民', `${crew.length} 人在房`) +
      motherRows +
      heading('2. 选择配对伴侣', activeMotherId ? '资格实时核查' : '') +
      fatherRows +
      button(
        'confirm-pair',
        'pair',
        pendingAct === 'startPair' ? '提交配对…' : '开始配对',
        'fp-wide fp-primary',
        Boolean(pendingAct) || finalReason !== null
      )
    )
  }

  function quartersFamilySection(
    s: PresentationState,
    room: PresentationRoom,
    crew: PresentationResident[],
    powered: boolean,
    hasIncident: boolean
  ): string {
    const reqSec = pairRequiredSeconds()
    const roomPairs = (s.pairs ?? []).filter((pr) =>
      crew.some((member) => member.id === pr.motherId || member.id === pr.fatherId)
    )
    const pairCards = roomPairs
      .map((pr) => {
        const mother = s.residents.find((p) => p.id === pr.motherId)
        const father = s.residents.find((p) => p.id === pr.fatherId)
        const rem = Math.max(0, reqSec - pr.elapsedSeconds)
        const attack = (s.raid?.phase === 'combat' && s.raid.roomId === room.id) || s.incidents.some(i => i.roomId === room.id && i.type === 'infestation')
        const status = attack ? 'infestation' : hasIncident ? 'fire' : !powered ? 'noPower' : 'active'
        const statusBadge = attack ? '交战暂停' : hasIncident ? '火情暂停' : !powered ? '停电暂停' : '配对中'
        const detail = hasIncident
          ? (attack ? '正在交战，已相处秒数保留' : '正在灭火，已相处秒数保留')
          : !powered
            ? '供电恢复后继续相处'
            : `剩余 ${duration(rem)}`
        const canceling = pendingAct === 'cancelPair:' + pr.motherId
        return `<div class="fp-pair-card" ${attr('pair-card', pr.motherId)}>
          <div class="fp-pair-head">
            <div class="fp-pair-names">${icon('pair', 16)}<span>${esc(mother?.name ?? pr.motherId)} &amp; ${esc(father?.name ?? pr.fatherId)}</span></div>
            <span class="fp-status-pill is-${status}">${statusBadge}</span>
          </div>
          <div class="fp-trainee-meter">
            <div><span>${detail}</span><b>${pr.elapsedSeconds} / ${reqSec} 秒</b></div>
            <progress class="is-${status}" max="${reqSec}" value="${Math.min(reqSec, Math.max(0, pr.elapsedSeconds))}" aria-label="配对进度"></progress>
          </div>
          <button type="button" class="fp-btn fp-wide" ${attr('cancel-pair', pr.motherId)} ${pendingAct ? 'disabled' : ''}>${icon('close', 15)}<span>${canceling ? '取消中…' : '取消配对'}</span></button>
        </div>`
      })
      .join('')

    const roomBirthCards = crew
      .map((r) => ({ r, life: queryLifeStatus(s, r.id, adapter) }))
      .filter((item): item is { r: PresentationResident; life: LifeStatusView } => item.life?.phase === 'birthReady')
      .map(({ r, life }) => renderBirthCard(s, r, life))
      .join('')

    const pop = queryPopulationStatus(s, adapter)
    return (
      `<section class="fp-quarters-family">` +
      heading('家庭与配对', `床位 ${pop.count} / ${pop.capacity} · 峰值 ${pop.peak}`) +
      roomBirthCards +
      pairCards +
      (roomPairs.length === 0 && !roomBirthCards
        ? hint('将成年男女调入同一间通电安全的居住区，相处满 60 秒后进入孕期。近亲属不可配对。')
        : '') +
      button('pair-picker', 'pair', '安排居民配对', 'fp-wide fp-primary', Boolean(pendingAct)) +
      `</section>`
    )
  }

  function roomPanel(s: PresentationState, room: PresentationRoom) {
    const v03 = isPopulationV03Enabled(s, adapter)
    const info = roomSpec(room.kind)
    const crew = staff(s as unknown as State, room as Room) as PresentationResident[],
      max = workerCap(room as Room)
    const incident = s.incidents.find((e) => e.roomId === room.id)
    const powered = queryIsPowered(s, room, adapter)

    const externalBattle = hasDefense(s) ? raidCombatPanel(s, room.id, Boolean(pendingAct)) : ''
    const hazardous = Boolean(incident || externalBattle)
    const battle = externalBattle || (incident?.type === 'infestation' && hasSurvival(s, adapter) ? battlePanel(s, room.id, Boolean(pendingAct)) : '')
    const medical = room.kind === 'medbay' && hasSurvival(s, adapter) ? medicalStorage(s) : null
    if (page === 'demolish') {
      const detail = room.kind === 'storageRoom'
        ? '拆除后剩余仓位必须容纳所有在库装备。'
        : medical ? `现有 ${medical.kits} 份医疗包。拆除后容量 ${medical.capacity - medicalCapacity(room)} 份。`
        : isTrainingRoomKind(room.kind)
        ? '将拆除整间训练设施，原有人员返回待分配状态，未领取的个人训练进度将清零。'
        : room.kind === 'quarters' && v03
          ? '将拆除整间居住区，驻留人员返回待分配并取消房内未完成的配对；总床位不得低于在册人口。'
          : '将拆除整间设施，原有工作人员返回待分配状态。连通性及居住容量会在施工前核查。'
      return (
        feedbackBanner() +
        confirmBox(
          `拆除${info.name}？`,
          detail,
          'confirm-demolish',
          pendingAct === 'confirm-demolish' ? '拆除中…' : '确认拆除',
          Boolean(pendingAct)
        )
      )
    }

    if (page === 'pair' && room.kind === 'quarters' && v03) {
      return quartersPairPage(s, room, crew, powered, hazardous)
    }

    if (page === 'assign') {
      const stat = info.stat
      const isTrainingRoom = isTrainingRoomKind(room.kind)
      const tStat = trainingTargetStat(room.kind)
      const candidates = s.residents.filter(r => r.roomId !== room.id && (!hasExploration(s) || !isAway(s, r.id)))
      const lifeMap = new Map(candidates.map((r) => [r.id, queryLifeStatus(s, r.id, adapter)]))
      const breakdowns = new Map(
        candidates.map((r) => {
          const target = stat ?? (isTrainingRoom ? tStat : null)
          return [
            r.id,
            target
              ? (queryStatBreakdown(s, r.id, target, adapter) ?? {
                  base: r.stats[target],
                  bonus: 0,
                  effective: r.stats[target],
                })
              : null,
          ]
        })
      )
      const isCandidateBlocked = (r: PresentationResident) => {
        if (!v03) return false
        const lf = lifeMap.get(r.id)
        if (lf && !lf.canAssign) return true
        if (hazardous && lf && !lf.canRescue) return true
        return false
      }
      const available = [...candidates].sort((a, b) => {
        const blockDiff = (isCandidateBlocked(a) ? 1 : 0) - (isCandidateBlocked(b) ? 1 : 0)
        if (blockDiff !== 0) return blockDiff
        if (stat) {
          const sa = breakdowns.get(a.id)!
          const sb = breakdowns.get(b.id)!
          return sb.effective - sa.effective || sb.base - sa.base
        }
        if (isTrainingRoom) {
          const sa = breakdowns.get(a.id)!
          const sb = breakdowns.get(b.id)!
          const aMax = sa.base >= baseStatLimit() ? 1 : 0
          const bMax = sb.base >= baseStatLimit() ? 1 : 0
          return aMax - bMax || sa.base - sb.base
        }
        return 0
      })
      const subExtra = stat
        ? `有效${STAT_NAMES[stat]}优先`
        : isTrainingRoom
          ? `基础${STAT_NAMES[tStat]}参考`
          : ''
      return (
        button('back', 'arrow', '返回房间', 'fp-back', Boolean(pendingAct)) +
        feedbackBanner() +
        heading(battle ? '调入增援' : '调入居民', subExtra) +
        (available.length
          ? available
              .map((r) => {
                const lf = lifeMap.get(r.id)
                const blockedChild = v03 && lf && !lf.canAssign
                const blockedPregnantFire = v03 && hazardous && lf && !lf.canRescue
                const sb = breakdowns.get(r.id)
                let tag = ''
                if (r.hp === 0) {
                  tag = '已故 · 不可派岗'
                } else if (blockedChild) {
                  tag = `未成年 · 不可派岗`
                } else if (blockedPregnantFire) {
                  tag = battle ? '孕期避险 · 不参战' : '孕期避险 · 禁入火场'
                } else if (stat && sb) {
                  tag = sb.bonus > 0 ? `${stat} · ${sb.effective} (+${sb.bonus})` : `${stat} · ${sb.effective}`
                } else if (isTrainingRoom && sb) {
                  tag =
                    sb.base >= baseStatLimit()
                      ? `基础 ${tStat} · ${sb.base} 已满`
                      : `基础 ${tStat} · ${sb.base}`
                } else if (v03 && r.sex) {
                  tag = `${sexLabel(r.sex)} · ${level(r.level)}`
                }
                const disabled = Boolean(pendingAct) || Boolean(blockedChild) || Boolean(blockedPregnantFire)
                const attrs = `${attr('assign-person', r.id)}${disabled ? ' disabled' : ''}`
                return residentRow(s, r, attrs, tag, adapter)
              })
              .join('')
          : hint('其他房间暂无可调入的居民。'))
      )
    }

    if (isTrainingRoomKind(room.kind)) {
      return (
        `<div class="fp-room-art ${accents[room.kind]}"><img src="${asset(room.kind)}" alt=""><span>${floor(room.y)} · ${room.size} 联</span></div>
        <div class="fp-room-title"><strong>${info.name}</strong><span class="fp-tag">${level(room.level)}</span>${button('focus', 'target', '定位', 'fp-focus')}</div>` +
        feedbackBanner() +
        (battle || (incident ? `<div class="fp-alert">${icon('alert', 17)} 火情处理中，训练已暂停，可调入成年居民支援。</div>` : '')) +
        trainingRoomSection(s, room, crew, max, powered, hazardous) +
        heading('设施管理') +
        `<div class="fp-btns">${button('demolish', 'minus', '拆除', 'fp-muted', Boolean(pendingAct) || hazardous)}</div>`
      )
    }

    const ready = room.progress >= 1
    const wait = roomSeconds(s as unknown as State, room as Room)
    const operating = powered && !hazardous && crew.length > 0
    const product = info.resource ? RESOURCE_NAMES[info.resource] : medical ? '医疗包' : null
    const full = medical && hasSurvival(s, adapter) ? medicalCollectReason(s) : null
    const production = product
      ? `<section>${heading('生产批次', queryRoomStatus(s, room, adapter))}${meter(product + ' +' + output(room as Room), room.progress, 1, ready ? '待收取' : operating ? duration((1 - room.progress) * wait) : '已暂停')}
          ${medical && hasSurvival(s, adapter) ? medicalStock(s) : ''}
          ${hint(`完整周期 ${duration(wait)} · 岗位属性 ${info.stat} ${STAT_NAMES[info.stat!]}`)}
          <div class="fp-btns">${button('collect', 'download', pendingAct === 'collect' ? '收取中…' : full ?? (medical ? '收取医疗包' : '收取资源'), 'fp-primary', Boolean(pendingAct) || !ready || hazardous || !!full)}
          ${button('rush', 'power', `加速 · ${Math.round(rushRisk(s as unknown as State, room as Room) * 100)}% 风险`, '', Boolean(pendingAct) || ready || hazardous || !!full || s.incidents.some(i => i.type === 'fire') || !crew.length || !powered)}</div></section>`
      : `<p class="fp-description">${descriptions[room.kind]}</p>`
    const familyBlock =
      room.kind === 'quarters' && v03
        ? quartersFamilySection(s, room, crew, powered, hazardous)
        : ''
    const assignments =
      max > 0
        ? heading('房间居民', `${crew.length} / ${max} 人`) +
          crew
            .map((r) => {
              const lf = v03 ? queryLifeStatus(s, r.id, adapter) : null
              const badge = phaseBadgeLabel(lf)
              const tail = badge || (v03 && r.sex ? `${sexLabel(r.sex)} · ${level(r.level)}` : level(r.level))
              const equipment = hasEquipment(s, adapter) ? equipmentRoster(s, r.id) : ''
        return residentRow(s, r, attr('resident', r.id), tail, adapter, '', equipment)
            })
            .join('') +
          (battle ? '' : button(
            'assign-picker',
            'people',
            crew.length >= max ? '房间已满' : '调入居民',
            'fp-wide',
            Boolean(pendingAct) || crew.length >= max
          ))
        : ''
    const nextRoom = { ...room, level: room.level + 1 }
    const upgradeGain = room.kind === 'storageRoom' && hasEquipment(s, adapter)
      ? `升级后总仓位 ${itemStorage(s).capacity + storageContribution(nextRoom) - storageContribution(room)} 格`
      : medical ? `升级后总药柜容量 ${medical.capacity + medicalCapacity(nextRoom) - medicalCapacity(room)}，每批 ${output(nextRoom as Room)} 包`
      : info.resource
      ? `升级后每批 ${output(nextRoom as Room)} ${RESOURCE_NAMES[info.resource]}`
      : `升级后总床位 ${populationCap({ ...(s as unknown as State), rooms: s.rooms.map((r) => (r === room ? nextRoom : r)) as Room[] })}`
    const upgrade =
      room.level < info.maxLevel
        ? button(
            'upgrade',
            'plus',
            pendingAct === 'upgrade' ? '升级中…' : `升级 · ${upgradeCost(room as Room)} 建设券`,
            '',
            Boolean(pendingAct) || hazardous || s.resources.credits < upgradeCost(room as Room)
          )
        : ''
    return (
      `<div class="fp-room-art ${accents[room.kind]}"><img src="${asset(room.kind)}" alt=""><span>${floor(room.y)} · ${room.size} 联</span></div>
      <div class="fp-room-title"><strong>${info.name}</strong><span class="fp-tag">${level(room.level)}</span>${button('focus', 'target', '定位', 'fp-focus')}</div>` +
      feedbackBanner() +
      (battle || (incident ? `<div class="fp-alert">${icon('alert', 17)} 火情处理中，可调入成年居民支援。</div>` : '')) +
      (room.kind === 'storageRoom' && hasEquipment(s, adapter)
        ? heading('装备库存', `${itemStorage(s).used} / ${itemStorage(s).capacity} 格`) +
          button('storage', 'storageRoom', '打开装备仓库', 'fp-primary fp-wide')
        : production) +
      (room.kind === 'entrance' && hasDefense(s) ? entrancePanel(s, Boolean(pendingAct)) : '') +
      (room.kind === 'entrance' && hasExploration(s) ? expeditionBoard(s) : '') +
      familyBlock +
      assignments +
      (room.kind !== 'entrance'
        ? heading('设施管理', room.level < info.maxLevel ? upgradeGain : '') +
          `<div class="fp-btns">${upgrade}${button('demolish', 'minus', '拆除', 'fp-muted', Boolean(pendingAct) || hazardous)}</div>`
        : '')
    )
  }

  function residentPanel(s: PresentationState, r: PresentationResident) {
    const v03 = isPopulationV03Enabled(s, adapter)
    const life = queryLifeStatus(s, r.id, adapter)
    const isChild = Boolean(v03 && life?.phase === 'child')
    const assigned = s.rooms.find((room) => room.id === r.roomId)
    const tv = queryTrainingStatus(s, r.id, adapter)

    if (page === 'assign') {
      if (r.hp <= 0) return feedbackBanner() + hint('已故居民不能分配工作。') + button('back', 'arrow', '返回档案')
      const choices = s.rooms.filter(
        (room) =>
          room.id !== r.roomId &&
          workerCap(room as Room) > staff(s as unknown as State, room as Room).length
      )
      const leaveTrainingWarn =
        assigned && isTrainingRoomKind(assigned.kind) && (tv?.elapsedSeconds ?? 0) > 0 && tv?.status !== 'ready'
          ? `<div class="fp-alert fp-power-notice">${icon('alert', 16)} 离开当前${roomSpec(assigned.kind).name}将清空未领取的本轮练习进度。</div>`
          : ''
      const leavePairWarn =
        v03 && assigned?.kind === 'quarters' && life?.phase === 'pairing'
          ? `<div class="fp-alert fp-power-notice">${icon('alert', 16)} 离开当前居住区将取消正在进行的配对进度。</div>`
          : ''
      return (
        button('back', 'arrow', '返回档案', 'fp-back', Boolean(pendingAct)) +
        feedbackBanner() +
        leaveTrainingWarn +
        leavePairWarn +
        heading('选择房间', esc(r.name)) +
        choices
          .map((room) => {
            const hazard = s.incidents.find((inc) => inc.roomId === room.id)
            const raided = s.raid?.phase === 'combat' && s.raid.roomId === room.id
            const roomOnFire = !!hazard || raided
            const fireBlocked = Boolean(v03 && roomOnFire && life && !life.canRescue)
            const disabled = Boolean(pendingAct) || fireBlocked
            const tagOverride = raided || hazard?.type === 'infestation' ? (fireBlocked ? '交战中 · 孕妇禁入' : '支援战斗') : fireBlocked ? '火情中 · 孕妇禁入' : undefined
            return roomRow(
              s,
              room,
              `${attr('assign-room', room.id)}${disabled ? ' disabled' : ''}`,
              tagOverride
            )
          })
          .join('') +
        (choices.length ? '' : hint('目前各处人手已满，扩建或调动居民可腾出位置。')) +
        (r.roomId
          ? `<button type="button" class="fp-btn fp-wide" data-assign-room="" ${pendingAct ? 'disabled' : ''}>${icon('minus', 17)} 解除分配</button>`
          : '')
      )
    }

    const gear = readGear(s, adapter)
    const gInfo = gear ? gearSpec(gear.kind) : gearSpec('workGloves')
    const formulaStat = trainingTargetStat()
    const radar = queryResidentRadar(s, r.id, adapter) ?? {
      max: effectiveStatLimit(),
      axes: (['S', 'P', 'E', 'C', 'I', 'A', 'L'] as const).map((st) => ({
        stat: st,
        label: STAT_NAMES[st],
        base: r.stats[st],
        bonus: 0,
        effective: r.stats[st],
      })),
    }
    const strength = radar.axes.find((ax) => ax.stat === formulaStat) ?? {
      base: r.stats[formulaStat],
      bonus: 0,
      effective: r.stats[formulaStat],
    }
    const capped = strength.base + strength.bonus > strength.effective
    const outfit = hasEquipment(s, adapter) ? equipmentOf(s, r.id)?.outfit : null
    const wearingGloves = outfit?.kind === 'workGloves' || gear?.holderId === r.id
    const sourceName = outfit ? ITEM_TYPES[outfit.kind].name : gInfo.name

    const strengthFormula = `<div class="fp-stat-breakdown" aria-label="力量属性构成">
      <div class="fp-bd-cell" data-breakdown="base"><span>基础${STAT_NAMES[formulaStat]}</span><strong>${strength.base}</strong></div>
      <i class="fp-bd-op" aria-hidden="true">+</i>
      <div class="fp-bd-cell ${strength.bonus > 0 ? 'is-active' : ''}" data-breakdown="bonus"><span>${strength.bonus > 0 ? esc(sourceName) : '装备加成'}</span><strong>+${strength.bonus}</strong></div>
      <i class="fp-bd-op" aria-hidden="true">=</i>
      <div class="fp-bd-cell is-total ${strength.bonus > 0 ? 'is-boosted' : ''}" data-breakdown="effective"><span>有效${STAT_NAMES[formulaStat]}${capped ? ` · 上限${effectiveStatLimit()}` : ''}</span><strong>${strength.effective}</strong></div>
    </div>`

    let familySection = ''
    if (v03 && life) {
      const partner = life.partnerId ? s.residents.find((p) => p.id === life.partnerId) : undefined
      const mother = r.parents?.[0] ? s.residents.find((p) => p.id === r.parents![0]) : undefined
      const father = r.parents?.[1] ? s.residents.find((p) => p.id === r.parents![1]) : undefined
      const children = s.residents.filter((cRes) => cRes.parents?.[0] === r.id || cRes.parents?.[1] === r.id)
      const pop = queryPopulationStatus(s, adapter)
      const reqPairSec = pairRequiredSeconds()

      let phaseBody = ''
      if (life.phase === 'dead') {
        phaseBody = `<div class="fp-family-card" data-life-phase="dead">已故 · 床位与随身装备保留</div>`
      } else if (life.phase === 'child') {
        phaseBody = `<div class="fp-family-card is-child" ${attr('life-phase', 'child')}>
          <div class="fp-trainee-note"><span>未成年成长中 · 成年后自动待命</span><b>剩余 ${duration(life.remainingSeconds)}</b></div>
          ${hint('未成年居民消耗一人份食水并占一床，暂不可派岗、穿戴装备、训练或参与救火。')}
        </div>`
      } else if (life.phase === 'pairing') {
        const elapsed = Math.max(0, reqPairSec - life.remainingSeconds)
        const canceling = pendingAct === 'cancelPair:' + r.id
        const partnerBtn = partner
          ? `<button type="button" class="fp-kin-chip" ${attr('resident', partner.id)}>${icon('pair', 14)}<span>伴侣 · ${esc(partner.name)}</span></button>`
          : ''
        phaseBody = `<div class="fp-family-card is-pairing" ${attr('life-phase', 'pairing')}>
          <div class="fp-trainee-meter"><div><span>居住区配对中 · 剩余 ${duration(life.remainingSeconds)}</span><b>${elapsed} / ${reqPairSec} 秒</b></div><progress max="${reqPairSec}" value="${elapsed}" aria-label="配对进度"></progress></div>
          ${partnerBtn ? `<div class="fp-kin-group">${partnerBtn}</div>` : ''}
          <button type="button" class="fp-btn fp-wide" ${attr('cancel-pair', r.id)} ${pendingAct ? 'disabled' : ''}>${icon('close', 15)}<span>${canceling ? '取消中…' : '取消配对'}</span></button>
        </div>`
      } else if (life.phase === 'pregnant') {
        const partnerBtn = partner
          ? `<button type="button" class="fp-kin-chip" ${attr('resident', partner.id)}>${icon('heart', 14)}<span>胎儿父亲 · ${esc(partner.name)}</span></button>`
          : ''
        phaseBody = `<div class="fp-family-card is-pregnant" ${attr('life-phase', 'pregnant')}>
          <div class="fp-trainee-note"><span>孕期中 · 可正常工作与训练，遇火自动避险</span><b>剩余 ${duration(life.remainingSeconds)}</b></div>
          ${partnerBtn ? `<div class="fp-kin-group">${partnerBtn}</div>` : ''}
        </div>`
      } else if (life.phase === 'birthReady') {
        const birthing = pendingAct === 'birth:' + r.id
        const partnerBtn = partner
          ? `<div class="fp-kin-group"><button type="button" class="fp-kin-chip" ${attr('resident', partner.id)}>${icon('heart', 14)}<span>胎儿父亲 · ${esc(partner.name)}</span></button></div>`
          : ''
        const birthAction =
          life.birthBlock === 'full'
            ? `<div class="fp-alert fp-power-notice">${icon('alert', 16)} 床位已满（${pop.count}/${pop.capacity}），请先扩建居住区后再接生。</div>
               <div class="fp-btns">${button('expand-quarters', 'quarters', '扩建居住区', 'fp-primary', Boolean(pendingAct))}<button type="button" class="fp-btn" ${attr('give-birth', r.id)} disabled>床位已满</button></div>`
            : (life.birthBlock === 'infestation' || life.birthBlock === 'raid')
              ? `<div class="fp-alert">交战中暂缓接生。请调往安全房间或等待战斗结束。</div><button type="button" class="fp-btn" ${attr('give-birth', r.id)} disabled>交战暂缓接生</button>`
            : life.birthBlock === 'fire'
              ? `<div class="fp-alert">${icon('alert', 16)} 所在房间起火暂缓接生，灭火或调离至安全房间后可接生。</div>
                 <button type="button" class="fp-btn fp-wide" ${attr('give-birth', r.id)} disabled>火情暂缓接生</button>`
              : `<button type="button" class="fp-btn fp-wide fp-primary" ${attr('give-birth', r.id)} ${pendingAct ? 'disabled' : ''}>${icon('baby', 16)}<span>${birthing ? '接生中…' : '接生新居民'}</span></button>`
        phaseBody = `<div class="fp-family-card is-birthReady" ${attr('life-phase', 'birthReady')} ${attr('birth-block', life.birthBlock ?? 'none')}>
          <div class="fp-trainee-note"><span>已足月待接生</span><b>${phaseBadgeLabel(life)}</b></div>
          ${partnerBtn}
          ${birthAction}
        </div>`
      } else if (assigned?.kind === 'quarters') {
        phaseBody = `<div class="fp-family-card" ${attr('life-phase', 'adult')}>
          <div class="fp-trainee-note"><span>当前驻留${roomSpec(assigned.kind).name}</span><b>成年可配对</b></div>
          ${button('open-quarters-pair', 'pair', '在居住区挑选配对', 'fp-wide', Boolean(pendingAct))}
        </div>`
      } else {
        phaseBody = `<div class="fp-family-card" ${attr('life-phase', 'adult')}>
          <div class="fp-trainee-note"><span>生命周期状态</span><b>成年在岗 / 待命</b></div>
        </div>`
      }

      const kinChips: string[] = []
      if (r.parents) {
        kinChips.push(
          `<button type="button" class="fp-kin-chip" ${attr('resident', r.parents[0])}>${icon('kin', 14)}<span>母亲 · ${esc(mother?.name ?? r.parents[0])}</span></button>`,
          `<button type="button" class="fp-kin-chip" ${attr('resident', r.parents[1])}>${icon('kin', 14)}<span>父亲 · ${esc(father?.name ?? r.parents[1])}</span></button>`
        )
      }
      for (const child of children) {
        const cLife = queryLifeStatus(s, child.id, adapter)
        kinChips.push(
          `<button type="button" class="fp-kin-chip is-child" ${attr('resident', child.id)}>${icon('baby', 14)}<span>子女 · ${esc(child.name)}${cLife?.phase === 'child' ? '（未成年）' : ''}</span></button>`
        )
      }
      const kinMarkup = kinChips.length
        ? `<div class="fp-kin-group" aria-label="亲属关系">${kinChips.join('')}</div>`
        : `<p class="fp-kin-empty">暂无在册直系亲属记录（初代或外来招募居民）。</p>`

      familySection =
        heading('家庭与亲属', sexLabel(r.sex) ? `性别 · ${sexLabel(r.sex)}` : '') +
        phaseBody +
        kinMarkup
    }

    let gearSection = ''
    if (hasEquipment(s, adapter)) gearSection = residentSlots(s, r.id, Boolean(pendingAct))
    else if (gear) {
      const isAvailable = gear.holderId === null
      const holder = gear.holderId ? s.residents.find((p) => p.id === gear.holderId) : undefined
      const holderState = wearingGloves ? 'equipped' : isAvailable ? 'available' : 'held'
      const holderText = isChild
        ? '未成年居民不可穿戴装备'
        : isAvailable
          ? '在库可用 · 全站唯一装备'
          : wearingGloves
            ? `当前佩戴：${esc(r.name)}（本人）`
            : `当前持有人：${esc(holder?.name ?? gear.holderId!)} · 需先卸下`
      const actionBtn = wearingGloves
        ? button(
            'unequip',
            'workGloves',
            pendingAct === 'unequip' ? '卸下中…' : '卸下',
            'fp-small',
            Boolean(pendingAct)
          )
        : button(
            'equip',
            'workGloves',
            pendingAct === 'equip' ? '穿戴中…' : '穿戴',
            `fp-small ${isAvailable && !isChild ? 'fp-primary' : ''}`,
            Boolean(pendingAct) || !isAvailable || isChild
          )
      const holderJump =
        !isAvailable && !wearingGloves && holder
          ? `<button type="button" class="fp-row fp-holder-link" ${attr('resident', holder.id)}>${portrait(holder, false, adapter)}<span class="fp-row-text"><strong>前往 ${esc(holder.name)} 的档案卸下</strong><small>${location(s, holder)}</small></span>${icon('chevron', 14)}</button>`
          : ''
      gearSection =
        heading(
          '前哨装备',
          wearingGloves ? '佩戴中' : isAvailable ? '在库' : `持有人 · ${esc(holder?.name ?? gear.holderId!)}`
        ) +
        `<div class="fp-gear-card is-${holderState}" ${attr('gear-state', holderState)}>
          <span class="fp-gear-thumb"><img src="${asset(gInfo.icon)}" alt=""></span>
          <div class="fp-gear-meta">
            <div class="fp-gear-title"><strong>${esc(gInfo.name)}</strong><span class="fp-chip">${gInfo.stat} +${gInfo.bonus}</span></div>
            <small>${holderText}</small>
          </div>
          <div class="fp-gear-actions">${actionBtn}</div>
        </div>` +
        holderJump
    }

    const explicitTrainStat = tv?.stat ?? roomTrainingStat(assigned?.kind)
    const activeTrainStat = explicitTrainStat ?? formulaStat
    const genericUnassigned = Boolean(v03 && !explicitTrainStat && tv?.status === 'unassigned')
    const showTraining =
      r.hp > 0 && !isChild &&
      Boolean(tv) &&
      (Boolean(tv?.stat) ||
        gear !== null ||
        Boolean(adapter?.trainingStatus) ||
        isTrainingRoomKind(assigned?.kind) ||
        s.version >= 2)
    let trainingSection = ''
    if (showTraining && tv) {
      const meta = describeTraining(tv, activeTrainStat, genericUnassigned)
      const claiming = pendingAct === 'claim:' + r.id
      const trainTitle = genericUnassigned ? '专项训练' : `${STAT_NAMES[activeTrainStat]}训练`
      trainingSection =
        heading(trainTitle, `<span class="fp-status-pill is-${tv.status}">${meta.badge}</span>`) +
        `<div class="fp-resident-training is-${tv.status}" ${attr('training-status', tv.status)}>
          ${
            tv.requiredSeconds > 0
              ? `<div class="fp-trainee-meter"><div><span>${meta.detail}</span><b>${meta.progress}</b></div><progress class="is-${tv.status}" max="${tv.requiredSeconds}" value="${Math.min(tv.requiredSeconds, Math.max(0, tv.elapsedSeconds))}" aria-label="${trainTitle}进度"></progress></div>`
              : `<div class="fp-trainee-note"><span>${meta.detail}</span><b>${meta.progress}</b></div>`
          }
          ${
            tv.status === 'ready'
              ? `<button type="button" class="fp-btn fp-primary fp-claim-btn" ${attr('claim-training', r.id)} ${pendingAct ? 'disabled' : ''}>${icon('award', 16)}<span>${claiming ? '领取中…' : `领取${STAT_NAMES[activeTrainStat]} +1`}</span></button>`
              : ''
          }
        </div>`
    }

    const sex = v03 ? sexLabel(r.sex) : ''
    const phaseChip = v03 && life ? phaseBadgeLabel(life) : ''
    const bioChips =
      `<span class="fp-tag">${level(r.level)}</span>` +
      (sex ? `<span class="fp-chip fp-chip-sex ${r.sex === 'female' ? 'is-female' : ''}">${sex}</span>` : '') +
      (phaseChip ? `<span class="fp-chip fp-chip-phase is-${life!.phase}">${phaseChip}</span>` : '') +
      (wearingGloves ? `<span class="fp-chip fp-chip-gear">${icon(gInfo.icon, 12)}${esc(gInfo.name)}</span>` : '')

    const away = hasExploration(s) && isAway(s, r.id)
    const assignDisabled = Boolean(pendingAct) || isChild || r.hp <= 0 || away
    const assignLabel = r.hp <= 0 ? '已故居民不可派岗' : isChild
      ? '未成年暂不可分配工作'
      : assigned
        ? '调动或解除分配'
        : '分配工作'

    const hpMax = maxHP(r as unknown as Resident)
    const xpMax = xpNeeded(r as unknown as Resident)
    const statsListToggle = `<button type="button" class="fp-btn fp-wide fp-stats-toggle" data-action="toggle-stats-list" aria-expanded="${String(statsListOpen)}">${icon('log', 15)}<span>${statsListOpen ? '收起列表明细' : '展开列表明细'}</span></button>`
    const statsListBlock = `<div class="fp-stats-collapse" data-stats-list ${statsListOpen ? '' : 'hidden'}><div class="fp-stats">${radar.axes
      .map(
        (ax) =>
          `<div class="${ax.bonus > 0 ? 'is-boosted' : ''}" ${attr('stat', ax.stat)}><b>${ax.stat}</b><small>${esc(ax.label)}</small><strong>${ax.effective}${ax.bonus > 0 ? `<em>+${ax.bonus}</em>` : ''}</strong></div>`
      )
      .join('')}</div></div>`

    return (
      `<div class="fp-bio">${portrait(r, isChild, adapter)}<div><div class="fp-bio-tags">${bioChips}</div><h3>${esc(r.name)}</h3><small>${location(s, r, isChild)}</small></div>${button('all-people', 'people', '名册', 'fp-focus')}</div>` +
      feedbackBanner() +
      `<div class="fp-vitals">${meter('生命', r.hp, hpMax, `${Math.ceil(r.hp)} / ${hpMax}`)}
      ${meter('幸福度', r.happiness, 100, Math.round(r.happiness) + '%')}
      ${meter('成长经验', r.xp, xpMax, `${Math.floor(r.xp)} / ${xpMax}`)}</div>` +
      (hasExploration(s) ? residentExpedition(s, r.id, tripDuration, tripKits, Boolean(pendingAct), recallId) : '') +
      (hasSurvival(s, adapter) && !away ? residentCare(s, r.id, Boolean(pendingAct)) : '') +
      (hasEquipment(s, adapter) ? gearSection : '') +
      familySection +
      heading('七维属性', strength.bonus > 0 ? `有效${STAT_NAMES[formulaStat]} ${strength.effective}` : `上限 ${radar.max}`) +
      renderRadarChart(radar) +
      statsListToggle +
      statsListBlock +
      strengthFormula +
      (hasEquipment(s, adapter) ? '' : gearSection) +
      trainingSection +
      heading('工作分配') +
      (assigned
        ? roomRow(s, assigned, attr('room', assigned.id))
        : hint(r.hp <= 0 ? '复活后可重新分配工作。' : isChild ? '未成年居民成年后即可分配至任意设施。' : '该居民可前往任一有空位的房间。')) +
      button('assign-picker', 'people', assignLabel, 'fp-wide fp-primary', assignDisabled)
    )
  }

  function settingsPanel() {
    if (page === 'reset')
      return confirmBox(
        '重新开始游戏？',
        '现有进度将由新的前哨覆盖。需要保留本次经营记录时，请先导出存档。',
        'confirm-reset',
        '确认重新开始',
        busy
      )
    if (page === 'import' && pendingFile)
      return confirmBox(
        '导入存档？',
        `确认使用「${esc(pendingFile.name)}」替换当前进度？文件通过校验后才会载入。`,
        'confirm-import',
        '确认导入',
        busy
      )
    if (page === 'guide') {
      return (
        button('back', 'arrow', '返回设置', 'fp-back') +
        heading('操作手册') +
        `<dl class="fp-manual"><dt>观察地层</dt><dd>单指拖动平移，双指捏合缩放。点选房间或居民查看详情。</dd>
        <dt>安排工作</dt><dd>长按成年居民拖至目标房间，也可在名册内分配。力量、敏捷、感知分别有助于发电、供餐和净水。</dd>
        <dt>家庭与繁衍</dt><dd>将无近亲关系的成年男女调入同一间通电居住区可安排配对。孕期满后在空床位接生，儿童成年后自动待命。</dd>
        <dt>人口解锁与七维训练</dt><dd>历史在册人口峰值可依次解锁七种属性训练室。居民完成整轮练习后手动领取永久 +1 基础属性。</dd>
        <dt>应对火灾</dt><dd>失火房间暂停生产、训练与配对。孕妇与未成年人遇火自动避险免伤，请调入其他成年居民灭火。</dd>
        <dt>房间防御</dt><dd>开战后从房间详情查看敌群，为有空位的房间增援或撤出伤员。武器槽决定攻击伤害。</dd>
        <dt>医疗救护</dt><dd>历史人口达 10 人后可建医疗室。派驻高智力居民生产并收取医疗包，在档案中治疗伤员。已故居民可花建设券复活。</dd></dl>` +
        button('replay-guide', 'log', '重新开启新手引导', 'fp-wide', Boolean(pendingAct))
      )
    }
    const offline = doc.documentElement.dataset.offline
    const installStatus =
      offline === 'ready'
        ? '离线资源已就绪'
        : offline === 'loading'
          ? '正在缓存离线资源'
          : offline === 'dev'
            ? '开发模式'
            : '离线缓存不可用'
    if (consoleEnabled && page === 'advanced')
      return button('back', 'arrow', '返回设置', 'fp-back') +
        button('open-test-console', 'console', '测试控制台', 'fp-wide')
    return (
      heading('本地存档', installStatus) +
      hint('进度自动保存在此设备。导出的 JSON 文件可用于备份或移到另一台设备。') +
      button('save', 'save', '立即保存', 'fp-wide fp-primary', busy) +
      `<div class="fp-btns">${button('export', 'download', '导出 JSON')}${button('import', 'upload', '导入 JSON', '', busy)}</div>
          <input type="file" data-import hidden accept=".json,application/json">` +
      heading('表现层') +
      `<label>游戏表现 <select id="presentation-mode" aria-label="游戏表现"><option value="classic" ${presentationMode() === 'classic' ? 'selected' : ''}>Classic</option><option value="v2" ${presentationMode() === 'v2' ? 'selected' : ''}>Presentation V2</option></select></label>` +
      heading('渲染画质') +
      `<div class="fp-tabs" role="group" aria-label="渲染画质">${Object.entries(qualityLabels)
        .map(([mode, label]) => `<button type="button" data-quality="${mode}" aria-pressed="${renderQuality === mode}">${label}</button>`)
        .join('')}</div>` +
      (featureEnabled('audio') ? heading('声音') + audioSettingsMarkup() : '') +
      heading('动画效果') +
      `<div class="fp-tabs" role="group" aria-label="动画效果">${Object.entries(motionModes)
        .map(([mode, label]) => `<button type="button" data-motion="${mode}" aria-pressed="${motionMode === mode}">${label}</button>`)
        .join('')}</div>` +
      heading('操作与引导') +
      button('guide', 'log', '查看操作手册', 'fp-wide') +
      heading('进度管理') +
      button('reset', 'minus', '重新开始游戏', 'fp-wide fp-muted') +
      (consoleEnabled ? button('advanced', 'settings', '高级设置', 'fp-wide') : '') +
      `<footer class="game-version">岚谷前哨<br>v${import.meta.env.GAME_VERSION}${import.meta.env.BUILD_KIND === 'QA' ? ' · QA' : ''}<br>Build ${import.meta.env.BUILD_SHA}</footer>`
    )
  }

  function refresh(mergedFrom?: string, mergedInto?: string) {
    testConsole?.refresh(view === 'resident' ? id : undefined)
    if (!view) return
    if (view === 'room' && id === mergedFrom && mergedInto) id = mergedInto
    const s = readState(c)
    let body = ''
    const equipmentRoute = equipmentPages.at(-1)
    if (equipmentRoute && hasEquipment(s, adapter)) {
      body = feedbackBanner() + equipmentPage(s, equipmentRoute, view === 'resident' ? id : undefined, Boolean(pendingAct))
    } else if (view === 'storage' && hasEquipment(s, adapter)) {
      body = feedbackBanner() + inventory(s, 'stock', Boolean(pendingAct))
    } else if (view === 'build') body = buildPanel(s)
    else if (view === 'people') body = peoplePanel(s)
    else if (view === 'log') body = logPanel(s)
    else if (view === 'settings') body = settingsPanel()
    else if (view === 'room') {
      const r = s.rooms.find((room) => room.id === id)
      if (!r) {
        c.close()
        return
      }
      body = roomPanel(s, r)
    }
    else if (view === 'resident') {
      const r = s.residents.find((person) => person.id === id)
      if (!r) {
        c.close()
        return
      }
      body = residentPanel(s, r)
    }
    const title = view === 'settings' && page === 'advanced' ? '高级设置' : equipmentRoute?.type === 'detail' ? '装备详情' : viewNames[view]
    const markup = `<div class="fp-head"><span class="fp-symbol">${icon(viewIcons[view], 22)}</span><h2>${title}</h2>${button('close', 'close', '关闭', 'fp-close')}</div><div class="fp-scroll">${body}</div>`
    if (markup === previousMarkup) return
    const hadFocusWithin = !root.hidden && root.contains(doc.activeElement)
    previousMarkup = markup
    template.innerHTML = markup
    patchChildren(root, template)
    if (hadFocusWithin && !root.hidden && !root.contains(doc.activeElement)) {
      root.focus({ preventScroll: true })
    }
  }

  function navigateEquipment(pages: EquipmentPage[]) {
    equipmentPages = pages
    setPage('')
  }
  function equipmentUpdated(pages: EquipmentPage[]) {
    navigateEquipment(pages)
    const label = root.querySelector('.eq-detail, .eq-store, .eq-slots')
    if (label instanceof HTMLElement && !doc.documentElement.hasAttribute('data-motion-off'))
      label.animate?.([{ opacity: 0.55 }, { opacity: 1 }], { duration: 220 })
  }

  function resetScroll() {
    root.querySelector('.fp-scroll')?.scrollTo(0, 0)
  }
  function setPage(next: string) {
    page = next
    feedback = null
    refresh()
    resetScroll()
  }
  function canRestoreFocus(el: HTMLElement): boolean {
    return (
      isExternalFocusable(el) &&
      el.isConnected !== false &&
      !el.closest('[hidden]') &&
      !(el as HTMLButtonElement).disabled
    )
  }
  function open(next: View, target?: string) {
    tripDuration = EXPLORATION.durations[0]
    tripKits = 0
    recallId = null
    if (root.hidden || activeExternalTrigger) {
      returnFocus = isExternalFocusable(doc.activeElement)
        ? doc.activeElement
        : activeExternalTrigger ?? prePressFocus
    }
    if (next !== 'room' || target !== id) {
      pairMotherId = ''
      pairFatherId = ''
    }
    if (next !== 'resident' || target !== id) {
      statsListOpen = false
    }
    sessionToken++
    pendingAct = ''
    feedback = null
    equipmentPages = []
    batchReceipt = ''
    selectedProducts = [...PRODUCTS]
    view = next
    id = target
    pendingFile = undefined
    page =
      next === 'settings' && (target === 'guide' || (consoleEnabled && target === 'advanced'))
        ? target
        : next === 'log' && target === 'rates'
          ? 'rates'
          : ''
    root.dataset.view = next
    root.setAttribute('aria-label', viewNames[next])
    root.hidden = false
    testConsole?.onMainPanelOpen()
    refresh()
    resetScroll()
    root.focus({ preventScroll: true })
  }
  function close() {
    const wasOpen = !root.hidden
    sessionToken++
    pendingAct = ''
    feedback = null
    view = null
    pairMotherId = ''
    pairFatherId = ''
    root.hidden = true
    root.removeAttribute('data-view')
    pendingFile = undefined
    const target = returnFocus
    returnFocus = null
    if (
      wasOpen &&
      target &&
      canRestoreFocus(target) &&
      (!activeExternalTrigger || activeExternalTrigger === target)
    ) {
      target.focus({ preventScroll: true })
      if (doc.activeElement !== target) {
        queueMicrotask(() => {
          if (
            root.hidden &&
            (!doc.activeElement || doc.activeElement === doc.body) &&
            canRestoreFocus(target)
          ) {
            target.focus({ preventScroll: true })
          }
        })
      }
    }
  }

  async function runAct(
    key: string,
    action: Parameters<typeof dispatchAction>[1],
    onSuccess?: (result: Awaited<ReturnType<typeof dispatchAction>>) => void
  ) {
    if (pendingAct) return
    const token = sessionToken
    pendingAct = key
    feedback = null
    refresh()
    try {
      const result = await dispatchAction(c, action)
      if (token !== sessionToken || !view) return
      pendingAct = ''
      if (!result.ok) {
        feedback = result.message || '操作未生效，请重试'
      } else {
        onSuccess?.(result)
      }
      refresh()
    } catch (error) {
      if (token !== sessionToken || !view) return
      pendingAct = ''
      feedback = error instanceof Error ? error.message : '操作失败，请重试'
      refresh()
    }
  }

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault?.()
      e.stopPropagation()
      c.close()
    }
  })
  root.addEventListener('change', (e) => {
    const input = e.target
    if (input instanceof HTMLSelectElement && input.id === 'presentation-mode') {
      if (input.value === 'classic' || input.value === 'v2') setPresentationMode(input.value)
      refresh()
      return
    }
    if (input instanceof HTMLSelectElement && (input.hasAttribute('data-trip-duration') || input.hasAttribute('data-trip-kits'))) {
      if (input.hasAttribute('data-trip-duration')) tripDuration = Number(input.value)
      else tripKits = Number(input.value)
      refresh()
      return
    }
    if (!(input instanceof HTMLInputElement) || !input.matches('[data-import]')) return
    pendingFile = input.files?.[0]
    input.value = ''
    if (pendingFile) setPage('import')
  })
  root.addEventListener('click', async (e) => {
    const el = eventElement(e)?.closest<HTMLButtonElement>('button') ?? null
    if (!el || !root.contains(el) || el.disabled || !view) return
    const d = el.dataset
    if (view === 'resident' && id && d.action === 'dispatch-expedition') {
      await runAct('dispatch-expedition', { type: 'dispatchExpedition', residentId: id, durationSeconds: tripDuration, kits: tripKits })
      return
    }
    if (d.requestRecall || el.hasAttribute('data-cancel-recall')) {
      recallId = d.requestRecall ?? null
      refresh()
      return
    }
    if (d.tripId && (d.tripCommand === 'recallExpedition' || d.tripCommand === 'recoverExpedition' || d.tripCommand === 'claimExpedition')) {
      recallId = null
      await runAct(d.tripCommand, { type: d.tripCommand, tripId: d.tripId })
      return
    }
    if (id && d.gateUpgrade && view === 'room' && (e as MouseEvent).detail < 2) {
      await runAct('gate-upgrade', { type: 'upgrade', roomId: id, expectedLevel: Number(d.gateUpgrade) })
      return
    }
    if (d.claimRaid) {
      await runAct('claim-raid', { type: 'claimRaidReward', raidId: d.claimRaid })
      return
    }
    const s = readState(c)
    if (view === 'log' && page === 'batch' && PRODUCTS.includes(d.batchProduct as Product)) {
      const key = d.batchProduct as Product
      selectedProducts = selectedProducts.includes(key) ? selectedProducts.filter(p => p !== key) : [...selectedProducts, key]
      refresh()
      return
    }
    if (hasEquipment(s, adapter)) {
      const route = equipmentPages.at(-1)
      if (d.slot === 'weapon' || d.slot === 'outfit') {
        if (view !== 'resident' || !id) return
        const worn = equipmentOf(s, id)?.[d.slot]
        navigateEquipment([worn ? { type: 'detail', itemId: worn.id } : { type: 'slot', residentId: id, slot: d.slot }])
        return
      }
      if (d.itemId !== undefined) {
        const history = route?.type === 'detail' ? equipmentPages.slice(0, -1) : equipmentPages
        navigateEquipment([...history, { type: 'detail', itemId: d.itemId }])
        return
      }
      if (d.itemTarget && route?.type === 'targets') {
        const action = route.fromId === null
          ? { type: 'equipItem' as const, itemId: route.itemId, residentId: d.itemTarget }
          : { type: 'transferItem' as const, itemId: route.itemId, fromId: route.fromId, toId: d.itemTarget }
        await runAct('give-item', action, () => equipmentUpdated(equipmentPages.slice(0, -1)))
        return
      }
      if (d.orderItem && isItemKind(d.orderItem)) {
        await runAct('order-item', { type: 'orderItem', kind: d.orderItem }, () => equipmentUpdated([]))
        return
      }
      if (d.action === 'storage') { c.open('storage'); return }
      if (d.action === 'build-storage') { c.open('build'); return }
      if (d.action === 'back' && route) { navigateEquipment(equipmentPages.slice(0, -1)); return }
      if (d.action === 'stock') { navigateEquipment([]); return }
      if (d.action === 'supply' || d.action === 'issued') { navigateEquipment([{type: d.action}]); return }
      if (route?.type === 'detail') {
        const item = s.items.find(i => i.id === route.itemId)
        if (!item) return
        if (d.action === 'choose-holder') {
          navigateEquipment([...equipmentPages, {type: 'targets', itemId: item.id, fromId: d.owner || null}])
          return
        }
        if (d.action === 'return-item' && d.owner) {
          await runAct('return-item', {type: 'unequipItem', residentId: d.owner, slot: ITEM_TYPES[item.kind].slot, itemId: item.id},
            () => equipmentUpdated(equipmentPages))
          return
        }
        if (d.action === 'equip-here' && view === 'resident' && id) {
          await runAct('equip-here', {type: 'equipItem', itemId: item.id, residentId: id}, () => equipmentUpdated([]))
          return
        }
      }
    }
    if (view === 'settings' && isRenderQuality(d.quality)) {
      setRenderQuality(d.quality)
      refresh()
      return
    }
    if (view === 'settings' && isMotionMode(d.motion)) {
      setMotionMode(d.motion)
      refresh()
      return
    }
    if (d.build) {
      placeRoomKind(c, d.build as PresentationKind)
      return
    }
    if (d.resident) {
      c.open('resident', d.resident)
      return
    }
    if (d.room) {
      c.open('room', d.room)
      return
    }
    if (d.pairMother) {
      pairMotherId = d.pairMother
      pairFatherId = ''
      feedback = null
      refresh()
      return
    }
    if (d.pairFather) {
      pairFatherId = d.pairFather
      feedback = null
      refresh()
      return
    }
    if (d.cancelPair) {
      await runAct('cancelPair:' + d.cancelPair, { type: 'cancelPair', residentId: d.cancelPair })
      return
    }
    if (d.giveBirth) {
      await runAct('birth:' + d.giveBirth, { type: 'giveBirth', motherId: d.giveBirth })
      return
    }
    if (d.withdraw && view === 'room' && id && s.residents.some(p => p.id === d.withdraw && p.roomId === id)) {
      await runAct('withdraw', {type: 'assign', residentId: d.withdraw, roomId: null})
      return
    }
    if (d.claimTraining) {
      await runAct('claim:' + d.claimTraining, { type: 'claimTraining', residentId: d.claimTraining })
      return
    }
    if (id && (d.assignRoom !== undefined || d.assignPerson)) {
      const action = d.assignPerson
        ? ({ type: 'assign', residentId: d.assignPerson, roomId: id } as const)
        : ({ type: 'assign', residentId: id, roomId: d.assignRoom || null } as const)
      await runAct('assign', action, () => setPage(''))
      return
    }
    const action = d.action
    if (consoleEnabled && view === 'settings' && action === 'advanced') { setPage('advanced'); return }
    if (consoleEnabled && view === 'settings' && page === 'advanced' && action === 'open-test-console') {
      c.close()
      if (testConsole) testConsole.open()
      else pendingConsoleOpen = true
      return
    }
    switch (action) {
      case 'close':
        c.close()
        return
      case 'back':
        pendingFile = undefined
        setPage('')
        return
      case 'toggle-stats-list':
        statsListOpen = !statsListOpen
        refresh()
        return
      case 'all-people':
        c.open('people')
        return
      case 'expand-quarters':
        c.open('build')
        return
      case 'pair-picker':
        setPage('pair')
        return
      case 'open-quarters-pair': {
        if (!id) return
        const s = readState(c)
        const person = s.residents.find((p) => p.id === id)
        if (person?.roomId) {
          const nextMother = person.sex === 'female' ? person.id : ''
          const nextFather = person.sex === 'male' ? person.id : ''
          c.open('room', person.roomId)
          pairMotherId = nextMother
          pairFatherId = nextFather
          setPage('pair')
        }
        return
      }
      case 'confirm-pair': {
        if (!pairMotherId || !pairFatherId) return
        await runAct(
          'startPair',
          { type: 'startPair', motherId: pairMotherId, fatherId: pairFatherId },
          () => {
            pairMotherId = ''
            pairFatherId = ''
            setPage('')
          }
        )
        return
      }
      case 'focus':
        if (id) {
          c.focus(id)
          c.close()
        }
        return
      case 'assign-picker':
        setPage('assign')
        return
      case 'journal':
        setPage('')
        return
      case 'collect-batch':
        if (view === 'log' && page === 'batch' && hasSurvival(s, adapter)) {
          await runAct(action, { type: 'collectBatch', products: [...selectedProducts] }, result => {
            if (result.batch) batchReceipt = batchFeedback(result.batch)
          })
        }
        return
      case 'batch':
      case 'rates':
      case 'guide':
      case 'demolish':
      case 'reset':
        setPage(action)
        return
      case 'replay-guide':
        await runAct('replay-guide', { type: 'guide', step: 0 }, () => {
          if (view === 'settings') c.close()
        })
        return
      case 'heal':
      case 'emergencyRescue':
      case 'revive': {
        if (view !== 'resident' || !id || (e as MouseEvent).detail > 1) return
        const request = action === 'heal' ? { type: action, residentId: id, expectedHp: Number(d.hp) } : { type: action, residentId: id }
        await runAct(action, request)
        return
      }
      case 'recruit':
        await runAct('recruit', { type: 'recruit' })
        return
      case 'equip':
      case 'unequip':
        if (!id) break
        await runAct(action, { type: action, residentId: id })
        return
      case 'collect':
      case 'rush':
      case 'upgrade':
      case 'confirm-demolish': {
        if (!id) break
        const type = action === 'confirm-demolish' ? 'demolish' : action
        await runAct(action, { type, roomId: id }, () => {
          if (type === 'demolish') c.close()
        })
        if (action === 'confirm-demolish' && view && page === 'demolish' && feedback) {
          page = ''
          refresh()
        }
        return
      }
      case 'export':
        c.exportSave()
        break
      case 'import':
        root.querySelector<HTMLInputElement>('[data-import]')?.click()
        break
      case 'save':
      case 'confirm-reset':
      case 'confirm-import': {
        if (busy) break
        busy = true
        refresh()
        try {
          if (action === 'save') {
            await c.save()
            c.toast('已保存到此设备')
          }
          if (action === 'confirm-reset') {
            await c.restart()
            c.close()
          }
          if (action === 'confirm-import' && pendingFile) {
            await c.importSave(pendingFile)
            c.close()
          }
        } catch (error) {
          c.toast(error instanceof Error ? error.message : '存档操作失败')
          setPage('')
        } finally {
          busy = false
        }
        break
      }
    }
    refresh()
  })
  return { open, close, refresh }
}

import type { Controller, Resident, Resource, Room, Stat, State, View } from '../core/types'
import { RESOURCE_NAMES, STAT_NAMES } from '../config/balance'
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
  baseStatLimit,
  dispatchAction,
  effectiveStatLimit,
  gearSpec,
  isStrengthBuildEnabled,
  placeRoomKind,
  queryBuildCost,
  queryCapacity,
  queryConsumption,
  queryIsPowered,
  queryReserves,
  queryRoomStatus,
  queryStatBreakdown,
  queryTrainingStatus,
  readGear,
  readState,
  roomSpec,
  trainingTargetStat,
  type GrowthViewAdapter,
  type PresentationController,
  type PresentationKind,
  type PresentationRoom,
  type PresentationState,
  type TrainingView,
} from './growth-view'
import { icon } from './icons'
import './panels.css'

const catalogOrder: PresentationKind[] = ['power', 'diner', 'water', 'quarters', 'strengthRoom', 'lift']
const resources: Resource[] = ['power', 'food', 'water', 'credits']
const stats: Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']
const descriptions: Record<PresentationKind, string> = {
  power: '为设施供电',
  diner: '烹饪食物',
  water: '过滤饮用水',
  quarters: '增加居住容量',
  strengthRoom: '锻炼居民基础力量',
  lift: '连接上下楼层',
  entrance: '连接地表与地下通道',
}
const accents: Record<PresentationKind, string> = {
  power: 'ochre',
  diner: 'rust',
  water: 'aqua',
  quarters: 'plum',
  strengthRoom: 'cobalt',
  lift: 'slate',
  entrance: 'moss',
}
const viewNames: Record<View, string> = {
  build: '建造目录',
  people: '居民名册',
  log: '值守记录',
  settings: '前哨设置',
  room: '房间详情',
  resident: '居民档案',
}
const viewIcons: Record<View, string> = {
  build: 'build',
  people: 'people',
  log: 'log',
  settings: 'settings',
  room: 'home',
  resident: 'people',
}
const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })

function esc(value: string | number): string {
  return String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!
  )
}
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
  return `${import.meta.env.BASE_URL}assets/art/${name}.svg`
}
function portrait(resident: Resident): string {
  return `<span class="fp-portrait tone-${resident.look % 6}"><img alt="" src="${asset('person-' + (resident.look % 6))}"></span>`
}
function location(s: PresentationState, resident: Resident): string {
  const room = s.rooms.find((r) => r.id === resident.roomId)
  return room ? placeName(room) : '待分配'
}
function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '—'
  const value = Math.max(0, Math.ceil(seconds))
  return value < 60 ? `${value} 秒` : `${Math.floor(value / 60)} 分 ${String(value % 60).padStart(2, '0')} 秒`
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
function residentRow(s: PresentationState, r: Resident, attrs: string, tail = ''): string {
  return `<button class="fp-row fp-person" type="button" ${attrs}>${portrait(r)}<span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${location(s, r)}</small></span><span class="fp-tag">${tail || level(r.level)}</span>${icon('chevron', 14)}</button>`
}
function roomRow(s: PresentationState, room: PresentationRoom, attrs: string): string {
  const current = staff(s as unknown as State, room as Room).length
  return `<button class="fp-row" type="button" ${attrs}><span class="fp-tile ${accents[room.kind]}">${icon(room.kind, 21)}</span><span class="fp-row-text"><strong>${roomSpec(room.kind).name}</strong><small>${floor(room.y)} · ${section(room.x)} · ${level(room.level)}</small></span><span class="fp-tag">${current}/${workerCap(room as Room)}</span>${icon('chevron', 14)}</button>`
}

function describeTraining(tv: TrainingView): { badge: string; progress: string; detail: string } {
  switch (tv.status) {
    case 'active':
      return {
        badge: '训练中',
        progress: `${tv.elapsedSeconds} / ${tv.requiredSeconds} 秒`,
        detail: `剩余 ${duration(Math.max(0, tv.requiredSeconds - tv.elapsedSeconds))}`,
      }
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
        detail: '本轮已完成，领取永久 +1 基础力量',
      }
    case 'max':
      return {
        badge: '力量已满',
        progress: '已达上限',
        detail: `基础力量已达上限 ${baseStatLimit()}，可留岗支援救火`,
      }
    case 'unassigned':
      return {
        badge: '未派驻',
        progress: '未训练',
        detail: '派驻力量训练室可永久提升基础力量',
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

export function createPanels(
  root: HTMLElement,
  c: Controller | PresentationController,
  adapter?: GrowthViewAdapter
) {
  let view: View | null = null
  let id: string | undefined
  let page = ''
  let pendingFile: File | undefined
  let busy = false
  let pendingAct = ''
  let sessionToken = 0
  let feedback: string | null = null
  let previousMarkup = ''
  const doc = root.ownerDocument ?? document
  let returnFocus: HTMLElement | null = null
  let prePressFocus: HTMLElement | null = null
  let activeExternalTrigger: HTMLElement | null = null
  const template = doc.createElement('div')
  root.classList.add('fs-panel-host')
  root.hidden = true
  root.setAttribute('role', 'region')
  root.tabIndex = -1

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

  function buildPanel(s: PresentationState) {
    const buildable = catalogOrder.filter(
      (kind) => kind !== 'strengthRoom' || isStrengthBuildEnabled(adapter)
    )
    const cards = buildable
      .map((kind) => {
        const info = roomSpec(kind)
        const cost = queryBuildCost(s, kind, adapter)
        const statHint = info.stat
          ? ' · ' + info.stat
          : kind === 'strengthRoom'
            ? ' · ' + trainingTargetStat()
            : ''
        return `<button type="button" class="fp-catalog-row" data-build="${kind}" aria-label="建造${info.name}，${cost}建设券" ${s.resources.credits < cost ? 'disabled' : ''}>
        <span class="fp-thumb ${accents[kind]}"><img src="${asset(kind)}" alt=""></span>
        <span class="fp-row-text"><strong>${info.name}</strong><small>${descriptions[kind]}${statHint}</small></span>
        <span class="fp-price">${icon('credits', 15)}${cost}</span>${icon('chevron', 13)}</button>`
      })
      .join('')
    return (
      heading('选择设施', `${icon('credits', 15)} 可用 ${Math.floor(s.resources.credits)}`) +
      cards +
      hint('选中设施后，点选地层上的空位施工。相邻同级同类房间会合并，最多三间。')
    )
  }

  function peoplePanel(s: PresentationState) {
    const wait = recruitWait(s as unknown as State)
    const cap = populationCap(s as unknown as State)
    const full = s.residents.length >= cap
    const gear = readGear(s, adapter)
    const arrivals = full
      ? '居住区已满，扩建后可继续招募。'
      : wait
        ? `下一位抵达还需 ${duration(wait)}。`
        : '有一名新居民在入口等候。'
    const roster = s.residents
      .map((r) => {
        const tail = gear?.holderId === r.id ? `${gearSpec(gear.kind).name} · ${level(r.level)}` : level(r.level)
        return residentRow(s, r, attr('resident', r.id), tail)
      })
      .join('')
    return (
      feedbackBanner() +
      `<div class="fp-arrival"><span class="fp-tile moss">${icon('entrance', 22)}</span><div><strong>入口接待</strong><small>${arrivals}</small></div>${button('recruit', 'plus', pendingAct === 'recruit' ? '招募中…' : '招募', 'fp-small', Boolean(pendingAct) || full || wait > 0)}</div>` +
      heading('全体居民', `${s.residents.length} / ${cap} 人`) +
      roster
    )
  }

  function logPanel(s: PresentationState) {
    const tabs = `<div class="fp-tabs"><button type="button" data-action="journal" aria-pressed="${page !== 'rates'}">事件记录</button><button type="button" data-action="rates" aria-pressed="${page === 'rates'}">资源收支</button></div>`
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
    return (
      tabs +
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

  function strengthRoomSection(
    s: PresentationState,
    room: PresentationRoom,
    crew: Resident[],
    max: number,
    powered: boolean,
    hasIncident: boolean
  ): string {
    const tStat = trainingTargetStat()
    const statusText = queryRoomStatus(s, room, adapter)
    const powerBanner =
      !hasIncident && !powered
        ? `<div class="fp-alert fp-power-notice">${icon('power', 16)} 电力不足，训练已暂停；已完成轮次仍可领取。</div>`
        : ''
    const cards = crew.length
      ? crew
          .map((r) => {
            const tv = queryTrainingStatus(s, r.id, adapter) ?? {
              status: 'active',
              elapsedSeconds: 0,
              requiredSeconds: 0,
            }
            const sb = queryStatBreakdown(s, r.id, tStat, adapter) ?? {
              base: r.stats[tStat],
              bonus: 0,
              effective: r.stats[tStat],
            }
            const meta = describeTraining(tv)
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
                ${portrait(r)}
                <span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${statSummary}</small></span>
                <span class="fp-status-pill is-${tv.status}">${meta.badge}</span>
                ${icon('chevron', 14)}
              </button>
              ${progressBlock}
              ${claimBtn}
            </article>`
          })
          .join('')
      : `<div class="fp-empty-train">${icon('strengthRoom', 20)}<span>暂无受训居民。调入居民开始锻炼基础${STAT_NAMES[tStat]}。</span></div>`

    return (
      powerBanner +
      `<section class="fp-training-section">` +
      heading('个人训练进度', `${statusText} · ${crew.length} / ${max} 人`) +
      cards +
      hint('每名居民独立计时，满轮后手动领取永久 +1 基础力量。装备加成不会缩短训练耗时。') +
      button(
        'assign-picker',
        'people',
        crew.length >= max ? '训练位已满' : '调入居民',
        'fp-wide',
        Boolean(pendingAct) || crew.length >= max
      ) +
      `</section>`
    )
  }

  function roomPanel(s: PresentationState, room: PresentationRoom) {
    const info = roomSpec(room.kind)
    const crew = staff(s as unknown as State, room as Room),
      max = workerCap(room as Room)
    if (page === 'demolish') {
      const detail =
        room.kind === 'strengthRoom'
          ? '将拆除整间训练设施，原有人员返回待分配状态，未领取的个人训练进度将清零。'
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
    if (page === 'assign') {
      const stat = info.stat
      const isTrainingRoom = room.kind === 'strengthRoom'
      const tStat = trainingTargetStat()
      const candidates = s.residents.filter((r) => r.roomId !== room.id)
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
      const available = [...candidates].sort((a, b) => {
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
        heading('调入居民', subExtra) +
        (available.length
          ? available
              .map((r) => {
                const sb = breakdowns.get(r.id)
                let tag = ''
                if (stat && sb) {
                  tag = sb.bonus > 0 ? `${stat} · ${sb.effective} (+${sb.bonus})` : `${stat} · ${sb.effective}`
                } else if (isTrainingRoom && sb) {
                  tag =
                    sb.base >= baseStatLimit()
                      ? `基础 ${tStat} · ${sb.base} 已满`
                      : `基础 ${tStat} · ${sb.base}`
                }
                const attrs = `${attr('assign-person', r.id)}${pendingAct ? ' disabled' : ''}`
                return residentRow(s, r, attrs, tag)
              })
              .join('')
          : hint('其他房间暂无可调入的居民。'))
      )
    }
    const incident = s.incidents.find((e) => e.roomId === room.id)
    const powered = queryIsPowered(s, room, adapter)

    if (room.kind === 'strengthRoom') {
      return (
        `<div class="fp-room-art ${accents[room.kind]}"><img src="${asset(room.kind)}" alt=""><span>${floor(room.y)} · ${room.size} 联</span></div>
        <div class="fp-room-title"><strong>${info.name}</strong><span class="fp-tag">${level(room.level)}</span>${button('focus', 'target', '定位', 'fp-focus')}</div>` +
        feedbackBanner() +
        (incident ? `<div class="fp-alert">${icon('alert', 17)} 火情处理中，训练已暂停，可调入居民支援。</div>` : '') +
        strengthRoomSection(s, room, crew, max, powered, Boolean(incident)) +
        heading('设施管理') +
        `<div class="fp-btns">${button('demolish', 'minus', '拆除', 'fp-muted', Boolean(pendingAct) || !!incident)}</div>`
      )
    }

    const ready = room.progress >= 1
    const wait = roomSeconds(s as unknown as State, room as Room)
    const operating = powered && !incident && crew.length > 0
    const production = info.resource
      ? `<section>${heading('生产批次', queryRoomStatus(s, room, adapter))}${meter(RESOURCE_NAMES[info.resource] + ' +' + output(room as Room), room.progress, 1, ready ? '待收取' : operating ? duration((1 - room.progress) * wait) : '已暂停')}
          ${hint(`完整周期 ${duration(wait)} · 岗位属性 ${info.stat} ${STAT_NAMES[info.stat!]}`)}
          <div class="fp-btns">${button('collect', 'download', pendingAct === 'collect' ? '收取中…' : '收取资源', 'fp-primary', Boolean(pendingAct) || !ready || !!incident)}
          ${button('rush', 'power', `加速 · ${Math.round(rushRisk(s as unknown as State, room as Room) * 100)}% 风险`, '', Boolean(pendingAct) || ready || s.incidents.length > 0 || !crew.length || !powered)}</div></section>`
      : `<p class="fp-description">${descriptions[room.kind]}</p>`
    const assignments =
      max > 0
        ? heading('房间居民', `${crew.length} / ${max} 人`) +
          crew.map((r) => residentRow(s, r, attr('resident', r.id))).join('') +
          button(
            'assign-picker',
            'people',
            crew.length >= max ? '房间已满' : '调入居民',
            'fp-wide',
            Boolean(pendingAct) || crew.length >= max
          )
        : ''
    const nextRoom = { ...room, level: room.level + 1 }
    const upgradeGain = info.resource
      ? `升级后每批 ${output(nextRoom as Room)} ${RESOURCE_NAMES[info.resource]}`
      : `升级后总床位 ${populationCap({ ...(s as unknown as State), rooms: s.rooms.map((r) => (r === room ? nextRoom : r)) as Room[] })}`
    const upgrade =
      room.level < info.maxLevel
        ? button(
            'upgrade',
            'plus',
            pendingAct === 'upgrade' ? '升级中…' : `升级 · ${upgradeCost(room as Room)} 建设券`,
            '',
            Boolean(pendingAct) || !!incident || s.resources.credits < upgradeCost(room as Room)
          )
        : ''
    return (
      `<div class="fp-room-art ${accents[room.kind]}"><img src="${asset(room.kind)}" alt=""><span>${floor(room.y)} · ${room.size} 联</span></div>
      <div class="fp-room-title"><strong>${info.name}</strong><span class="fp-tag">${level(room.level)}</span>${button('focus', 'target', '定位', 'fp-focus')}</div>` +
      feedbackBanner() +
      (incident ? `<div class="fp-alert">${icon('alert', 17)} 火情处理中，可调入居民支援。</div>` : '') +
      production +
      assignments +
      (room.kind !== 'entrance'
        ? heading('设施管理', room.level < info.maxLevel ? upgradeGain : '') +
          `<div class="fp-btns">${upgrade}${button('demolish', 'minus', '拆除', 'fp-muted', Boolean(pendingAct) || !!incident)}</div>`
        : '')
    )
  }

  function residentPanel(s: PresentationState, r: Resident) {
    const assigned = s.rooms.find((room) => room.id === r.roomId)
    const tv = queryTrainingStatus(s, r.id, adapter)
    if (page === 'assign') {
      const choices = s.rooms.filter(
        (room) =>
          room.id !== r.roomId &&
          workerCap(room as Room) > staff(s as unknown as State, room as Room).length
      )
      const leaveTrainingWarn =
        assigned?.kind === 'strengthRoom' && (tv?.elapsedSeconds ?? 0) > 0
          ? `<div class="fp-alert fp-power-notice">${icon('alert', 16)} 离开当前力量训练室将清空未领取的本轮练习进度。</div>`
          : ''
      return (
        button('back', 'arrow', '返回档案', 'fp-back', Boolean(pendingAct)) +
        feedbackBanner() +
        leaveTrainingWarn +
        heading('选择房间', esc(r.name)) +
        choices
          .map((room) => roomRow(s, room, `${attr('assign-room', room.id)}${pendingAct ? ' disabled' : ''}`))
          .join('') +
        (choices.length ? '' : hint('目前各处人手已满，扩建或调动居民可腾出位置。')) +
        (r.roomId
          ? `<button type="button" class="fp-btn fp-wide" data-assign-room="" ${pendingAct ? 'disabled' : ''}>${icon('minus', 17)} 解除分配</button>`
          : '')
      )
    }

    const gear = readGear(s, adapter)
    const gInfo = gear ? gearSpec(gear.kind) : gearSpec('workGloves')
    const tStat = trainingTargetStat()
    const statBreakdowns = Object.fromEntries(
      stats.map((st) => [
        st,
        queryStatBreakdown(s, r.id, st, adapter) ?? {
          base: r.stats[st],
          bonus: 0,
          effective: r.stats[st],
        },
      ])
    ) as Record<Stat, { base: number; bonus: number; effective: number }>
    const strength = statBreakdowns[tStat]
    const capped = strength.base + strength.bonus > strength.effective
    const wearingGloves = gear?.holderId === r.id

    const strengthFormula = `<div class="fp-stat-breakdown" aria-label="力量属性构成">
      <div class="fp-bd-cell" data-breakdown="base"><span>基础${STAT_NAMES[tStat]}</span><strong>${strength.base}</strong></div>
      <i class="fp-bd-op" aria-hidden="true">+</i>
      <div class="fp-bd-cell ${strength.bonus > 0 ? 'is-active' : ''}" data-breakdown="bonus"><span>${strength.bonus > 0 ? esc(gInfo.name) : '装备加成'}</span><strong>+${strength.bonus}</strong></div>
      <i class="fp-bd-op" aria-hidden="true">=</i>
      <div class="fp-bd-cell is-total ${strength.bonus > 0 ? 'is-boosted' : ''}" data-breakdown="effective"><span>有效${STAT_NAMES[tStat]}${capped ? ` · 上限${effectiveStatLimit()}` : ''}</span><strong>${strength.effective}</strong></div>
    </div>`

    let gearSection = ''
    if (gear) {
      const isAvailable = gear.holderId === null
      const holder = gear.holderId ? s.residents.find((p) => p.id === gear.holderId) : undefined
      const holderState = wearingGloves ? 'equipped' : isAvailable ? 'available' : 'held'
      const holderText = isAvailable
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
            `fp-small ${isAvailable ? 'fp-primary' : ''}`,
            Boolean(pendingAct) || !isAvailable
          )
      const holderJump =
        !isAvailable && !wearingGloves && holder
          ? `<button type="button" class="fp-row fp-holder-link" ${attr('resident', holder.id)}>${portrait(holder)}<span class="fp-row-text"><strong>前往 ${esc(holder.name)} 的档案卸下</strong><small>${location(s, holder)}</small></span>${icon('chevron', 14)}</button>`
          : ''
      gearSection =
        heading('前哨装备', wearingGloves ? '佩戴中' : isAvailable ? '在库' : `持有人 · ${esc(holder?.name ?? gear.holderId!)}`) +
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

    const showTraining =
      Boolean(tv) &&
      (gear !== null || Boolean(adapter?.trainingStatus) || assigned?.kind === 'strengthRoom' || s.version >= 2)
    let trainingSection = ''
    if (showTraining && tv) {
      const meta = describeTraining(tv)
      const claiming = pendingAct === 'claim:' + r.id
      trainingSection =
        heading('力量训练', `<span class="fp-status-pill is-${tv.status}">${meta.badge}</span>`) +
        `<div class="fp-resident-training is-${tv.status}" ${attr('training-status', tv.status)}>
          ${
            tv.requiredSeconds > 0
              ? `<div class="fp-trainee-meter"><div><span>${meta.detail}</span><b>${meta.progress}</b></div><progress class="is-${tv.status}" max="${tv.requiredSeconds}" value="${Math.min(tv.requiredSeconds, Math.max(0, tv.elapsedSeconds))}" aria-label="力量训练进度"></progress></div>`
              : `<div class="fp-trainee-note"><span>${meta.detail}</span><b>${meta.progress}</b></div>`
          }
          ${
            tv.status === 'ready'
              ? `<button type="button" class="fp-btn fp-primary fp-claim-btn" ${attr('claim-training', r.id)} ${pendingAct ? 'disabled' : ''}>${icon('award', 16)}<span>${claiming ? '领取中…' : `领取${STAT_NAMES[tStat]} +1`}</span></button>`
              : ''
          }
        </div>`
    }

    return (
      `<div class="fp-bio">${portrait(r)}<div><div class="fp-bio-tags"><span class="fp-tag">${level(r.level)}</span>${wearingGloves ? `<span class="fp-chip fp-chip-gear">${icon(gInfo.icon, 12)}${esc(gInfo.name)}</span>` : ''}</div><h3>${esc(r.name)}</h3><small>${location(s, r)}</small></div>${button('all-people', 'people', '名册', 'fp-focus')}</div>` +
      feedbackBanner() +
      `<div class="fp-vitals">${meter('生命', r.hp, maxHP(r), `${Math.ceil(r.hp)} / ${maxHP(r)}`)}
      ${meter('幸福度', r.happiness, 100, Math.round(r.happiness) + '%')}
      ${meter('成长经验', r.xp, xpNeeded(r), `${Math.floor(r.xp)} / ${xpNeeded(r)}`)}</div>` +
      heading('七维属性', strength.bonus > 0 ? `有效${STAT_NAMES[tStat]} ${strength.effective}` : '') +
      `<div class="fp-stats">${stats
        .map((st) => {
          const sb = statBreakdowns[st]
          return `<div class="${sb.bonus > 0 ? 'is-boosted' : ''}" ${attr('stat', st)}><b>${st}</b><small>${STAT_NAMES[st]}</small><strong>${sb.effective}${sb.bonus > 0 ? `<em>+${sb.bonus}</em>` : ''}</strong></div>`
        })
        .join('')}</div>` +
      strengthFormula +
      gearSection +
      trainingSection +
      heading('工作分配') +
      (assigned ? roomRow(s, assigned, attr('room', assigned.id)) : hint('该居民可前往任一有空位的房间。')) +
      button(
        'assign-picker',
        'people',
        assigned ? '调动或解除分配' : '分配工作',
        'fp-wide fp-primary',
        Boolean(pendingAct)
      )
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
        <dt>安排工作</dt><dd>长按居民后拖至目标房间，也可在名册内分配。力量、敏捷、感知分别有助于发电、供餐和净水。</dd>
        <dt>装备与训练</dt><dd>在居民档案穿戴或卸下工作手套可调配有效力量。派驻力量训练室完成整轮练习后，手动领取永久提升基础力量。</dd>
        <dt>领取产出</dt><dd>点击房间的资源标记收取一批物资。连续加速会提高事故风险。</dd>
        <dt>沿电梯扩建</dt><dd>电梯连接楼层。相邻的同类同级房间可以合并至三间，居住区提供招募名额。</dd>
        <dt>应对火灾</dt><dd>失火房间暂停生产与训练。调入居民灭火，留意生命值，及时轮换人手。</dd></dl>` +
        button('replay-guide', 'log', '重新开启新手引导', 'fp-wide', Boolean(pendingAct))
      )
    }
    const offline = document.documentElement.dataset.offline
    const installStatus =
      offline === 'ready'
        ? '离线资源已就绪'
        : offline === 'loading'
          ? '正在缓存离线资源'
          : offline === 'dev'
            ? '开发模式'
            : '离线缓存不可用'
    return (
      heading('本地存档', installStatus) +
      hint('进度自动保存在此设备。导出的 JSON 文件可用于备份或移到另一台设备。') +
      button('save', 'save', '立即保存', 'fp-wide fp-primary', busy) +
      `<div class="fp-btns">${button('export', 'download', '导出 JSON')}${button('import', 'upload', '导入 JSON', '', busy)}</div>
          <input type="file" data-import hidden accept=".json,application/json">` +
      heading('操作与引导') +
      button('guide', 'log', '查看操作手册', 'fp-wide') +
      heading('进度管理') +
      button('reset', 'minus', '重新开始游戏', 'fp-wide fp-muted')
    )
  }

  function refresh(mergedFrom?: string, mergedInto?: string) {
    if (!view) return
    if (view === 'room' && id === mergedFrom && mergedInto) id = mergedInto
    const s = readState(c)
    let body = ''
    if (view === 'build') body = buildPanel(s)
    if (view === 'people') body = peoplePanel(s)
    if (view === 'log') body = logPanel(s)
    if (view === 'settings') body = settingsPanel()
    if (view === 'room') {
      const r = s.rooms.find((room) => room.id === id)
      if (!r) {
        c.close()
        return
      }
      body = roomPanel(s, r)
    }
    if (view === 'resident') {
      const r = s.residents.find((person) => person.id === id)
      if (!r) {
        c.close()
        return
      }
      body = residentPanel(s, r)
    }
    const markup = `<div class="fp-head"><span class="fp-symbol">${icon(viewIcons[view], 22)}</span><h2>${viewNames[view]}</h2>${button('close', 'close', '关闭', 'fp-close')}</div><div class="fp-scroll">${body}</div>`
    if (markup === previousMarkup) return
    const hadFocusWithin = !root.hidden && root.contains(doc.activeElement)
    previousMarkup = markup
    template.innerHTML = markup
    patchChildren(root, template)
    if (hadFocusWithin && !root.hidden && !root.contains(doc.activeElement)) {
      root.focus({ preventScroll: true })
    }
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
    if (root.hidden || activeExternalTrigger) {
      returnFocus = isExternalFocusable(doc.activeElement)
        ? doc.activeElement
        : activeExternalTrigger ?? prePressFocus
    }
    sessionToken++
    pendingAct = ''
    feedback = null
    view = next
    id = target
    pendingFile = undefined
    page =
      next === 'settings' && target === 'guide'
        ? 'guide'
        : next === 'log' && target === 'rates'
          ? 'rates'
          : ''
    root.dataset.view = next
    root.setAttribute('aria-label', viewNames[next])
    root.hidden = false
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
    if (!(input instanceof HTMLInputElement) || !input.matches('[data-import]')) return
    pendingFile = input.files?.[0]
    input.value = ''
    if (pendingFile) setPage('import')
  })
  root.addEventListener('click', async (e) => {
    const el = eventElement(e)?.closest<HTMLButtonElement>('button') ?? null
    if (!el || !root.contains(el) || el.disabled || !view) return
    const d = el.dataset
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
    switch (action) {
      case 'close':
        c.close()
        return
      case 'back':
        pendingFile = undefined
        setPage('')
        return
      case 'all-people':
        c.open('people')
        return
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

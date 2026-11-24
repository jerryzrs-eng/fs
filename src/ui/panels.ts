import type { Controller, Kind, Resident, Resource, Room, State, Stat, View } from '../core/types'
import { RESOURCE_NAMES, ROOM_TYPES, STAT_NAMES } from '../config/balance'
import {
  buildCost,
  capacity,
  consumption,
  isPowered,
  maxHP,
  output,
  populationCap,
  recruitWait,
  roomSeconds,
  roomStatus,
  rushRisk,
  reserves,
  staff,
  upgradeCost,
  workerCap,
  xpNeeded,
} from '../systems/game'
import { icon } from './icons'
import './panels.css'

const buildable: Kind[] = ['power', 'diner', 'water', 'quarters', 'lift']
const resources: Resource[] = ['power', 'food', 'water', 'credits']
const stats: Stat[] = ['S', 'P', 'E', 'C', 'I', 'A', 'L']
const descriptions: Record<Kind, string> = {
  power: '为设施供电',
  diner: '烹饪食物',
  water: '过滤饮用水',
  quarters: '增加居住容量',
  lift: '连接上下楼层',
  entrance: '连接地表与地下通道',
}
const accents: Record<Kind, string> = {
  power: 'ochre',
  diner: 'rust',
  water: 'aqua',
  quarters: 'plum',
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
function placeName(room: Room): string {
  return `${floor(room.y)} · ${section(room.x)} · ${ROOM_TYPES[room.kind].name}`
}
function asset(name: string): string {
  return `${import.meta.env.BASE_URL}assets/art/${name}.svg`
}
function portrait(resident: Resident): string {
  return `<span class="fp-portrait tone-${resident.look % 6}"><img alt="" src="${asset('person-' + (resident.look % 6))}"></span>`
}
function location(s: State, resident: Resident): string {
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
function confirmBox(title: string, detail: string, action: string, label: string): string {
  return `<section class="fp-confirm"><h3>${icon('alert', 18)}${title}</h3>${hint(detail)}<div class="fp-btns">${button('back', 'close', '取消')}${button(action, 'check', label, 'fp-danger')}</div></section>`
}
function residentRow(s: State, r: Resident, attrs: string, tail = ''): string {
  return `<button class="fp-row fp-person" type="button" ${attrs}>${portrait(r)}<span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${location(s, r)}</small></span><span class="fp-tag">${tail || level(r.level)}</span>${icon('chevron', 14)}</button>`
}
function roomRow(s: State, room: Room, attrs: string): string {
  const current = staff(s, room).length
  return `<button class="fp-row" type="button" ${attrs}><span class="fp-tile ${accents[room.kind]}">${icon(room.kind, 21)}</span><span class="fp-row-text"><strong>${ROOM_TYPES[room.kind].name}</strong><small>${floor(room.y)} · ${section(room.x)} · ${level(room.level)}</small></span><span class="fp-tag">${current}/${workerCap(room)}</span>${icon('chevron', 14)}</button>`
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

export function createPanels(root: HTMLElement, c: Controller) {
  let view: View | null = null
  let id: string | undefined
  let page = ''
  let pendingFile: File | undefined
  let busy = false
  let previousMarkup = ''
  let returnFocus: HTMLElement | null = null
  const template = document.createElement('div')
  root.classList.add('fs-panel-host')
  root.hidden = true
  root.setAttribute('role', 'region')
  root.tabIndex = -1

  function buildPanel(s: State) {
    const cards = buildable
      .map((kind) => {
        const info = ROOM_TYPES[kind]
        const cost = buildCost(s, kind)
        return `<button type="button" class="fp-catalog-row" data-build="${kind}" aria-label="建造${info.name}，${cost}建设券" ${s.resources.credits < cost ? 'disabled' : ''}>
        <span class="fp-thumb ${accents[kind]}"><img src="${asset(kind)}" alt=""></span>
        <span class="fp-row-text"><strong>${info.name}</strong><small>${descriptions[kind]}${info.stat ? ' · ' + info.stat : ''}</small></span>
        <span class="fp-price">${icon('credits', 15)}${cost}</span>${icon('chevron', 13)}</button>`
      })
      .join('')
    return (
      heading('选择设施', `${icon('credits', 15)} 可用 ${Math.floor(s.resources.credits)}`) +
      cards +
      hint('选中设施后，点选地层上的空位施工。相邻同级同类房间会合并，最多三间。')
    )
  }

  function peoplePanel(s: State) {
    const wait = recruitWait(s)
    const cap = populationCap(s)
    const full = s.residents.length >= cap
    const arrivals = full
      ? '居住区已满，扩建后可继续招募。'
      : wait
        ? `下一位抵达还需 ${duration(wait)}。`
        : '有一名新居民在入口等候。'
    const roster = s.residents.map((r) => residentRow(s, r, attr('resident', r.id))).join('')
    return (
      `<div class="fp-arrival"><span class="fp-tile moss">${icon('entrance', 22)}</span><div><strong>入口接待</strong><small>${arrivals}</small></div>${button('recruit', 'plus', '招募', 'fp-small', full || wait > 0)}</div>` +
      heading('全体居民', `${s.residents.length} / ${cap} 人`) +
      roster
    )
  }

  function logPanel(s: State) {
    const tabs = `<div class="fp-tabs"><button type="button" data-action="journal" aria-pressed="${page !== 'rates'}">事件记录</button><button type="button" data-action="rates" aria-pressed="${page === 'rates'}">资源收支</button></div>`
    if (page === 'rates') {
      const costs = consumption(s),
        caps = capacity(s),
        levels = reserves(s, costs)
      return (
        tabs +
        heading('当前库存', '每分钟') +
        resources
          .map((key) => {
            const producing = s.rooms.filter(
              (r) =>
                ROOM_TYPES[r.kind].resource === key &&
                Number.isFinite(roomSeconds(s, r)) &&
                !s.incidents.some((e) => e.roomId === r.id) &&
                staff(s, r).length &&
                isPowered(s, r)
            )
            const potential = producing.reduce((n, r) => n + (output(r) / roomSeconds(s, r)) * 60, 0)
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

  function roomPanel(s: State, room: Room) {
    const info = ROOM_TYPES[room.kind]
    const crew = staff(s, room),
      max = workerCap(room)
    if (page === 'demolish') {
      return confirmBox(
        `拆除${info.name}？`,
        '将拆除整间设施，原有工作人员返回待分配状态。连通性及居住容量会在施工前核查。',
        'confirm-demolish',
        '确认拆除'
      )
    }
    if (page === 'assign') {
      const stat = info.stat
      const available = s.residents
        .filter((r) => r.roomId !== room.id)
        .sort((a, b) => (stat ? b.stats[stat] - a.stats[stat] : 0))
      return (
        button('back', 'arrow', '返回房间', 'fp-back') +
        heading('调入居民', stat ? `${STAT_NAMES[stat]}优先` : '') +
        (available.length
          ? available
              .map((r) =>
                residentRow(s, r, attr('assign-person', r.id), stat ? `${stat} · ${r.stats[stat]}` : '')
              )
              .join('')
          : hint('其他房间暂无可调入的居民。'))
      )
    }
    const incident = s.incidents.find((e) => e.roomId === room.id)
    const ready = room.progress >= 1
    const wait = roomSeconds(s, room)
    const operating = isPowered(s, room) && !incident && crew.length > 0
    const production = info.resource
      ? `<section>${heading('生产批次', roomStatus(s, room))}${meter(RESOURCE_NAMES[info.resource] + ' +' + output(room), room.progress, 1, ready ? '待收取' : operating ? duration((1 - room.progress) * wait) : '已暂停')}
          ${hint(`完整周期 ${duration(wait)} · 岗位属性 ${info.stat} ${STAT_NAMES[info.stat!]}`)}
          <div class="fp-btns">${button('collect', 'download', '收取资源', 'fp-primary', !ready || !!incident)}
          ${button('rush', 'power', `加速 · ${Math.round(rushRisk(s, room) * 100)}% 风险`, '', ready || s.incidents.length > 0 || !crew.length || !isPowered(s, room))}</div></section>`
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
            crew.length >= max
          )
        : ''
    const nextRoom = { ...room, level: room.level + 1 }
    const upgradeGain = info.resource
      ? `升级后每批 ${output(nextRoom)} ${RESOURCE_NAMES[info.resource]}`
      : `升级后总床位 ${populationCap({ ...s, rooms: s.rooms.map((r) => (r === room ? nextRoom : r)) })}`
    const upgrade =
      room.level < info.maxLevel
        ? button(
            'upgrade',
            'plus',
            `升级 · ${upgradeCost(room)} 建设券`,
            '',
            !!incident || s.resources.credits < upgradeCost(room)
          )
        : ''
    return (
      `<div class="fp-room-art ${accents[room.kind]}"><img src="${asset(room.kind)}" alt=""><span>${floor(room.y)} · ${room.size} 联</span></div>
      <div class="fp-room-title"><strong>${info.name}</strong><span class="fp-tag">${level(room.level)}</span>${button('focus', 'target', '定位', 'fp-focus')}</div>` +
      (incident ? `<div class="fp-alert">${icon('alert', 17)} 火情处理中，可调入居民支援。</div>` : '') +
      production +
      assignments +
      (room.kind !== 'entrance'
        ? heading('设施管理', room.level < info.maxLevel ? upgradeGain : '') +
          `<div class="fp-btns">${upgrade}${button('demolish', 'minus', '拆除', 'fp-muted', !!incident)}</div>`
        : '')
    )
  }

  function residentPanel(s: State, r: Resident) {
    if (page === 'assign') {
      const choices = s.rooms.filter(
        (room) => room.id !== r.roomId && workerCap(room) > staff(s, room).length
      )
      return (
        button('back', 'arrow', '返回档案', 'fp-back') +
        heading('选择房间', esc(r.name)) +
        choices.map((room) => roomRow(s, room, attr('assign-room', room.id))).join('') +
        (choices.length ? '' : hint('目前各处人手已满，扩建或调动居民可腾出位置。')) +
        (r.roomId
          ? `<button type="button" class="fp-btn fp-wide" data-assign-room="">${icon('minus', 17)} 解除分配</button>`
          : '')
      )
    }
    const assigned = s.rooms.find((room) => room.id === r.roomId)
    return (
      `<div class="fp-bio">${portrait(r)}<div><span class="fp-tag">${level(r.level)}</span><h3>${esc(r.name)}</h3><small>${location(s, r)}</small></div>${button('all-people', 'people', '名册', 'fp-focus')}</div>
      <div class="fp-vitals">${meter('生命', r.hp, maxHP(r), `${Math.ceil(r.hp)} / ${maxHP(r)}`)}
      ${meter('幸福度', r.happiness, 100, Math.round(r.happiness) + '%')}
      ${meter('成长经验', r.xp, xpNeeded(r), `${Math.floor(r.xp)} / ${xpNeeded(r)}`)}</div>` +
      heading('七维属性') +
      `<div class="fp-stats">${stats.map((stat) => `<div><b>${stat}</b><small>${STAT_NAMES[stat]}</small><strong>${r.stats[stat]}</strong></div>`).join('')}</div>` +
      heading('工作分配') +
      (assigned ? roomRow(s, assigned, attr('room', assigned.id)) : hint('该居民可前往任一有空位的房间。')) +
      button('assign-picker', 'people', assigned ? '调动或解除分配' : '分配工作', 'fp-wide fp-primary')
    )
  }

  function settingsPanel() {
    if (page === 'reset')
      return confirmBox(
        '重新开始游戏？',
        '现有进度将由新的前哨覆盖。需要保留本次经营记录时，请先导出存档。',
        'confirm-reset',
        '确认重新开始'
      )
    if (page === 'import' && pendingFile)
      return confirmBox(
        '导入存档？',
        `确认使用「${esc(pendingFile.name)}」替换当前进度？文件通过校验后才会载入。`,
        'confirm-import',
        '确认导入'
      )
    if (page === 'guide') {
      return (
        button('back', 'arrow', '返回设置', 'fp-back') +
        heading('操作手册') +
        `<dl class="fp-manual"><dt>观察地层</dt><dd>单指拖动平移，双指捏合缩放。点选房间或居民查看详情。</dd>
        <dt>安排工作</dt><dd>长按居民后拖至目标房间，也可在名册内分配。力量、敏捷、感知分别有助于发电、供餐和净水。</dd>
        <dt>领取产出</dt><dd>点击房间的资源标记收取一批物资。连续加速会提高事故风险。</dd>
        <dt>沿电梯扩建</dt><dd>电梯连接楼层。相邻的同类同级房间可以合并至三间，居住区提供招募名额。</dd>
        <dt>应对火灾</dt><dd>失火房间暂停生产。调入居民灭火，留意生命值，及时轮换人手。</dd></dl>` +
        button('replay-guide', 'log', '重新开启新手引导', 'fp-wide')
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
    const s = c.state()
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
    previousMarkup = markup
    template.innerHTML = markup
    patchChildren(root, template)
  }

  function resetScroll() {
    root.querySelector('.fp-scroll')?.scrollTo(0, 0)
  }
  function setPage(next: string) {
    page = next
    refresh()
    resetScroll()
  }
  function open(next: View, target?: string) {
    if (root.hidden)
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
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
    view = null
    root.hidden = true
    root.removeAttribute('data-view')
    pendingFile = undefined
    if (returnFocus && !root.contains(returnFocus)) returnFocus.focus({ preventScroll: true })
    returnFocus = null
  }

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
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
    const el = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button') : null
    if (!el || !root.contains(el) || el.disabled || !view) return
    const d = el.dataset
    if (d.build) {
      c.place(d.build as Kind)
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
    if (id && (d.assignRoom !== undefined || d.assignPerson)) {
      const targetId = id
      const result = d.assignPerson
        ? await c.act({ type: 'assign', residentId: d.assignPerson, roomId: id })
        : await c.act({ type: 'assign', residentId: id, roomId: d.assignRoom || null })
      if (result.ok && id === targetId && view) setPage('')
      return
    }
    const action = d.action
    switch (action) {
      case 'close':
        c.close()
        break
      case 'back':
        pendingFile = undefined
        setPage('')
        break
      case 'all-people':
        c.open('people')
        break
      case 'focus':
        if (id) {
          c.focus(id)
          c.close()
        }
        break
      case 'assign-picker':
        setPage('assign')
        break
      case 'journal':
        setPage('')
        break
      case 'rates':
      case 'guide':
      case 'demolish':
      case 'reset':
        setPage(action)
        break
      case 'replay-guide':
        if ((await c.act({ type: 'guide', step: 0 })).ok && view === 'settings') c.close()
        break
      case 'recruit':
        await c.act({ type: 'recruit' })
        break
      case 'collect':
      case 'rush':
      case 'upgrade':
      case 'confirm-demolish': {
        if (!id) break
        const type = action === 'confirm-demolish' ? 'demolish' : action
        const targetId = id
        const result = await c.act({ type, roomId: id })
        if (id !== targetId || !view) break
        if (result.ok && type === 'demolish') c.close()
        else if (action === 'confirm-demolish') setPage('')
        break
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

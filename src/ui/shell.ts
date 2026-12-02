import { hasDefense, raidAlert } from './defense'
import type { Controller, Resource, State, View } from '../core/types'
import { recruitWait } from '../systems/metrics'
import { RESOURCE_NAMES } from '../config/balance'
import {
  dispatchAction,
  placeRoomKind,
  queryBuildingUnlock,
  queryCapacity,
  queryPopulationStatus,
  queryReserves,
  readState,
  roomSpec,
  type GrowthViewAdapter,
  type PresentationController,
  type PresentationKind,
} from './growth-view'
import { icon } from './icons'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const keys: Resource[] = ['power', 'food', 'water', 'credits']
const colors = ['#f4c366', '#ef9e76', '#84cfd3', '#d9ca88']
const guideSteps = ['点按发电站的闪电，收取电力', '调动一名居民到新岗位', '建造一间设施，扩展前哨']

export function createShell(c: Controller | PresentationController, adapter?: GrowthViewAdapter) {
  const guide = $('#guide')
  const placement = $('#placement')
  let kind: PresentationKind | null = null
  let selected: View | 'home' = 'home'
  let timer = 0
  let alarm: string | undefined
  let recruiting = false
  const recruit = document.createElement('button')
  recruit.type = 'button'
  recruit.id = 'home-recruit'
  $('#station').append(recruit)
  function refreshRecruit() {
    const s = readState(c)
    recruit.hidden = selected !== 'home' || !!kind || recruitWait(s as State) > 0
    const pop = queryPopulationStatus(s, adapter)
    const full = pop.count >= pop.capacity
    recruit.textContent = full ? '1 人待招募 · 床位已满' : '招募 1 人'
    recruit.disabled = recruiting || full
  }
  recruit.onclick = async () => {
    if (recruiting || recruit.disabled || recruit.hidden) return
    recruiting = true
    recruit.disabled = true
    try {
      await dispatchAction(c, { type: 'recruit' })
    } finally {
      recruiting = false
      refreshRecruit()
    }
  }
  $('.gear').innerHTML = icon('settings')
  $('#camera').innerHTML = [
    ['minus', '缩小'],
    ['target', '视角归位'],
    ['plus', '放大'],
  ]
    .map(
      ([key, label]) =>
        `<button data-camera="${key}" aria-label="${label}" title="${label}">${icon(key, 19)}</button>`
    )
    .join('')
  $('#actions').innerHTML = [
    ['home', 'overview', '总览'],
    ['build', 'build', '建造'],
    ['people', 'people', '居民'],
    ['storage', 'storageRoom', '仓库'],
    ['log', 'log', '日志'],
  ]
    .map(
      ([view, glyph, label]) =>
        `<button data-view="${view}">${icon(glyph, 21)}<span>${label}</span>${view === 'people' ? '<small class="crew-count"></small>' : ''}</button>`
    )
    .join('')
  $('#reserves').innerHTML = keys
    .map(
      (key, i) =>
        `<button class="resource" data-resource="${key}" aria-label="查看${RESOURCE_NAMES[key]}收支" style="--res-color:${colors[i]}"><div class="res-icon">${icon(key, 26)}</div><div class="res-name">${RESOURCE_NAMES[key]}</div><div><b class="res-value"></b><span class="res-max"></span></div><div class="res-meter"><i></i></div></button>`
    )
    .join('')
  $('#reserves').onclick = (e) => {
    if ((e.target as Element).closest('[data-resource]')) c.open('log', 'rates')
  }
  $('#welfare').innerHTML = icon('smile', 25) + '<span><small>幸福度</small><strong></strong></span>'
  guide.innerHTML = `<button class="guide-main">${icon('flag', 20)}<small></small><strong></strong></button><button class="guide-skip" title="跳过新手引导" aria-label="跳过新手引导">${icon('close', 15)}</button>`
  placement.innerHTML = `<span></span><button aria-label="取消建造">${icon('close', 17)}</button>`
  placement.querySelector('button')!.onclick = () => placeRoomKind(c, null)
  document.querySelectorAll<HTMLButtonElement>('#hud [data-view], #dock [data-view]').forEach((btn) => {
    btn.onclick = () => {
      const view = btn.dataset.view as View | 'home'
      if (view === 'home') {
        placeRoomKind(c, null)
        c.close()
        c.home()
      } else if (selected === view) c.close()
      else c.open(view)
    }
  })
  $('#camera').onclick = (e) => {
    const key = (e.target as Element).closest('button')?.dataset.camera
    if (key === 'target') c.home()
    else if (key) c.zoom(key === 'plus' ? 1.22 : 1 / 1.22)
  }
  $('.guide-skip').onclick = () => dispatchAction(c, { type: 'guide', step: 99 })
  $('.guide-main').onclick = () => {
    const state = readState(c)
    if (alarm) {
      c.focus(alarm)
      c.open('room', alarm)
      return
    }
    if (state.tutorial === 0) {
      const first = state.rooms.find((r) => r.kind === 'power')
      if (first) {
        c.focus(first.id)
        c.open('room', first.id)
      }
    } else c.open(state.tutorial === 1 ? 'people' : 'build')
  }

  function markView(view: View | 'home') {
    selected = view
    refreshRecruit()
    document.body.dataset.panelOpen = String(view !== 'home')
    document.querySelectorAll<HTMLButtonElement>('#actions button').forEach((b) => {
      const current = b.dataset.view === view || (b.dataset.view === 'people' && view === 'resident')
      b.dataset.active = String(current)
      b.setAttribute('aria-pressed', String(current))
    })
  }
  function refresh() {
    const s = readState(c),
      caps = queryCapacity(s),
      minimum = queryReserves(s)
    keys.forEach((key) => {
      const el = $(`[data-resource="${key}"]`)
      el.querySelector('.res-value')!.textContent = Math.floor(s.resources[key]).toLocaleString('zh-CN')
      el.querySelector('.res-max')!.textContent = key === 'credits' ? '' : ' / ' + caps[key]
      el.dataset.low = String(s.resources[key] < minimum[key])
      el.style.setProperty('--minimum', Math.min(0.99, minimum[key] / caps[key]) * 100 + '%')
      el.style.setProperty('--fill', key === 'credits' ? '100%' : (100 * s.resources[key]) / caps[key] + '%')
    })
    $('#welfare strong').textContent =
      Math.round(s.residents.reduce((total, p) => total + p.happiness, 0) / Math.max(1, s.residents.length)) +
      '%'
    $('#station strong').textContent =
      '第 ' + String(1 + Math.floor((s.lastTick - s.started) / 86400000)).padStart(2, '0') + ' 天'
    const pop = queryPopulationStatus(s, adapter)
    $('.crew-count').textContent = pop.count + '/' + pop.capacity
    $('#actions [data-view=storage]').hidden = s.version < 4 || !!adapter?.gear || !queryBuildingUnlock(s, 'storageRoom', adapter)?.unlocked
    refreshRecruit()
    const external = hasDefense(s) ? raidAlert(s) : null
    if (external && ((s.raid && s.raid.phase !== 'resolved') || !s.incidents.length)) {
      alarm = external.roomId
      guide.dataset.alarm = 'true'
      $('.guide-skip').hidden = true
      guide.hidden = !!kind
      guide.querySelector('small')!.textContent = external.title
      guide.querySelector('strong')!.textContent = external.detail
      return
    }
    const event = s.incidents[0]
    const room = s.rooms.find(r => r.id === event?.roomId)
    alarm = room?.id
    guide.dataset.alarm = String(!!room)
    $('.guide-skip').hidden = !!room
    guide.hidden = !!kind || (!room && !guideSteps[s.tutorial])
    if (room) {
      const infestation = event?.type === 'infestation'
      guide.querySelector('small')!.textContent = (infestation ? '入侵警报　B' : '火情警报　B') + String(room.y + 1).padStart(2, '0')
      guide.querySelector('strong')!.textContent = roomSpec(room.kind).name + (infestation ? '交战中 · 前往增援' : '失火 · 前往支援')
    } else if (!guide.hidden) {
      guide.querySelector('small')!.textContent =
        '值班指引　' + String(s.tutorial + 1).padStart(2, '0') + ' / 03'
      guide.querySelector('strong')!.textContent = guideSteps[s.tutorial]
    }
  }
  function place(value: PresentationKind | null) {
    kind = value
    placement.hidden = !value
    if (value) placement.querySelector('span')!.textContent = roomSpec(value).name + ' · 点选施工位置'
    refresh()
  }
  function toast(message: string) {
    const el = $('#toast')
    clearTimeout(timer)
    el.textContent = message
    if (!message) {
      el.classList.remove('show')
      return
    }
    el.classList.add('show')
    timer = window.setTimeout(() => el.classList.remove('show'), 3200)
  }
  markView('home')
  refresh()
  return { refresh, toast, place, markView }
}

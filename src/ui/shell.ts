import type { Controller, Kind, Resource, View } from '../core/types'
import { RESOURCE_NAMES, ROOM_TYPES } from '../config/balance'
import { capacity } from '../systems/game'
import { icon } from './icons'

const $ = <T extends HTMLElement = HTMLElement>(selector:string) => document.querySelector<T>(selector)!
const keys:Resource[] = ['power','food','water','credits']
const colors = ['#f4c366','#ef9e76','#84cfd3','#d9ca88']
const guideSteps = ['点按发电站的闪电，收取电力','调动一名居民到新岗位','建造一间设施，扩展前哨']

export function createShell(c:Controller) {
  const guide = $('#guide')
  const placement = $('#placement')
  let kind: Kind|null = null
  let selected:View|'home' = 'home'
  let timer = 0
  $('.gear').innerHTML = icon('settings')
  $('#camera').innerHTML = [['minus','缩小'],['target','视角归位'],['plus','放大']].map(([key,label]) =>
    `<button data-camera="${key}" aria-label="${label}" title="${label}">${icon(key,19)}</button>`).join('')
  $('#actions').innerHTML = [['home','overview','总览'],['build','build','建造'],['people','people','居民'],['log','log','日志']].map(([view,glyph,label]) =>
    `<button data-view="${view}">${icon(glyph,21)}<span>${label}</span></button>`).join('')
  $('#reserves').innerHTML = keys.map((key,i) =>
    `<div class="resource" data-resource="${key}" style="--res-color:${colors[i]}"><div class="res-icon">${icon(key,26)}</div><div class="res-name">${RESOURCE_NAMES[key]}</div><div><b class="res-value"></b><span class="res-max"></span></div><div class="res-meter"><i></i></div></div>`).join('')
  $('#welfare').innerHTML = icon('smile',25)+'<span><small>幸福度</small><strong></strong></span>'
  guide.innerHTML = `<button class="guide-main">${icon('flag',20)}<small></small><strong></strong></button><button class="guide-skip" title="跳过新手引导" aria-label="跳过新手引导">${icon('close',15)}</button>`
  placement.innerHTML = `<span></span><button aria-label="取消建造">${icon('close',17)}</button>`
  placement.querySelector('button')!.onclick = () => c.place(null)
  document.querySelectorAll<HTMLButtonElement>('#hud [data-view], #dock [data-view]').forEach(btn => {
    btn.onclick = () => {
      const view = btn.dataset.view as View|'home'
      if (view === 'home') { c.place(null); c.close(); c.home() }
      else if (selected === view) c.close()
      else c.open(view)
    }
  })
  $('#camera').onclick = e => {
    const key = (e.target as Element).closest('button')?.dataset.camera
    if (key==='target') c.home()
    else if (key) c.zoom(key==='plus'?1.22:1/1.22)
  }
  $('.guide-skip').onclick = () => c.act({type:'guide',step:99})
  $('.guide-main').onclick = () => {
    const state = c.state()
    if (state.tutorial === 0) {
      const first = state.rooms.find(r=>r.kind==='power')
      if(first){c.focus(first.id); c.open('room',first.id)}
    } else c.open(state.tutorial === 1 ? 'people':'build')
  }

  function markView(view:View|'home') {
    selected = view
    document.body.dataset.panelOpen = String(view !== 'home')
    document.querySelectorAll<HTMLButtonElement>('#actions button').forEach(b => {
      const current = b.dataset.view === view || (b.dataset.view==='people' && view==='resident')
      b.dataset.active = String(current)
      b.setAttribute('aria-pressed',String(current))
    })
  }
  function refresh() {
    const s = c.state(), caps = capacity(s)
    keys.forEach(key => {
      const el = $(`[data-resource="${key}"]`)
      el.querySelector('.res-value')!.textContent = Math.floor(s.resources[key]).toLocaleString('zh-CN')
      el.querySelector('.res-max')!.textContent = key==='credits'?'':' / '+caps[key]
      el.style.setProperty('--fill',key==='credits'?'100%':(100*s.resources[key]/caps[key])+'%')
    })
    $('#welfare strong').textContent = Math.round(s.residents.reduce((total,p)=>total+p.happiness,0)/Math.max(1,s.residents.length))+'%'
    $('#station strong').textContent = '第 '+String(1+Math.floor((s.lastTick-s.started)/86400000)).padStart(2,'0')+' 天'
    guide.hidden = !!kind || !guideSteps[s.tutorial]
    if(!guide.hidden){
      guide.querySelector('small')!.textContent = '值班指引　'+String(s.tutorial+1).padStart(2,'0')+' / 03'
      guide.querySelector('strong')!.textContent = guideSteps[s.tutorial]
    }
  }
  function place(value:Kind|null) {
    kind = value
    placement.hidden = !value
    if(value) placement.querySelector('span')!.textContent = ROOM_TYPES[value].name+' · 点选施工位置'
    refresh()
  }
  function toast(message:string) {
    if(!message)return
    const el = $('#toast')
    el.textContent = message
    el.classList.add('show')
    clearTimeout(timer)
    timer = window.setTimeout(()=>el.classList.remove('show'),3200)
  }
  markView('home')
  refresh()
  return {refresh,toast,place,markView}
}

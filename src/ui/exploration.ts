import type { Expedition, State } from '../core/types'
import { ENEMY_TYPES, EXPLORATION, ITEM_TYPES } from '../config/balance'
import { dispatchQuote, expeditionList, expeditionStatus } from '../systems/game'
import { esc } from './html'
import type { PresentationState } from './growth-view'

export const tripLabels: Record<Expedition['phase'], string> = {
  exploring: '探索中', encounter: '遭遇', combat: '外勤交战', returning: '返程中', dead: '外勤阵亡', arrived: '已抵达入口',
}

export function hasExploration(s: PresentationState): s is State {
  return s.version >= 7 && Array.isArray(s.expeditions)
}

function timeLeft(seconds: number) {
  return seconds >= 3600 ? Math.ceil(seconds / 360) / 10 + ' 小时' :
    seconds >= 60 ? Math.ceil(seconds / 60) + ' 分钟' : seconds + ' 秒'
}

export function expeditionBoard(s: State) {
  const list = expeditionList(s)
  const rows = list.map(t => `<button type="button" class="fp-row" data-resident="${esc(t.residentId)}"><strong>${esc(t.name)}</strong><span class="fp-tag">${tripLabels[t.phase]}</span></button>`).join('')
  return `<section data-expedition-board><div class="fp-subhead"><h3>废土外勤</h3><span>${list.length} / ${EXPLORATION.maxConcurrent} 人</span></div>
    ${rows}<button type="button" class="fp-btn" data-action="all-people">从名册选择居民</button></section>`
}

export function residentExpedition(s: State, personId: string, duration: number, kits: number, busy: boolean) {
  const current = s.expeditions.find(t => t.residentId === personId)
  const t = current ? expeditionStatus(s, current.id) : null
  if (!t) {
    const quote = dispatchQuote(s, personId, duration, kits)
    const choice = EXPLORATION.durations.map(d => `<option value="${d}" ${duration === d ? 'selected' : ''}>${d / 3600} 小时</option>`).join('')
    const supplies = Array.from({ length: quote.maxKits + 1 }, (_, n) => `<option value="${n}" ${kits === n ? 'selected' : ''}>${n} 包</option>`).join('')
    return `<section class="fp-expedition" data-expedition-order><div class="fp-subhead"><h3>废土派遣</h3><span>整备费 ${quote.cost} 建设券</span></div>
      <div class="fp-btns"><label>探索时长 <select data-trip-duration ${busy ? 'disabled' : ''}>${choice}</select></label>
      <label>携带医疗包 <select data-trip-kits ${busy ? 'disabled' : ''}>${supplies}</select></label></div>
      ${quote.reason ? `<p class="fp-hint">${esc(quote.reason)}</p>` : ''}
      <button type="button" class="fp-btn fp-primary" data-action="dispatch-expedition" ${busy || quote.reason ? 'disabled' : ''}>派往废土</button></section>`
  }
  const equipment = t.loot.map(kind => ITEM_TYPES[kind].name).join('、')
  const log = t.log.slice().sort((a, b) => b.time - a.time).map(entry =>
    `<li><time>${new Date(entry.time).toLocaleTimeString('zh-CN', {hour:'2-digit',minute:'2-digit'})}</time> ${esc(entry.text)}</li>`).join('')
  const etaLabel = t.phase === 'returning' ? '距抵达' : t.phase === 'dead' ? '接回耗时' : '现在召回需'
  const enemy = t.enemy ? `<p>${ENEMY_TYPES[t.enemy.kind].name} · 生命 ${t.enemy.hp}</p>` : ''
  const action = t.phase === 'dead' ? ['recoverExpedition','接回阵亡居民'] : t.phase === 'arrived' ? ['claimExpedition','办理归队与入库'] :
    t.phase === 'returning' ? null : ['recallExpedition','立即召回']
  return `<section class="fp-expedition" data-expedition="${esc(t.id)}"><div class="fp-subhead"><h3>外勤记录</h3><span>${tripLabels[t.phase]}</span></div>
    <p>生命 ${Math.ceil(t.hp)} / ${t.maxHP} · 随行医疗包 ${t.kits}</p>
    <p>已探索 ${timeLeft(t.elapsedSeconds)}${t.etaSeconds > 0 ? ' · ' + etaLabel + ' ' + timeLeft(t.etaSeconds) : ''}</p>
    ${enemy}<p>携回 ${t.credits} 建设券${equipment ? ' · ' + esc(equipment) : ''}</p>
    ${action ? `<button type="button" class="fp-btn fp-primary" data-trip-command="${action[0]}" data-trip-id="${esc(t.id)}" ${busy ? 'disabled' : ''}>${action[1]}</button>` : ''}
    ${log ? `<ul class="fp-trip-log">${log}</ul>` : ''}</section>`
}

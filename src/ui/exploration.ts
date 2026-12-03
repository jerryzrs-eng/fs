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

export function residentExpedition(s: State, personId: string, duration: number, kits: number, busy: boolean, recallId: string | null) {
  const current = s.expeditions.find(t => t.residentId === personId)
  const t = current ? expeditionStatus(s, current.id) : null
  if (!t) {
    const quote = dispatchQuote(s, personId, duration, kits)
    const outfit = quote.equipment?.outfit, weapon = quote.equipment?.weapon
    const warning = quote.post?.production && quote.post.workers === 1
      ? quote.post.name + '只有这一名工人。离岗将暂停生产，返所后需重新安排岗位。'
      : quote.post?.training ? '离岗会清除本轮尚未领取的训练进度。' : ''
    const choice = EXPLORATION.durations.map(d => `<option value="${d}" ${duration === d ? 'selected' : ''}>${d / 3600} 小时</option>`).join('')
    const supplies = Array.from({ length: quote.maxKits + 1 }, (_, n) => `<option value="${n}" ${kits === n ? 'selected' : ''}>${n} 包</option>`).join('')
    return `<section class="fp-expedition" data-expedition-order><div class="fp-subhead"><h3>废土派遣</h3><span>整备费 ${quote.cost} 建设券</span></div>
      <p>武器 ${weapon ? ITEM_TYPES[weapon.kind].name : '徒手'} · 伤害 ${quote.damage?.min}–${quote.damage?.max} · 服装 ${outfit ? ITEM_TYPES[outfit.kind].name : '无'}</p>
      ${warning ? `<p class="fp-hint" data-trip-post>${esc(warning)}</p>` : ''}
      <div class="fp-btns"><label>探索时长 <select data-trip-duration ${busy ? 'disabled' : ''}>${choice}</select></label>
      <label>携带医疗包 <select data-trip-kits ${busy ? 'disabled' : ''}>${supplies}</select></label></div>
      <p>出发后基地剩余 ${Math.max(0, quote.homeKits - kits)} 包药 · 到期折返约 ${timeLeft(Math.ceil(duration * EXPLORATION.returnFraction))}</p>
      ${quote.reason ? `<p class="fp-hint">${esc(quote.reason)}</p>` : ''}
      <button type="button" class="fp-btn fp-primary" data-action="dispatch-expedition" ${busy || quote.reason ? 'disabled' : ''}>派往废土</button></section>`
  }
  const equipment = t.loot.map(kind => ITEM_TYPES[kind].name).join('、')
  const log = t.log.slice().sort((a, b) => b.time - a.time).map(entry =>
    `<li><time>${new Date(entry.time).toLocaleTimeString('zh-CN', {hour:'2-digit',minute:'2-digit'})}</time> ${esc(entry.text)}</li>`).join('')
  const etaLabel = t.phase === 'returning' ? '距抵达' : t.phase === 'dead' ? '接回耗时' : '现在召回需'
  const enemy = t.enemy ? `<p>${ENEMY_TYPES[t.enemy.kind].name} · 生命 ${t.enemy.hp}</p>` : ''
  const intake = t.intake
  const canRecall = ['exploring', 'encounter', 'combat'].includes(t.phase)
  const recall = canRecall && (recallId === t.id
    ? `<div class="fp-hint" data-recall-confirm>召回后结束本趟搜刮，预计 ${timeLeft(t.etaSeconds)} 后抵达。
       <div class="fp-btns"><button class="fp-btn" data-cancel-recall>继续探索</button>
       <button class="fp-btn fp-primary" data-trip-command="recallExpedition" data-trip-id="${esc(t.id)}" ${busy ? 'disabled' : ''}>确认召回</button></div></div>`
    : `<button class="fp-btn" data-request-recall="${esc(t.id)}" ${busy ? 'disabled' : ''}>召回居民</button>`)
  const action = t.phase === 'dead' ? ['recoverExpedition','接回阵亡居民'] : t.phase === 'arrived' ? ['claimExpedition','办理归队与入库'] :
    null
  return `<section class="fp-expedition" data-expedition="${esc(t.id)}"><div class="fp-subhead"><h3>外勤记录</h3><span>${tripLabels[t.phase]}</span></div>
    <p>生命 ${Math.ceil(t.hp)} / ${t.maxHP} · 随行医疗包 ${t.kits}</p>
    <p>已探索 ${timeLeft(t.elapsedSeconds)}${t.etaSeconds > 0 ? ' · ' + etaLabel + ' ' + timeLeft(t.etaSeconds) : ''}</p>
    ${enemy}<p>携回 ${t.credits} 建设券${equipment ? ' · ' + esc(equipment) : ''}</p>
    ${t.phase === 'dead' ? '<p class="fp-hint">拾获物已遗失。接回可带回原装备及余药，抵达后在居民档案中办理复活。</p>' : ''}
    ${intake?.partial ? `<p class="fp-hint" data-trip-intake>可入库 ${intake.credits} 券、${intake.kits} 包药、${intake.items} 件装备。其余保存在行囊中，腾出容量后可再领。</p>` : ''}
    ${recall || ''}
    ${action ? `<button type="button" class="fp-btn fp-primary" data-trip-command="${action[0]}" data-trip-id="${esc(t.id)}" ${busy || intake?.blocked ? 'disabled' : ''}>${action[1]}</button>` : ''}
    ${log ? `<ul class="fp-trip-log">${log}</ul>` : ''}</section>`
}

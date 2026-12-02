import type { State } from '../core/types'
import { ITEM_TYPES, ROOM_TYPES, RAID } from '../config/balance'
import { entranceStatus, entranceUpgradeQuote } from '../systems/game'
import { gateDefenseStatus } from '../systems/raids'
import { maxHP, staff, workerCap } from '../systems/metrics'
import type { PresentationState } from './growth-view'
import { esc } from './html'

export const phaseLabels = {
  warning: '外袭预警', breaching: '敌群攻门', combat: '房内交战', moving: '敌群转移', resolved: '外袭结束',
} as const

export function hasDefense(s: PresentationState): s is State {
  return s.version >= 6 && Array.isArray(s.raidRewards)
}

/** Route the home alert to the actual raid, or to the gate for unclaimed spoils. */
export function raidAlert(s: State) {
  const entrance = s.rooms.find(r => r.kind === 'entrance')!
  const raid = s.raid
  if (!raid || raid.phase === 'resolved') {
    return s.raidRewards.length ? { roomId: entrance.id, title: '外袭战果', detail: '前往入口领取' } : null
  }
  const room = s.rooms.find(r => r.id === raid.roomId) ?? entrance
  let detail = ROOM_TYPES[room.kind].name
  if (raid.phase === 'warning') detail = `还有 ${raid.remaining} 秒 · 调整驻守`
  if (raid.phase === 'breaching') detail = `门体 ${raid.gateHp} / ${raid.gateMaxHp}`
  if (raid.phase === 'moving') {
    const target = s.rooms.find(r => r.id === raid.targetId)
    if (target) detail = '前往 ' + ROOM_TYPES[target.kind].name
  }
  return { roomId: room.id, title: phaseLabels[raid.phase], detail }
}

export function entrancePanel(s: State, pending: boolean) {
  const garrison = entranceStatus(s)
  const quote = entranceUpgradeQuote(s)
  const gate = gateDefenseStatus(s)
  const arrivals = garrison.waitingArrivalIds.map(id => {
    const person = s.residents.find(p => p.id === id)!
    return `<button type="button" class="fp-btn" data-resident="${esc(id)}">${esc(person.name)}</button>`
  }).join('')
  const rewards = gate.rewards.map(reward => {
    const loot = reward.item ? ' · ' + ITEM_TYPES[reward.item].name : ''
    return `<button type="button" class="fp-btn fp-primary" data-claim-raid="${esc(reward.raidId)}" ${pending ? 'disabled' : ''}>领取战果 · ${reward.credits} 建设券${esc(loot)}</button>`
  }).join('')
  const next = quote.nextLevel === null ? '<span class="fp-tag">最高等级</span>' :
    `<p class="fp-hint">升至 Lv.${quote.nextLevel} · 驻守 ${quote.nextCapacity} 人 · 耐久 ${quote.nextHp}</p>
    <button class="fp-btn" type="button" data-gate-upgrade="${quote.level}" ${pending || !quote.canUpgrade ? 'disabled' : ''}>升级 · ${quote.cost} 建设券</button>
    ${quote.reason ? `<span class="fp-hint">${esc(quote.reason)}</span>` : ''}`
  return `<section data-garrison><div class="fp-subhead"><h3>大门防御</h3><span>耐久 ${gate.hp} / ${gate.maxHp}</span></div>
    <p>正式驻守 ${garrison.guardIds.length} / ${garrison.guardCapacity} 人 · 接待魅力 ${garrison.charisma}</p>
    <p>待分配新人 ${garrison.waitingArrivalIds.length} 人</p>${arrivals}${next}${rewards}</section>`
}

export function raidCombatPanel(s: State, roomId: string, pending: boolean) {
  const raid = gateDefenseStatus(s)
  const room = s.rooms.find(r => r.id === roomId)
  if (!room || raid.phase !== 'combat' || raid.roomId !== room.id) return ''
  const enemies = raid.enemies.map(e => `<div class="sv-defender"><span>${RAID.enemy.name}</span><strong>生命 ${e.hp}</strong></div>`).join('')
  const crew = staff(s, room)
  const defenders = crew.filter(p => raid.defenderIds.includes(p.id)).map(p => `<div class="sv-defender"><button type="button" class="fp-btn" data-resident="${esc(p.id)}">${esc(p.name)} · ${Math.ceil(p.hp)} / ${maxHP(p)}</button><button type="button" class="fp-btn" data-withdraw="${esc(p.id)}" ${pending ? 'disabled' : ''}>撤离</button></div>`).join('')
  return `<section class="sv-battle" data-incident="raid"><div class="sv-alarm"><strong>掠夺者入侵</strong><span>房间停工</span></div>
    ${enemies}${defenders}<button type="button" class="fp-btn fp-primary" data-action="assign-picker" ${pending || crew.length >= workerCap(room) ? 'disabled' : ''}>调入增援</button></section>`
}

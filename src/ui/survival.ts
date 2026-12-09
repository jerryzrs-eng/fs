import { environmentArtURL } from '../presentation/environment-art'
import { ENEMY_TYPES } from '../config/balance'
import type { State } from '../core/types'
import { incidentStatus } from '../systems/combat'
import { careStatus, medicalStorage } from '../systems/medical'
import { emergencyRescueStatus } from '../systems/game'
import { maxHP } from '../systems/metrics'
import { esc } from './html'
import { icon } from './icons'
import type { GrowthViewAdapter, PresentationState } from './growth-view'

export function hasSurvival(s: PresentationState, adapter?: GrowthViewAdapter): s is State {
  return !adapter?.gear && s.version >= 5 && !!s.medical && Array.isArray(s.items)
}

function art(name: string) {
  return `<img src="${environmentArtURL(name)}" alt="">`
}

export function medicalStock(s: State) {
  const { kits, capacity } = medicalStorage(s)
  return `<div class="sv-stock" data-medical-stock>${art('medicalKit')}<span>医疗包库存</span><b>${kits} / ${capacity}</b></div>`
}

export function residentCare(s: State, id: string, pending: boolean) {
  const care = careStatus(s, id)
  if (!care) return ''
  const dead = care.hp === 0
  const aid = dead && care.reviveReason && !s.residents.some(p => p.hp > 0) ? emergencyRescueStatus(s, id) : null
  if (aid && aid.eligible) return `<section class="sv-care" data-care="${esc(id)}"><strong>前哨紧急救援</strong>
    <p>前哨已全灭，床位已满。可用剩余 ${aid.cost} 券救回一人，恢复生产；其余居民按常规费用复活。</p>
    <button type="button" class="fp-btn fp-primary" data-action="emergencyRescue" ${pending ? 'disabled' : ''}>救援这名居民</button></section>`
  const action = dead ? 'revive' : 'heal'
  const reason = dead ? care.reviveReason : care.healReason
  const cost = dead ? `${care.reviveCost} 建设券` : '1 医疗包'
  const resultHP = dead ? care.reviveHP : care.hp + care.healHP
  const detail = (aid && aid.reason) || (reason ?? `恢复至 ${Math.ceil(resultHP)} / ${care.maxHP} 生命`)
  return `<section class="sv-care" data-care="${esc(id)}">${medicalStock(s)}
    <div class="sv-care-action"><span>${esc(detail)}</span><button type="button" class="fp-btn fp-primary" data-action="${action}" data-hp="${care.hp}" ${reason || pending ? 'disabled' : ''}>${icon(dead ? 'heart' : 'medbay', 16)}${dead ? '复活' : '治疗'} · ${cost}</button></div></section>`
}

export function battlePanel(s: State, roomId: string, pending: boolean) {
  const event = incidentStatus(s, roomId)
  if (event?.type !== 'infestation') return ''
  const enemies = event.enemies.map(enemy => {
    const type = ENEMY_TYPES[enemy.kind]
    return `<div class="sv-enemy" data-enemy-id="${esc(enemy.id)}">${art(enemy.kind)}<div><strong>${esc(type.name)}</strong><progress aria-label="${esc(type.name)}生命" value="${enemy.hp}" max="${type.maxHP}"></progress></div><b>${enemy.hp} / ${type.maxHP}</b></div>`
  }).join('')
  const defenders = event.defenderIds.map(id => {
    const p = s.residents.find(person => person.id === id)!
    return `<div class="sv-defender"><button type="button" class="fp-btn" data-resident="${esc(id)}">${esc(p.name)} · ${Math.ceil(p.hp)} / ${maxHP(p)}</button><button type="button" class="fp-btn" data-withdraw="${esc(id)}" aria-label="撤离${esc(p.name)}" ${pending ? 'disabled' : ''}>撤离</button></div>`
  }).join('')
  return `<section class="sv-battle" data-incident="infestation"><div class="sv-alarm">${icon('alert', 18)}<strong>生物入侵</strong><span>房间停工</span></div>
    ${enemies}<div class="fp-subhead"><h3>驻守居民</h3><span>${event.defenderIds.length} 人迎战</span></div>
    ${defenders}<button type="button" class="fp-btn fp-wide fp-primary" data-action="assign-picker" ${pending || !event.supportIds.length ? 'disabled' : ''}>${icon('shield', 16)}${event.supportIds.length ? '调入增援' : '暂无可调入增援'}</button></section>`
}

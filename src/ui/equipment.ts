import { environmentArtURL } from '../presentation/environment-art'
import { isAway } from '../systems/expedition-presence'
import type { EquipmentSlot, Item, ItemKind, State } from '../core/types'
import { ITEM_TYPES, STAT_NAMES } from '../config/balance'
import { equipmentOf, equipItemReason, itemStorage, orderItemReason, transferItemReason, unequipItemReason, weaponDamage } from '../systems/equipment'
import { buildingUnlock } from '../systems/game'
import { esc } from './html'
import { icon } from './icons'
import type { GrowthViewAdapter, PresentationState } from './growth-view'
import './equipment.css'

export type EquipmentPage =
  | { type: 'supply' | 'issued' }
  | { type: 'slot'; residentId: string; slot: EquipmentSlot }
  | { type: 'detail'; itemId: string }
  | { type: 'targets'; itemId: string; fromId: string | null }

export function hasEquipment(s: PresentationState, adapter?: GrowthViewAdapter): s is State {
  return !adapter?.gear && s.version >= 4 && Array.isArray(s.items)
}
export function isItemKind(kind: string | undefined): kind is ItemKind {
  return !!kind && Object.hasOwn(ITEM_TYPES, kind)
}
const qualities = { common: '普通', rare: '稀有', legendary: '传奇' }
const slots = { weapon: '武器', outfit: '服装' }
const kinds = Object.keys(ITEM_TYPES) as ItemKind[]
const slotOrder: EquipmentSlot[] = ['weapon', 'outfit']
function picture(kind: ItemKind) {
  const spec = ITEM_TYPES[kind]
  return `<span class="eq-thumb is-${spec.rarity}"><img src="${import.meta.env.BASE_URL}assets/art/${spec.icon}.svg" alt=""></span>`
}
function properties(kind: ItemKind) {
  const spec = ITEM_TYPES[kind]
  const bonus = Object.entries(spec.bonus).map(([stat, value]) => `${stat} +${value}`)
  if (spec.damage) bonus.unshift(`伤害 ${spec.damage.min}–${spec.damage.max}`)
  return bonus.join(' · ')
}
function row(kind: ItemKind, attributes: string, tail: string, note = '', disabled = false) {
  const spec = ITEM_TYPES[kind]
  return `<button type="button" class="fp-row eq-row" ${attributes} ${disabled ? 'disabled' : ''}>
    ${picture(kind)}<span class="fp-row-text"><strong>${spec.name}</strong>
    <small>${slots[spec.slot]} · ${qualities[spec.rarity]} · ${properties(kind)}</small>
    ${note ? `<small>${esc(note)}</small>` : ''}</span><b class="eq-tail">${esc(tail)}</b></button>`
}
function command(action: string, text: string, blocked = false, primary = false, owner?: string | null) {
  return `<button type="button" data-action="${action}" ${owner === undefined ? '' : `data-owner="${esc(owner ?? '')}"`} class="fp-btn fp-wide ${primary ? 'fp-primary' : ''}" ${blocked ? 'disabled' : ''}>${esc(text)}</button>`
}
function hint(text: string) {
  return `<p class="fp-hint">${esc(text)}</p>`
}
function itemId(item: Item) {
  return `data-item-id="${esc(item.id)}"`
}
function heading(title: string, note = '') {
  return `<div class="fp-subhead"><h3>${esc(title)}</h3><span>${esc(note)}</span></div>`
}

export function inventory(s: State, tab: 'stock' | 'supply' | 'issued', pending: boolean) {
  const { used, capacity } = itemStorage(s)
  const issued = s.items.length - used
  const tabs = [['stock', '在库'], ['issued', '已配发'], ['supply', '订领']] as const
  const head = `<section class="eq-store"><img src="${environmentArtURL('storageRoom')}" alt="">
    <div><small>仓位占用</small><strong><b data-storage-used>${used}</b><span> / <b data-storage-capacity>${capacity}</b></span></strong>
    <progress max="${capacity}" value="${used}" aria-label="仓位占用"></progress></div></section>
    <div class="fp-tabs eq-tabs" role="group" aria-label="装备库存">${tabs.map(([key,label]) =>
      `<button type="button" data-action="${key}" aria-pressed="${key === tab}">${label}</button>`).join('')}</div>`
  const built = s.rooms.some(r => r.kind === 'storageRoom')
  const build = built ? '' : hint('建造装备仓库可扩充仓位，并使用建设券订领装备。') + command('build-storage', '前往建造目录')
  if (tab === 'supply') {
    return head + heading('补给目录', `可用 ${Math.floor(s.resources.credits)} 建设券`) + build +
      kinds.map(kind => {
        const reason = orderItemReason(s, kind)
        const cost = ITEM_TYPES[kind].price
        return row(kind, `data-order-item="${kind}" aria-label="订领${ITEM_TYPES[kind].name}，${cost}建设券"`,
          `${cost} 券`, reason ?? '', pending || !!reason)
      }).join('')
  }
  if (tab === 'issued') {
    return head + heading('配发记录', `${issued} 件`) + (issued ? s.items.filter(i => i.holderId).map(item => {
      const holder = s.residents.find(r => r.id === item.holderId)
      return row(item.kind, itemId(item), holder?.name ?? '', item.id, pending)
    }).join('') : hint('目前没有居民持有装备。'))
  }
  const stock = s.items.filter(i => i.holderId === null)
  return head + heading('在库装备', `剩余 ${capacity - used} 格`) +
    (stock.length ? kinds.map(kind => {
      const group = stock.filter(i => i.kind === kind)
      return group.length ? row(kind, `data-stock-kind="${kind}" ${itemId(group[0])}`, `× ${group.length}`, '', pending) : ''
    }).join('') : hint('库内暂无装备。可查看已配发记录，或从补给目录订领。')) + build
}

export function residentSlots(s: State, residentId: string, pending: boolean) {
  const person = s.residents.find(r => r.id === residentId)
  const equipment = equipmentOf(s, residentId)
  const damage = weaponDamage(s, residentId)
  if (!person || !equipment || !damage) return ''
  const child = person.adultAt !== null
  const dead = person.hp === 0
  const away = isAway(s, person.id)
  const cards = slotOrder.map(slot => {
    const item = equipment[slot]
    const title = item ? ITEM_TYPES[item.kind].name : '空槽'
    return `<button type="button" class="eq-slot" data-slot="${slot}" aria-label="${slots[slot]}槽 · ${title}" ${child || dead || away || pending ? 'disabled' : ''}>
      ${item ? picture(item.kind) : `<span class="eq-empty">${icon(slot === 'weapon' ? 'shield' : 'outfit', 23)}</span>`}
      <span class="eq-slot-body"><small>${slots[slot]}</small><strong>${title}</strong></span>${icon('chevron', 12)}</button>`
  }).join('')
  const note = !equipment.weapon ? '徒手伤害' : '武器伤害'
  let quick = ''
  const gloves = s.items.find(item => item.kind === 'workGloves' && item.holderId === null)
  if (!child && !dead && !equipment.outfit && gloves)
    quick = command('equip', '穿戴工作手套 · S +2', pending)
  else if (!dead && equipment.outfit?.kind === 'workGloves') {
    const reason = unequipItemReason(s, residentId, 'outfit', equipment.outfit.id)
    quick = command('unequip', reason ?? '卸下工作手套', pending || !!reason)
  }
  return heading('随身装备', dead ? '保留至复活' : child ? '成年后可穿戴' : `${note} ${damage.min}–${damage.max}`) +
    `<div class="eq-slots">${cards}</div>` + quick
}

export function equipmentRoster(s: State, residentId: string) {
  const eq = equipmentOf(s, residentId)
  if (!eq) return ''
  return slotOrder.map(slot => eq[slot] ? ITEM_TYPES[eq[slot]!.kind].name : '').filter(Boolean).join(' · ')
}

export function equipmentPage(s: State, route: EquipmentPage, residentId: string | undefined, pending: boolean): string {
  if (route.type === 'supply' || route.type === 'issued') return inventory(s, route.type, pending)
  const back = `<button type="button" class="fp-btn fp-back" data-action="back">${icon('arrow', 16)} 返回</button>`
  if (route.type === 'slot') {
    const stock = s.items.filter(i => i.holderId === null && ITEM_TYPES[i.kind].slot === route.slot)
    return back + heading(`选择${slots[route.slot]}`, `在库 ${stock.length} 件`) +
      (stock.length ? stock.map(i => row(i.kind, itemId(i), i.id)).join('') :
        hint(`库内没有可用的${slots[route.slot]}。`)) +
      (buildingUnlock(s, 'storageRoom')?.unlocked ? command('storage', '查看装备仓库') : '')
  }
  if (route.type !== 'detail' && route.type !== 'targets') return back
  const item = s.items.find(i => i.id === route.itemId)
  if (!item) return back + hint('装备已移出当前前哨。')
  const spec = ITEM_TYPES[item.kind]
  if (route.type === 'targets') {
    return back + heading(route.fromId ? '选择移交对象' : '选择穿戴居民', spec.name) + s.residents.filter(r => r.id !== route.fromId).map(r => {
      const reason = route.fromId ? transferItemReason(s, item.id, route.fromId, r.id) : equipItemReason(s, r.id, item.id)
      return `<button type="button" class="fp-row eq-target" data-item-target="${esc(r.id)}" ${pending || reason ? 'disabled' : ''}>
        <span class="fp-row-text"><strong>${esc(r.name)}</strong><small>${esc(reason ?? `${slots[spec.slot]}槽可用`)}</small></span>
        ${icon(reason ? 'lock' : 'chevron', 16)}</button>`
    }).join('')
  }
  const holder = s.residents.find(r => r.id === item.holderId)
  const local = !holder && s.residents.find(r => r.id === residentId)
  const equipBlocked = local ? equipItemReason(s, local.id, item.id) : null
  const returnBlocked = holder ? unequipItemReason(s, holder.id, spec.slot, item.id) : null
  const siblings = !holder ? s.items.filter(i => i.holderId === null && i.kind === item.kind) : []
  return back + `<article class="eq-detail" data-equipment-detail="${esc(item.id)}">
    ${picture(item.kind)}<div><small>${slots[spec.slot]} · <span class="eq-rarity is-${spec.rarity}">${qualities[spec.rarity]}</span></small>
    <h3>${spec.name}</h3><span>${esc(item.id)}</span></div></article>` +
    `<dl class="eq-facts"><div><dt>状态</dt><dd>${holder ? '已配发 · ' + esc(holder.name) : '在库'}</dd></div>` +
    (spec.damage ? `<div><dt>伤害范围</dt><dd>${spec.damage.min}–${spec.damage.max}</dd></div>` : '') +
    Object.entries(spec.bonus).map(([stat, value]) =>
      `<div><dt>${stat} · ${STAT_NAMES[stat as keyof typeof STAT_NAMES]}</dt><dd>+${value}</dd></div>`).join('') + '</dl>' +
    (local ? command('equip-here', equipBlocked ?? '穿给' + local.name, pending || !!equipBlocked, true) : '') +
    command('choose-holder', holder?.hp === 0 ? '持有人复活后可移交' : holder ? '移交给居民' : '选择穿戴居民', pending || holder?.hp === 0, !local, item.holderId) +
    (holder ? command('return-item', returnBlocked ?? '卸下并入库', pending || !!returnBlocked, false, holder.id) : '') +
    (siblings.length > 1 ? heading('同款在库', `${siblings.length} 件`) +
      `<div class="eq-instances">${siblings.map(i => `<button type="button" class="fp-btn" data-item-id="${esc(i.id)}" aria-pressed="${i.id === item.id}">${esc(i.id)}</button>`).join('')}</div>` : '')
}

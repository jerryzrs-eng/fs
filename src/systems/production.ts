import { RESOURCE_NAMES, ROOM_TYPES, RULES } from '../config/balance'
import type { BatchSummary, Product, Result, Room, State } from '../core/types'
import { effectiveStat } from './attributes'
import { medicalStorage } from './medical'
import { capacity, output, staff } from './metrics'
import { earnXP } from './people'
import { note } from './shared'

export const PRODUCTS: readonly Product[] = ['power', 'food', 'water', 'kits']

function productOf(room: Room): Product | null {
  const resource = ROOM_TYPES[room.kind].resource
  return room.kind === 'medbay' ? 'kits' : resource === 'credits' ? null : resource
}

function quote(s: State, room: Room, product: Product, rushed: boolean) {
  const caps = capacity(s)
  const space = product === 'kits' ? medicalStorage(s).capacity - s.medical.kits : caps[product] - s.resources[product]
  const amount = Math.min(output(room), Math.max(0, space))
  const team = staff(s, room)
  const luck = team.reduce((sum, p) => sum + effectiveStat(s, p, 'L'), 0) / Math.max(1, team.length)
  const pay = Math.floor(room.size * (RULES.work.pay + RULES.work.luckPay * luck) + (rushed ? RULES.rush.bonusPay : 0))
  const credits = amount > 0 ? Math.min(caps.credits - s.resources.credits, pay) : 0
  return { roomId: room.id, product, amount, credits }
}

type Receipt = BatchSummary['rooms'][number]
function deposit(s: State, receipt: Receipt) {
  if (receipt.product === 'kits') s.medical.kits += receipt.amount
  else s.resources[receipt.product] += receipt.amount
  s.resources.credits += receipt.credits
}

function finish(s: State, room: Room, receipt: Receipt, rushed: boolean) {
  room.progress = 0
  for (const person of staff(s, room)) {
    earnXP(s, person, RULES.work.xp * room.level)
    if (rushed) person.happiness = Math.min(100, person.happiness + RULES.rush.successMorale)
  }
  const label = receipt.product === 'kits' ? '医疗包' : RESOURCE_NAMES[receipt.product]
  const amount = receipt.amount
  const yieldText = amount === 0 ? label + '仓库已满' : amount < 1 ? label + '入库不足 1' : label + ' +' + Math.floor(amount)
  const message = (rushed ? '加速成功 · ' : '') + yieldText + ' · 建设券 +' + receipt.credits
  note(s, message)
  return { ok: true, message, roomId: room.id }
}

export function collectProduction(s: State, room: Room, rushed: boolean): Result {
  const receipt = quote(s, room, productOf(room)!, rushed)
  deposit(s, receipt)
  return finish(s, room, receipt, rushed)
}

function evaluate(s: State, selected: readonly Product[], commit: boolean) {
  const summary: BatchSummary = { rooms: [], skipped: [], received: { power: 0, food: 0, water: 0, kits: 0 }, credits: 0 }
  // In a preview only these two ledgers are written. Each row sees the previous deposit.
  const ledger = commit ? s : { ...s, resources: { ...s.resources }, medical: { ...s.medical } }
  const experience: NonNullable<Result['batch']>['experience'] = []
  const rooms = [...s.rooms].sort((a, b) => a.y - b.y || a.x - b.x)
  const incidents = new Set(s.incidents.map(i => i.roomId))
  for (const room of rooms) {
    const product = productOf(room)
    if (!product) continue
    const reason = !selected.includes(product) ? 'unselected' : incidents.has(room.id) ? 'incident' : room.progress < 1 ? 'unfinished' : null
    if (reason) { summary.skipped.push({ roomId: room.id, reason }); continue }
    const receipt = quote(ledger, room, product, false)
    if (receipt.amount === 0) { summary.skipped.push({ roomId: room.id, reason: 'full' }); continue }
    deposit(ledger, receipt)
    if (commit) {
      const trainees = staff(s, room).filter(p => p.level < RULES.work.maxLevel)
      finish(s, room, receipt, false)
      for (const p of trainees) experience.push({ residentId: p.id, level: p.level, xp: p.xp })
    }
    summary.rooms.push(receipt)
    summary.received[product] += receipt.amount
    summary.credits += receipt.credits
  }
  return { ...summary, experience }
}

export function previewBatch(s: State, products: readonly Product[] = PRODUCTS): BatchSummary {
  return evaluate(s, products, false)
}

export function collectBatch(s: State, products: readonly Product[] = PRODUCTS): Result {
  if (!Array.isArray(products) || products.some(p => !PRODUCTS.includes(p))) return { ok: false, message: '未知领取类别' }
  const batch = evaluate(s, products, true)
  const ok = batch.rooms.length > 0
  return { ok, batch, message: ok ? '已领取 ' + batch.rooms.length + ' 间 · 建设券 +' + batch.credits : '所选物资暂无可入库批次' }
}

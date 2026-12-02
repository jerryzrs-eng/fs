import { RESOURCE_NAMES } from '../config/balance'
import type { BatchSummary, Product, State } from '../core/types'
import { capacity, medicalStorage, previewBatch, PRODUCTS } from '../systems/game'

const names = { ...RESOURCE_NAMES, kits: '医疗包' }
function quantity(value: number) {
  return value > 0 && value < 1 ? '不足 1' : String(Math.floor(value))
}
export function batchFeedback(batch: BatchSummary) {
  const goods = PRODUCTS.filter(k => batch.received[k] > 0).map(k => names[k] + ' ' + quantity(batch.received[k]))
  return '已领取 ' + batch.rooms.length + ' 间 · ' + [...goods, '建设券 +' + batch.credits].join('，')
}
export function batchPanel(s: State, products: Product[], pending: boolean) {
  const plan = previewBatch(s, products)
  const caps = { ...capacity(s), kits: medicalStorage(s).capacity }
  const stock = { ...s.resources, kits: s.medical.kits }
  const full = plan.skipped.filter(r => r.reason === 'full').length
  const blocked = plan.skipped.filter(r => r.reason === 'incident').length
  const ready = s.rooms.filter(r => r.progress >= 1 && (['power','diner','water','medbay'].includes(r.kind))).length
  const options = PRODUCTS.map(k => `<button type="button" class="fp-btn batch-option" data-batch-product="${k}"
    aria-pressed="${products.includes(k)}" ${pending ? 'disabled' : ''}><b>${names[k]}</b>
    <span>${quantity(stock[k])} / ${caps[k]}</span><small>${!caps[k] ? '暂无库容' : stock[k] >= caps[k] ? '库存已满' : '可入库 ' + quantity(plan.received[k])}</small></button>`).join('')
  return `<section class="batch-panel"><h3>待领取 ${ready} 间</h3><div class="batch-options">${options}</div>
    <p>所选可领 ${plan.rooms.length} 间 · 满库保留 ${full} 间${blocked ? ` · 灾害或占房暂缓 ${blocked} 间` : ''} · 建设券 +${plan.credits}</p>
    <button type="button" class="fp-btn fp-wide fp-primary" data-action="collect-batch" ${pending || !plan.rooms.length ? 'disabled' : ''}>${pending ? '正在领取…' : '领取所选批次'}</button></section>`
}

import { expect, type Page } from '@playwright/test'
import { EXPLORATION } from '../../src/config/balance'
import type { ExpeditionReceipt, State } from '../../src/core/types'
import { encodeSave } from '../../src/storage/codec'
import { createGame, perform, receiveItem } from '../../src/systems/game'
import { boot, closePanel, layout, openPanel, snapshot } from './helpers'
import { test } from './offline-site'

const now = 1_800_000_000_000
async function profile(page: Page, id: string) {
  await closePanel(page)
  await openPanel(page, 'people')
  await page.locator('[data-resident="' + id + '"]').first().click()
}
async function load(page: Page, state: State) {
  await page.clock.setFixedTime(state.lastTick)
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'trip.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(state)) })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
}

test('生产入口派遣、锁定外勤岗位、离线返程、重复清点', async ({ page, offlineSite }) => {
  test.setTimeout(100_000)
  await page.clock.setFixedTime(now)
  await boot(page, offlineSite.url)
  const start = await snapshot(page)
  const guard = start.residents.find(p => p.roomId === start.rooms.find(r => r.kind === 'entrance')!.id)!
  await profile(page, guard.id)
  await expect(page.locator('[data-expedition-order]')).toContainText('武器 徒手')
  await page.locator('[data-trip-duration]').selectOption(String(EXPLORATION.durations[1]))
  await page.locator('[data-action=dispatch-expedition]').click()
  const tripPanel = page.locator('[data-expedition]')
  await expect(tripPanel).toContainText('探索中')
  const state = await snapshot(page)
  const trip = state.expeditions[0]
  expect(trip).toMatchObject({residentId: guard.id, phase:'exploring', durationSeconds:EXPLORATION.durations[1]})
  expect(state.residents.find(p => p.id === guard.id)?.roomId).toBe(null)
  expect(state.resources.credits).toBe(start.resources.credits - EXPLORATION.cost)
  await expect(page.locator('[data-slot=weapon]')).toBeDisabled()
  await expect(page.locator('[data-action=assign-picker]')).toBeDisabled()
  await expect.poll(async () => Boolean((await layout(page)).residents[guard.id])).toBe(false)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)

  await page.clock.setFixedTime(now + 60_000)
  await expect.poll(async () => (await snapshot(page)).expeditions[0].elapsedSeconds).toBe(60)
  await page.locator('[data-request-recall]').click()
  await page.locator('[data-cancel-recall]').click()
  expect((await snapshot(page)).expeditions[0].phase).toBe('exploring')
  await page.locator('[data-request-recall]').click()
  await page.locator('[data-trip-command=recallExpedition]').click()
  await expect(tripPanel).toContainText('返程中')
  const remaining = (await snapshot(page)).expeditions[0].remainingSeconds
  await expect(page.locator('html')).toHaveAttribute('data-offline','ready')
  await offlineSite.stop()
  await page.clock.setFixedTime(now + (61 + remaining) * 1000)
  await boot(page, offlineSite.url)
  await profile(page, guard.id)
  await expect(tripPanel).toContainText('已抵达入口')
  await expect.poll(async () => Boolean((await layout(page)).residents[guard.id])).toBe(true)
  await page.locator('[data-trip-command=claimExpedition]').evaluate((btn: HTMLButtonElement) => { btn.click(); btn.click() })
  await expect(tripPanel).toHaveCount(0)
  expect((await snapshot(page)).expeditions).toEqual([])
  expect((await snapshot(page)).expeditionDepartures).toHaveLength(1)
})

test('外勤阵亡后接回遗体并在基地复活', async ({ page }) => {
  const state = createGame(now)
  const guard = state.residents[0]
  expect(perform(state, {type:'dispatchExpedition',residentId:guard.id,durationSeconds:EXPLORATION.durations[0],kits:0}).ok).toBe(true)
  const trip = state.expeditions[0]
  guard.hp = 0
  trip.phase = 'dead'
  trip.remainingSeconds = 0
  await load(page, state)
  await profile(page, guard.id)
  await expect(page.locator('[data-action=revive]')).toHaveCount(0)
  await page.locator('[data-trip-command=recoverExpedition]').click()
  await expect(page.locator('[data-expedition]')).toContainText('返程中')
  await page.clock.setFixedTime(now + EXPLORATION.recoverySeconds * 1000)
  await expect(page.locator('[data-trip-command=claimExpedition]')).toBeVisible()
  await page.locator('[data-trip-command=claimExpedition]').click()
  await page.locator('[data-action=revive]').click()
  await expect.poll(async () => (await snapshot(page)).residents.find(p => p.id === guard.id)?.hp).toBeGreaterThan(0)
})

test('从真实派遣到遭遇、用药、拾获装备、召回并入库', async ({ page }) => {
  test.setTimeout(100_000)
  const s = createGame(now)
  s.peakPopulation = 10
  const person = s.residents[0]
  expect(perform(s,{type:'build',kind:'medbay',x:3,y:0}).ok).toBe(true)
  expect(perform(s,{type:'equipItem',residentId:person.id,itemId:s.items[0].id}).ok).toBe(true)
  expect(receiveItem(s,'signalPistol').ok).toBe(true)
  expect(perform(s,{type:'equipItem',residentId:person.id,itemId:s.items[1].id}).ok).toBe(true)
  s.medical.kits = 1
  person.hp = 44
  s.seed = 79
  await load(page,s)
  await profile(page,person.id)
  await page.locator('[data-trip-kits]').selectOption('1')
  await page.locator('[data-action=dispatch-expedition]').click()
  const panel = page.locator('[data-expedition]')
  await expect(panel).toContainText('探索中')
  for (const [seconds, label] of [[900,'发现废土踪迹'],[902,'遭遇页岩螨'],[904,'已使用携带的医疗包'],[906,'找到工作手套']] as const) {
    await page.clock.setFixedTime(now + seconds * 1000)
    await expect(panel).toContainText(label)
  }
  await expect(panel).toContainText('交战损失 2 点生命')
  const fought = await snapshot(page)
  expect(fought.medical.kits).toBe(0)
  expect(fought.expeditions[0]).toMatchObject({kits:0,credits:1,loot:['workGloves']})
  expect(fought.residents[0].hp).toBe(82)
  await page.locator('[data-request-recall]').click()
  await page.locator('[data-trip-command=recallExpedition]').click()
  await expect(panel).toContainText('返程中')
  await page.clock.setFixedTime(now + 1359_000)
  await page.locator('[data-trip-command=claimExpedition]').click()
  await expect(panel).toHaveCount(0)
  const cleared = await snapshot(page)
  expect(cleared.items.filter(item => item.kind === 'workGloves' && !item.holderId)).toHaveLength(1)
  expect(cleared.resources.credits).toBe(fought.resources.credits + 1)
  expect(cleared.expeditions).toEqual([])
})

declare global {
  interface Window { testExpeditionReceipts?: ExpeditionReceipt[] }
}

async function observeReceipts(page: Page) {
  await page.evaluate(() => {
    const receipts: ExpeditionReceipt[] = []
    window.addEventListener('ridgepost:expedition-commit', event => {
      const receipt = (event as CustomEvent).detail.receipt
      if (receipt) receipts.push(receipt)
    })
    Object.defineProperty(window, 'testExpeditionReceipts', { value: receipts })
  })
}
function receipts(page: Page) {
  return page.evaluate(() => window.testExpeditionReceipts ?? [])
}

test('唯一电站工人出发前看到停产提示，满仓可先领券，腾仓后可再领',async({page})=>{
  const s=createGame(now),p=s.residents[0]
  expect(perform(s,{type:'assign',residentId:s.residents[1].id,roomId:null}).ok).toBe(true)
  await load(page,s)
  await profile(page,p.id)
  await expect(page.locator('[data-trip-post]')).toContainText('暂停生产')
  await expect(page.locator('[data-expedition-order]')).toContainText('出发后基地剩余 0 包药')
  expect(perform(s,{type:'dispatchExpedition',residentId:p.id,durationSeconds:3600,kits:0}).ok).toBe(true)
  const trip=s.expeditions[0]
  expect(perform(s,{type:'recallExpedition',tripId:trip.id}).ok).toBe(true)
  trip.credits=2
  trip.loot=['signalPistol']
  await closePanel(page)
  await load(page,s)
  await profile(page,p.id)
  await expect(page.locator('[data-trip-intake]')).toContainText('可入库 2 券、0 包药、0 件装备')
  const claim=page.locator('[data-trip-command=claimExpedition]')
  await observeReceipts(page)
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = original
      throw new DOMException('integration-write-failed', 'QuotaExceededError')
    }
  })
  await claim.click()
  await expect(page.locator('#toast')).toContainText('integration-write-failed')
  await expect(claim).toBeEnabled()
  expect(await receipts(page)).toEqual([])
  expect(await snapshot(page)).toEqual(s)
  await claim.click()
  await expect.poll(() => receipts(page)).toEqual([{ tripId:trip.id, residentId:p.id, credits:2, kits:0, items:[],
    remaining:{credits:0,kits:0,loot:['signalPistol']} }])
  await expect(claim).toBeDisabled()
  await expect.poll(async () => (await snapshot(page)).expeditions[0]).toMatchObject({credits:0,loot:['signalPistol']})
  // Free the existing storage slot via the resident's normal outfit picker.
  await page.locator('[data-slot=outfit]').click()
  await page.locator('[data-item-id="'+s.items[0].id+'"]').click()
  await page.locator('[data-action=equip-here]').click()
  await expect(claim).toBeEnabled()
  await claim.click()
  await expect(page.locator('[data-expedition]')).toHaveCount(0)
  const stored = (await snapshot(page)).items.filter(i=>i.kind==='signalPistol' && !i.holderId)
  expect(stored).toHaveLength(1)
  expect((await receipts(page))[1]).toMatchObject({ credits:0, items:[{ id:stored[0].id, kind:'signalPistol' }],
    remaining:{credits:0,kits:0,loot:[]} })
})

test('两个生产窗口领取同一行囊，仅成功提交的一方收到回执', async ({ page, context }) => {
  test.setTimeout(120_000) // Two production clients, then a cold reload of the stale one.
  const s = createGame(now), residentId = s.residents[0].id
  perform(s, {type:'dispatchExpedition', residentId, kits:0, durationSeconds:3600})
  const trip = s.expeditions[0]
  perform(s, {type:'recallExpedition', tripId:trip.id})
  trip.credits = 3
  await load(page, s)
  await profile(page, residentId)
  await observeReceipts(page)
  const winner = await context.newPage()
  await winner.bringToFront()
  await winner.clock.setFixedTime(now)
  await boot(winner)
  await profile(winner, residentId)
  await observeReceipts(winner)
  const claim = '[data-trip-command=claimExpedition]'
  await winner.locator(claim).click()
  await expect.poll(() => receipts(winner)).toEqual([{
    tripId: trip.id, residentId, credits: 3, kits: 0, items: [],
    remaining: { credits: 0, kits: 0, loot: [] },
  }])
  await winner.close()
  await page.bringToFront()
  // Waking the older client can already detect the newer committed revision.
  if (!await page.locator('#startup').isVisible()) await page.locator(claim).evaluate((b: HTMLButtonElement) => b.click())
  await expect(page.locator('#startup')).toContainText('读取最新存档')
  expect(await receipts(page)).toEqual([])
  await page.getByRole('button', {name:'读取最新存档'}).click()
  await expect(page.locator('#startup')).toBeHidden()
  const saved = await snapshot(page)
  expect(saved.expeditions).toEqual([])
  expect(saved.resources.credits).toBe(s.resources.credits + 3)
})

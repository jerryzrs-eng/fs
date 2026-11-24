import { expect, test } from '@playwright/test'
import { boot, closePanel, openPanel, snapshot } from './helpers'
import { advance, createGame } from '../../src/systems/game'
import { decodeSave, encodeSave } from '../../src/storage/save'

const start = 1_800_000_000_000

test('主档损坏后从 IndexedDB 的上一份有效快照恢复', async ({ page }) => {
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  await openPanel(page, 'people')
  await page.locator('[data-action="recruit"]').click()
  await closePanel(page)
  await openPanel(page, 'settings')
  await page.locator('[data-action="save"]').click()
  await expect(page.getByRole('status')).toHaveText('已保存到此设备')
  // Leave the game first so its normal pagehide checkpoint cannot repair the fault.
  await page.goto('/assets/emblem.svg')
  const previous = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ridgepost-shelter', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<string>((resolve, reject) => {
        const tx = db.transaction('saves', 'readwrite')
        const store = tx.objectStore('saves')
        const backup = store.get('backup')
        store.put('{', 'current')
        tx.oncomplete = () => resolve(backup.result)
        tx.onabort = () => reject(tx.error)
      })
    } finally {
      db.close()
    }
  })
  const expected = decodeSave(previous)
  await boot(page)
  expect(await snapshot(page)).toEqual(expected)
  await boot(page)
  expect(await snapshot(page)).toEqual(expected)
})

test('后台三天后恢复一次，重复 pageshow 保持库存和进度', async ({ page }) => {
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  const expected = await snapshot(page)
  const future = start + 3 * 86400_000
  advance(expected, future, true)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await page.clock.setFixedTime(new Date(future))
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  expect(await snapshot(page)).toEqual(expected)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  expect(await snapshot(page)).toEqual(expected)
})

test('发生加速火灾后，可按警报定位并调人灭火', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  const initial = createGame(start)
  initial.seed = 634785765 // The next deterministic RNG sample is zero.
  initial.tutorial = 99
  const kitchen = initial.rooms.find((room) => room.kind === 'diner')!
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'fire-drill.json',
    mimeType: 'application/json',
    buffer: Buffer.from(encodeSave(initial)),
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await openPanel(page, 'people')
  await page
    .locator(`[data-resident="${initial.residents.find((p) => p.roomId === kitchen.id)!.id}"]`)
    .click()
  await page.locator(`[data-room="${kitchen.id}"]`).click()
  await page.locator('[data-action="rush"]').click()
  await expect(page.locator('.fp-alert')).toContainText('火情')
  await closePanel(page)
  await expect(page.locator('#guide[data-alarm="true"]')).toBeVisible()
  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    // Room overlays sync independently of the fixed wall clock.
    await page.waitForTimeout(400)
    await page.screenshot({ path: 'docs/screenshots/fire-webkit.png', scale: 'css' })
  }
  await page.locator('.guide-main').click()
  await page.locator('[data-action="assign-picker"]').click()
  const helper = initial.residents.find(
    (p) => initial.rooms.find((r) => r.id === p.roomId)?.kind === 'quarters'
  )!
  await page.locator(`[data-assign-person="${helper.id}"]`).click()
  expect((await snapshot(page)).residents.find((p) => p.id === helper.id)?.roomId).toBe(kitchen.id)
  await page.clock.setFixedTime(new Date(start + 3_000))
  await expect
    .poll(async () => (await snapshot(page)).residents.find((p) => p.id === helper.id)!.hp)
    .toBeLessThan(helper.hp)
  await page.clock.setFixedTime(new Date(start + 60_000))
  await expect.poll(async () => (await snapshot(page)).incidents.length).toBe(0)
  expect((await snapshot(page)).rooms.find((r) => r.id === kitchen.id)!.progress).toBeGreaterThan(0)
})

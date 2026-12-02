import { expect, type Page } from '@playwright/test'
import { EXPLORATION } from '../../src/config/balance'
import type { State } from '../../src/core/types'
import { encodeSave } from '../../src/storage/codec'
import { createGame, perform } from '../../src/systems/game'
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

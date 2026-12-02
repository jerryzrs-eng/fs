import { expect } from '@playwright/test'
import { ENTRANCE_LEVELS, RAID, RULES } from '../../src/config/balance'
import { encodeSave } from '../../src/storage/codec'
import { createGame, perform, receiveItem } from '../../src/systems/game'
import { startRaid } from '../../src/systems/raids'
import { boot, closePanel, openPanel, snapshot } from './helpers'
import { test } from './offline-site'

test('生产入口：预警中调防，门破后反击，离线重开领取战果并升级大门', async ({ page, offlineSite }) => {
  test.setTimeout(150_000)
  const now = 1_800_000_000_000
  const s = createGame(now)
  s.tutorial = 99
  const gate = s.rooms.find(r => r.kind === 'entrance')!
  const support = s.residents.find(r => r.roomId !== gate.id)!
  const guard = s.residents.find(r => r.roomId === gate.id)!
  expect(perform(s, { type: 'equipItem', itemId: s.items[0].id, residentId: guard.id }).ok).toBe(true)
  expect(receiveItem(s, 'beaconCaster').ok).toBe(true)
  expect(perform(s, { type: 'equipItem', itemId: s.items.at(-1)!.id, residentId: support.id }).ok).toBe(true)
  expect(startRaid(s, 1).ok).toBe(true)

  await page.clock.setFixedTime(now)
  await boot(page, offlineSite.url)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'defense.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(s)) })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
  await expect(page.locator('.guide-main')).toContainText('外袭预警')

  for (const [motion, quality] of [['off','economy'], ['on','high'], ['system','balanced']]) {
    await openPanel(page, 'settings')
    await page.locator('[data-motion="' + motion + '"]').click()
    await page.locator('[data-quality="' + quality + '"]').click()
    await closePanel(page)
    await expect(page.locator('.guide-main')).toContainText('外袭预警')
  }
  await page.locator('.guide-main').click()
  const controls = page.locator('[data-garrison]')
  await expect(controls).toContainText('正式驻守 1 / 2')
  await expect(controls.locator('[data-gate-upgrade]')).toBeDisabled()
  await page.locator('[data-action=assign-picker]').click()
  await page.locator('[data-assign-person="' + support.id + '"]').click()
  await expect(controls).toContainText('正式驻守 2 / 2')

  await page.clock.setFixedTime(now + RAID.warningSeconds * 1000)
  await expect.poll(async () => (await snapshot(page)).raid?.phase).toBe('breaching')
  const breachAt = RAID.warningSeconds + Math.ceil(ENTRANCE_LEVELS[0].hp / RAID.gateDamage)
  await page.clock.setFixedTime(now + breachAt * 1000)
  await expect(page.locator('[data-incident=raid]')).toBeVisible()
  await expect(page.locator('[data-gate-upgrade]')).toBeDisabled()
  await page.clock.setFixedTime(now + (breachAt + RULES.combat.roundSeconds * 3) * 1000)
  const claim = page.locator('[data-claim-raid]')
  await expect(claim).toBeVisible()
  const before = await snapshot(page)
  await expect(page.locator('html')).toHaveAttribute('data-offline', 'ready')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await offlineSite.stop()
  await boot(page, offlineSite.url)
  await page.locator('.guide-main').click()
  expect((await snapshot(page)).raidRewards).toEqual(before.raidRewards)
  await claim.click()
  await expect(claim).toHaveCount(0)
  expect((await snapshot(page)).resources.credits).toBe(before.resources.credits + RAID.credits)
  await controls.locator('[data-gate-upgrade]').click()
  await expect(controls).toContainText('正式驻守 2 / 4')
  const after = await snapshot(page)
  expect(after.raidRewards).toEqual([])
  expect(after.resources.credits).toBe(before.resources.credits + RAID.credits - ENTRANCE_LEVELS[1].cost)
})

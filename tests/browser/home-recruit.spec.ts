import { expect, test } from '@playwright/test'
import { RULES } from '../../src/config/balance'
import { boot, snapshot } from './helpers'

test('首页直接招募：连点只占一床，冷却后再到访，满床说明可见', async ({ page }) => {
  const start = 1_800_000_000_000
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  const initial = await snapshot(page)
  const recruit = page.locator('#home-recruit')
  await expect(recruit).toHaveText('招募 1 人')
  await recruit.dblclick()
  await expect(recruit).toBeHidden()
  await expect(page.locator('.crew-count')).toHaveText('7/8')
  await expect(page.locator('#panels')).toBeHidden()
  const after = await snapshot(page)
  expect(after.residents.length).toBe(initial.residents.length + 1)
  expect(after.resources).toEqual(initial.resources)
  expect(after.peakPopulation).toBe(7)
  await boot(page)
  await expect(recruit).toBeHidden()
  const intervalMs = (RULES.people.recruitInterval + 1) * 1000
  await page.clock.setFixedTime(new Date(start + intervalMs))
  await expect(recruit).toBeVisible()
  await recruit.click()
  await expect(page.locator('.crew-count')).toHaveText('8/8')
  await page.clock.setFixedTime(new Date(start + 2 * intervalMs))
  await expect(recruit).toHaveText('1 人待招募 · 床位已满')
  await expect(recruit).toBeDisabled()
  expect((await snapshot(page)).residents.length).toBe(8)
})

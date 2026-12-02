import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { decodeSave } from '../../src/storage/codec'
import { boot, closePanel, openPanel, snapshot } from '../browser/helpers'

test('七维加减立即提交；连点、档案雷达、列表、刷新与导入导出保持一致', async ({ page }) => {
  test.setTimeout(75_000)
  const url = '/dist-test-console/?qa=1'
  await boot(page, url)
  const resident = (await snapshot(page)).residents[0]
  const expected = { ...resident.stats }
  await openPanel(page, 'people')
  await page.locator(`[data-resident="${resident.id}"]`).first().click()
  await page.locator('[data-action=equip]').click()
  await expect.poll(async () => (await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBe(resident.id)
  await page.locator('[data-action=toggle-stats-list]').click()
  await openPanel(page, 'settings')
  await page.locator('[data-action=advanced]').click()
  await page.locator('[data-action=open-test-console]').click()
  const consolePanel = page.locator('#test-console')
  const step = (name: string) => consolePanel.locator(`[data-tc-action="${name}"]`)
  for (const stat of ['S', 'P', 'E', 'C', 'I', 'A', 'L'] as const) {
    await page.locator('[data-tc-stat]').selectOption(stat)
    await step('stat-inc').dblclick()
    await expect.poll(async () => (await snapshot(page)).residents[0].stats[stat]).toBe(expected[stat] + 2)
    await step('stat-dec').click()
    expected[stat]++
    await expect(page.locator('[data-tc-stat-value]')).toHaveValue(String(expected[stat]))
  }
  await step('close').click()
  await openPanel(page, 'people')
  await page.locator(`[data-resident="${resident.id}"]`).first().click()
  await page.locator('[data-action=toggle-stats-list]').click()
  for (const stat of ['S','P','E','C','I','A','L'] as const) {
    const effective = expected[stat] + (stat === 'S' ? 2 : 0)
    await expect(page.locator(`[data-radar-axis="${stat}"]`)).toHaveAttribute('data-radar-value', String(effective))
    await expect(page.locator(`[data-stats-list] [data-stat="${stat}"] strong`)).toHaveText(String(effective) + (stat === 'S' ? '+2' : ''))
  }
  await boot(page, url)
  expect((await snapshot(page)).residents[0].stats).toEqual(expected)
  await openPanel(page, 'settings')
  const download = page.waitForEvent('download')
  await page.locator('[data-action=export]').click()
  const bytes = await readFile((await (await download).path())!)
  expect(decodeSave(bytes.toString('utf8')).residents[0].stats).toEqual(expected)
  await closePanel(page)
  await openPanel(page, 'settings')
  await page.locator('[data-action=advanced]').click()
  await page.locator('[data-action=open-test-console]').click()
  await step('arm-reset').click()
  await step('confirm-reset').click()
  await expect.poll(async () => (await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBeNull()
  await boot(page, url)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'steps.json', mimeType: 'application/json', buffer: bytes })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await boot(page, url)
  const restored = await snapshot(page)
  expect(restored.items.find(item => item.kind === 'workGloves')!.holderId).toBe(resident.id)
  expect(restored.residents[0].stats).toEqual(expected)
})

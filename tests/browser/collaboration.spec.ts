import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { boot, openPanel, snapshot } from './helpers'
import { decodeSave } from '../../src/storage/codec'

test('从设置导入协作事故存档并在刷新后恢复同一现场', async ({ page }) => {
  const buffer = await readFile(new URL('../fixtures/saves/incident-v1.json', import.meta.url))
  const expected = decodeSave(buffer.toString('utf8'))
  await page.clock.setFixedTime(new Date(expected.lastTick))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({ name: 'incident-v1.json', mimeType: 'application/json', buffer })
  await page.locator('[data-action="confirm-import"]').click()
  await expect.poll(() => snapshot(page)).toEqual(expected)
  await boot(page)
  expect(await snapshot(page)).toEqual(expected)
  await expect(page.locator('#guide[data-alarm="true"]')).toBeVisible()
})

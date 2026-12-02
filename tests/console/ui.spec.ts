import { expect, test } from '@playwright/test'
import { boot, openPanel, snapshot } from '../browser/helpers'

test('正式版不渲染测试台；测试版从设置打开独立面板并经真实控制器提交六类命令', async ({ page }) => {
  await boot(page, '/dist/?qa=1')
  await expect(page.locator('#test-console')).toHaveCount(0)
  await expect(page.locator('#test-console-pill')).toHaveCount(0)
  await openPanel(page, 'settings')
  await expect(page.locator('[data-action="open-test-console"]')).toHaveCount(0)

  await boot(page, '/dist-test-console/?qa=1')
  await expect(page.locator('#test-console-pill')).toHaveCount(0)

  await openPanel(page, 'settings')
  await page.locator('[data-action=advanced]').click()
  await page.locator('[data-action="open-test-console"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await expect(page.locator('#test-console')).toBeVisible()

  await page.locator('#test-console [data-tc-credit-preset="5000"]').click()
  await expect(page.locator('[data-resource="credits"] .res-value')).toHaveText('5,000')
  expect((await snapshot(page)).resources.credits).toBe(5000)

  await page.locator('#test-console [data-tc-action="generate-resident"]').click()
  await expect(page.locator('.crew-count')).toHaveText('7/8')

  await page.locator('#test-console [data-tc-stat-value]').fill('8')
  await page.locator('#test-console [data-tc-action="set-stat"]').click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('设为 8')

  await page.locator('#test-console [data-tc-advance="60"]').click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('推进 60 秒')

  await page.locator('#test-console [data-tc-action="trigger-fire"]').click()
  await expect.poll(async () => (await snapshot(page)).incidents.length).toBe(1)

  const armReset = page.locator('#test-console [data-tc-action="arm-reset"]')
  await armReset.scrollIntoViewIfNeeded()
  await armReset.click()
  const confirmReset = page.locator('#test-console [data-tc-action="confirm-reset"]')
  await confirmReset.scrollIntoViewIfNeeded()
  await confirmReset.click()
  await expect(page.locator('.crew-count')).toHaveText('6/8')
})

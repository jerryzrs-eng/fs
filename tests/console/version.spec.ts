import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
const { gameVersion } = JSON.parse(readFileSync('package.json', 'utf8'))
import { boot, openPanel } from '../browser/helpers'

test.use({ hasTouch: true, isMobile: true })
for (const qa of [false, true]) {
  test('设置版本和导航 ' + (qa ? 'QA' : 'Production'), async ({ page }) => {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' })
      .trim()
      .slice(0, 7)
    for (const [width, height] of [
      [956, 440],
      [740, 360],
      [360, 740],
    ]) {
      await page.setViewportSize({ width, height })
      await boot(page, qa ? '/dist-test-console/?qa=1' : '/dist/?qa=1')
      await expect(page.locator('#test-console-pill')).toHaveCount(0)
      await openPanel(page, 'settings')
      const footer = page.locator('.game-version')
      await footer.scrollIntoViewIfNeeded()
      await expect(footer).toBeInViewport()
      await expect(footer).toHaveText(
        '岚谷前哨v' + gameVersion + (qa ? ' · QA' : '') + 'Build ' + sha,
      )
      const capture = async (name: string) => {
        if (process.env.RELEASE_SCREENSHOTS)
          await page.screenshot({
            path:
              process.env.RELEASE_SCREENSHOTS +
              '/' +
              name +
              '-' +
              width +
              '.png',
            scale: 'css',
          })
      }
      await capture(qa ? 'qa-settings' : 'settings')
      const advanced = page.locator('[data-action=advanced]')
      if (!qa) {
        await expect(advanced).toHaveCount(0)
        continue
      }
      await advanced.click()
      await capture('advanced')
      await page.locator('[data-action=open-test-console]').click()
      await expect(page.locator('#test-console')).toBeVisible()
      await capture('console')
      await page.locator('[data-tc-action=close]').click()
      await expect(page.locator('#panels h2')).toHaveText('高级设置')
      await page.locator('[data-action=back]').click()
      await expect(footer).toBeAttached()
    }
  })
}

import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { boot, openPanel } from '../browser/helpers'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const sha = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim().slice(0, 7)
const viewports = [[956, 440], [740, 360], [440, 956]] as const

test.use({ hasTouch: true, isMobile: true })
for (const qa of [false, true]) {
  for (const [width, height] of viewports) {
    test(`设置版本和导航 ${qa ? 'QA' : 'Production'} ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await boot(page, qa ? '/dist-test-console/?qa=1' : '/dist/?qa=1')
      await expect(page.locator('#test-console-pill')).toHaveCount(0)
      await openPanel(page, 'settings')
      const footer = page.locator('.game-version')
      await footer.scrollIntoViewIfNeeded()
      await expect(footer).toBeInViewport()
      await expect(footer).toHaveText(
        '岚谷前哨v' + version + (qa ? ' · QA' : '') + 'Build ' + sha,
      )
      const capture = async (name: string) => {
        if (process.env.RELEASE_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.RELEASE_SCREENSHOTS, `${name}-${width}x${height}.png`),
            scale: 'css',
          })
      }
      await capture(qa ? 'qa-settings' : 'settings')
      const advanced = page.locator('[data-action=advanced]')
      if (!qa) {
        await expect(advanced).toHaveCount(0)
        return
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
    })
  }
}

test('Production 的源文件清单、脚本和样式剔除 QA 指令与防御演练', async () => {
  for (const [dir, qa] of [['dist', false], ['dist-test-console', true]] as const) {
    const names = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    const shipped = names.filter(name => /\.(?:js|css|html)$/.test(name))
      .map(name => readFileSync(join(dir, name), 'utf8')).join('\n')
    expect(names.some(name => /test-console[^/\\]*\.(?:js|css)$/.test(name))).toBe(qa)
    for (const marker of ['data-tc-action', 'prepareRaidReward', 'advanceRaidTo', 'setGateHP', 'generateResident']) {
      expect(shipped.includes(marker), dir + ' ' + marker).toBe(qa)
    }
  }
})

import { chromium, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { boot, openPanel, snapshot } from '../browser/helpers'

test('覆盖更新：旧标签保持旧运行代码，新标签使用新缓存并继承原存档', async ({
  baseURL,
}) => {
  test.setTimeout(90000)
  const dir = mkdtempSync('release-update-')
  const profile = mkdtempSync('release-profile-')
  const launch = () =>
    chromium.launchPersistentContext(resolve(profile), {
      baseURL,
      executablePath: process.env.CONSOLE_CHROMIUM_PATH,
    })
  let context = await launch()
  try {
    const page = await context.newPage()
    execFileSync('python', [
      '-m',
      'zipfile',
      '-e',
      'delivery/ridgepost-v0.3.2-economy-recovery-production.zip',
      dir,
    ])
    const url = '/' + basename(dir) + '/?qa=1'
    await boot(page, url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await openPanel(page, 'settings')
    await page.locator('[data-action=save]').click()
    const old = await snapshot(page)
    cpSync('dist', dir, { recursive: true })
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await expect
      .poll(
        () =>
          page.evaluate(
            async () => (await navigator.serviceWorker.ready).waiting?.state,
          ),
        { timeout: 30000 },
      )
      .toBe('installed')
    await expect(page.locator('.game-version')).toHaveCount(0)
    await context.close()
    context = await launch()
    const next = await context.newPage()
    await boot(next, url)
    await openPanel(next, 'settings')
    await expect(next.locator('.game-version')).toContainText(
      'Build ' +
        execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).slice(
          0,
          7,
        ),
    )
    expect((await snapshot(next)).started).toBe(old.started)
    expect((await snapshot(next)).residents.map((p) => p.id)).toEqual(
      old.residents.map((p) => p.id),
    )
    await next.close()
  } finally {
    await context.close()
    rmSync(profile, { recursive: true, force: true })
    rmSync(dir, { recursive: true, force: true })
  }
})

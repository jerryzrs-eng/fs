import { expect, type Page } from '@playwright/test'
import { test } from './offline-site'
import { boot, openPanel, snapshot } from './helpers'
import { createGame, perform } from '../../src/systems/game'
import { defeatResident } from '../../src/systems/combat'
import { makeResident } from '../../src/systems/people'
import { encodeSave } from '../../src/storage/codec'
import type { State } from '../../src/core/types'

async function evidence(page: Page, name: string) {
  if (
    process.env.ECONOMY_EVIDENCE &&
    test.info().project.name === 'landscape-webkit'
  ) {
    await page.locator('#toast.show').waitFor({ state: 'hidden' })
    await page.screenshot({
      path: process.env.ECONOMY_EVIDENCE + '/' + name + '.png',
      scale: 'css',
    })
  }
}

const now = 1_800_000_000_000
function drill(rescue = false) {
  const s = createGame(now)
  s.tutorial = 99
  for (const r of s.rooms)
    r.progress = ['power', 'water', 'diner'].includes(r.kind) && !rescue ? 1 : 0
  if (rescue) {
    while (s.residents.length < 8) s.residents.push(makeResident(s))
    s.peakPopulation = 8
    for (const p of s.residents) defeatResident(s, p)
    s.resources.credits = 0
  }
  return s
}
async function load(page: Page, s: State, url?: string) {
  await page.clock.setFixedTime(new Date(now))
  await boot(page, url)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({
    name: 'economy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(encodeSave(s)),
  })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
}
async function batches(page: Page) {
  await page.locator('[data-resource=power]').click()
  await page.getByRole('button', { name: '智能领取' }).click()
}
test('智能领取：触控与锁竖屏切换、写盘失败后重试、离线冷启动', async ({
  page,
  context,
  isMobile,
  offlineSite,
}) => {
  test.setTimeout(110000)
  const s = drill()
  if (isMobile) await page.setViewportSize({ width: 740, height: 360 })
  await load(page, s, offlineSite.url)
  await batches(page)
  await evidence(page, 'batch-740')
  const food = page.locator('[data-batch-product=food]')
  if (isMobile) {
    await food.tap()
    await page.setViewportSize({ width: 360, height: 740 })
    await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
  } else await food.click()
  await expect(food).toHaveAttribute('aria-pressed', 'false')
  await evidence(page, 'batch-portrait')
  if (isMobile) {
    await page.setViewportSize({ width: 956, height: 440 })
    await expect(page.locator('html')).not.toHaveAttribute('data-rotated', '')
  }
  await evidence(page, 'batch-956')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key?) {
      if (this.name === 'saves' && key === 'current') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('设备已满', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  const collect = page.locator('[data-action=collect-batch]')
  await collect.click()
  await expect(page.locator('#panels')).toContainText('设备已满')
  expect(await snapshot(page)).toEqual(s)
  await collect.evaluate((el: HTMLButtonElement) => {
    el.click()
    el.click()
  })
  await expect(
    page.getByRole('status').filter({ hasText: '已领取 2 间' }).first(),
  ).toBeVisible()
  perform(s, { type: 'collectBatch', products: ['power', 'water', 'kits'] })
  expect(await snapshot(page)).toEqual(s)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.close()
  await offlineSite.stop()
  const reopened = await context.newPage()
  await reopened.clock.setFixedTime(new Date(now))
  await boot(reopened, offlineSite.url)
  expect(await snapshot(reopened)).toEqual(s)
})

for (const rescue of [false, true])
  test(
    '双窗口同时' + (rescue ? '紧急救援' : '批领') + '只提交一次',
    async ({ page, context, isMobile, browserName }) => {
      test.skip(isMobile || browserName !== 'chromium', '桌面双窗口')
      const s = drill(rescue)
      await load(page, s)
      const other = await context.newPage()
      await other.clock.setFixedTime(new Date(now))
      await boot(other)
      for (const [i, tab] of [page, other].entries()) {
        if (rescue) {
          await openPanel(tab, 'people')
          await tab
            .locator('[data-resident="' + s.residents[i].id + '"]')
            .first()
            .click()
          await expect(tab.locator('#panels')).toContainText('前哨紧急救援')
        } else await batches(tab)
      }
      const selector = rescue
        ? '[data-action=emergencyRescue]'
        : '[data-action=collect-batch]'
      await Promise.all(
        [page, other].map((tab) =>
          tab.locator(selector).dispatchEvent('click'),
        ),
      )
      const changed = (state: State) =>
        rescue
          ? state.residents.some((p) => p.hp > 0)
          : state.resources.credits > s.resources.credits
      await expect
        .poll(
          async () =>
            (await Promise.all([snapshot(page), snapshot(other)])).filter(
              changed,
            ).length,
        )
        .toBe(1)
      const stale = changed(await snapshot(page)) ? other : page
      await stale.getByRole('button', { name: '读取最新存档' }).click()
      await expect(stale.locator('#world[data-layout]')).toBeVisible()
      const latest = await snapshot(stale)
      if (rescue) {
        expect(latest.residents.filter((p) => p.hp > 0)).toHaveLength(1)
        expect(latest.resources.credits).toBe(0)
      } else {
        perform(s, { type: 'collectBatch' })
        expect(latest).toEqual(s)
      }
    },
  )

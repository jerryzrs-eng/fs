import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { boot, closePanel, openPanel, snapshot } from './helpers'

const portrait = { width: 440, height: 956 }
const landscape = { width: 956, height: 440 }

declare global {
  interface Window {
    orientationProbe: {
      locks: string[]
      fullscreens: number
      direction: OrientationType
    }
  }
}

// The headless engines cannot rotate physical hardware or grant mobile OS permissions.
async function emulateDirectionAPI(page: Page, mode: 'missing' | 'fullscreen-only' | 'available') {
  await page.addInitScript(mode => {
    const probe = window.orientationProbe = {
      locks: [] as string[], fullscreens: 0, direction: 'portrait-primary' as OrientationType,
    }
    const orientation = new EventTarget()
    Object.defineProperty(orientation, 'type', { get: () => probe.direction })
    if (mode !== 'missing') {
      Object.defineProperty(orientation, 'lock', { value: async (direction: string) => {
        probe.locks.push(direction)
        if (mode === 'fullscreen-only' && !document.fullscreenElement)
          throw new DOMException('Fullscreen required', 'SecurityError')
      } })
    }
    Object.defineProperty(screen, 'orientation', { value: orientation })
    let fullscreen: Element | null = null
    Object.defineProperty(document, 'fullscreenEnabled', { value: true })
    Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreen })
    Element.prototype.requestFullscreen = async function () {
      probe.fullscreens++
      fullscreen = this
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    document.exitFullscreen = async () => {
      fullscreen = null
      document.dispatchEvent(new Event('fullscreenchange'))
    }
  }, mode)
}

test('方向锁受限时由玩家进入全屏，实际视口转横后才放行', async ({ page, isMobile }) => {
  test.skip(!isMobile, '触屏入口')
  await page.setViewportSize(portrait)
  await emulateDirectionAPI(page, 'fullscreen-only')
  await boot(page)
  const gate = page.getByRole('dialog', { name: '将设备转为横屏' })
  await expect(gate).toBeVisible()
  await expect(page.locator('#app')).toHaveJSProperty('inert', true)
  expect(await page.evaluate(() => window.orientationProbe.locks)).toEqual(['landscape'])
  expect(await page.evaluate(() => window.orientationProbe.fullscreens)).toBe(0)
  const retry = gate.getByRole('button', { name: '全屏进入横屏' })
  const box = await retry.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await retry.click()
  await expect(retry).toBeHidden()
  expect(await page.evaluate(() => window.orientationProbe.fullscreens)).toBe(1)
  expect(await page.evaluate(() => window.orientationProbe.locks)).toEqual(['landscape', 'landscape'])
  await expect(gate).toBeVisible()
  await page.setViewportSize(landscape)
  await expect(gate).toBeHidden()
  await page.evaluate(() => document.exitFullscreen())
  await page.setViewportSize(portrait)
  await expect(retry).toBeVisible()
})

test('Safari 缺少方向锁时跟随视口与系统方向，恢复原面板', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, '触屏入口')
  await emulateDirectionAPI(page, 'missing')
  await boot(page)
  await openPanel(page, 'settings')
  const initial = await snapshot(page)
  await page.setViewportSize(portrait)
  const gate = page.getByRole('dialog', { name: '将设备转为横屏' })
  await expect(gate).toBeVisible()
  await expect(page.locator('#landscape-retry')).toBeHidden()
  await expect(page.locator('#portrait')).toBeFocused()
  await page.keyboard.press('Escape')
  if (process.env.SHELTER_ORIENTATION_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/portrait-entry-webkit.png', scale: 'css' })
  }

  // A system event can arrive before the resize, in either landscape direction.
  for (const direction of ['landscape-primary', 'landscape-secondary'] as const) {
    await page.evaluate(direction => {
      window.orientationProbe.direction = direction
      screen.orientation.dispatchEvent(new Event('change'))
      window.dispatchEvent(new Event('orientationchange'))
    }, direction)
    await expect(gate).toBeVisible()
    await page.setViewportSize(landscape)
    await expect(gate).toBeHidden()
    await expect(page.locator('#app')).toHaveJSProperty('inert', false)
    await expect(page.locator('[data-action="save"]')).toBeVisible()
    expect((await snapshot(page)).started).toBe(initial.started)
    await page.setViewportSize(portrait)
    await expect(gate).toBeVisible()
  }
  await page.setViewportSize(landscape)
  await closePanel(page)
  expect(await page.evaluate(() => window.orientationProbe.fullscreens)).toBe(0)
})

test('启动和后台恢复按能力请求横屏，桌面竖窗仍可操作', async ({ page, isMobile }) => {
  await emulateDirectionAPI(page, 'available')
  if (!isMobile) await page.setViewportSize({ width: 720, height: 900 })
  await boot(page)
  await expect(page.locator('#portrait')).toBeHidden()
  expect(await page.evaluate(() => window.orientationProbe.locks)).toEqual(isMobile ? ['landscape'] : [])
  // Exercise both the visibility transition and a restored page from the browser cache.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(await page.evaluate(() => window.orientationProbe.locks.length)).toBe(isMobile ? 1 : 0)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  await expect.poll(() => page.evaluate(() => window.orientationProbe.locks.length))
    .toBe(isMobile ? 2 : 0)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect.poll(() => page.evaluate(() => window.orientationProbe.locks.length))
    .toBe(isMobile ? 3 : 0)
  expect(await page.evaluate(() => window.orientationProbe.fullscreens)).toBe(0)
  await openPanel(page, 'settings')
})

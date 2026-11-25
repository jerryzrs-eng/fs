import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { boot, closePanel, layout, openPanel, snapshot } from './helpers'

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

for (const mode of ['missing', 'fullscreen-only', 'available'] as const) {
  test('竖屏进入和系统转横保留会话 · ' + mode, async ({ page, isMobile }) => {
    test.skip(!isMobile, '触屏入口')
    await emulateDirectionAPI(page, mode)
    await page.setViewportSize(portrait)
    await boot(page)
    const initial = await snapshot(page)
    const app = page.locator('#app')
    expect(await app.evaluate(el => [el.clientWidth, el.clientHeight])).toEqual([956, 440])
    const id = initial.rooms.find(room => room.progress === 1)!.id
    const point = (await layout(page)).ready[id]
    const bounds = (await page.locator('#world canvas').boundingBox())!
    await page.touchscreen.tap(bounds.x + bounds.width - point.y, bounds.y + point.x)
    await expect.poll(async () => (await snapshot(page)).rooms.find(r => r.id === id)?.progress).toBeLessThan(1)
    await openPanel(page, 'settings')
    await page.setViewportSize(landscape)
    await expect(page.locator('html')).not.toHaveAttribute('data-rotated', '')
    await expect(page.locator('[data-action="save"]')).toBeVisible()
    await page.setViewportSize(portrait)
    await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
    await page.locator('[data-action="save"]').click()
    await closePanel(page)
    expect((await snapshot(page)).started).toBe(initial.started)
  })
}
test('桌面竖窗保留正常方向', async ({ page, isMobile }) => {
  test.skip(isMobile, '桌面入口')
  await page.setViewportSize({ width: 720, height: 900 })
  await boot(page)
  await expect(page.locator('html')).not.toHaveAttribute('data-rotated', '')
  await openPanel(page, 'settings')
})

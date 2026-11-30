import { expect, test, type Page } from '@playwright/test'
import { boot, closePanel, hit, layout, openPanel, snapshot } from './helpers'

async function checkPixels(page: Page, ratio: number) {
  await expect
    .poll(() =>
      page.locator('#world canvas').evaluate((canvas: HTMLCanvasElement, dpr) => {
        const host = canvas.parentElement!
        return (
          canvas.width === Math.floor(host.clientWidth * dpr) &&
          canvas.height === Math.floor(host.clientHeight * dpr) &&
          canvas.clientWidth === host.clientWidth &&
          canvas.clientHeight === host.clientHeight
        )
      }, ratio)
    )
    .toBe(true)
}

for (const dpr of [1, 2, 3]) {
  test.describe('设备 DPR ' + dpr, () => {
    test.use({ deviceScaleFactor: dpr })
    test('切换画质保留画布、镜头、命中坐标及经营进度', async ({ page, isMobile }) => {
      await page.setViewportSize(
        dpr === 3 && isMobile ? { width: 440, height: 956 } : { width: 740, height: 360 }
      )
      await page.addInitScript(() => {
        Date.now = () => 1800000000000
      })
      await boot(page)
      const canvas = await page.locator('#world canvas').elementHandle()
      await checkPixels(page, Math.min(2, dpr))
      await page.locator('[data-camera=plus]').click()
      const before = await snapshot(page)
      await openPanel(page, 'settings')
      const camera = await layout(page)
      await expect(page.getByRole('button', { name: '均衡' })).toHaveAttribute('aria-pressed', 'true')
      for (const [i, mode] of ['economy', 'balanced', 'high'].entries()) {
        const option = page.locator('[data-quality=' + mode + ']')
        await option.click()
        await expect(option).toHaveAttribute('aria-pressed', 'true')
        await checkPixels(page, Math.min(i + 1, dpr))
        expect(await layout(page)).toMatchObject({ zoom: camera.zoom, rooms: camera.rooms })
        expect(await canvas!.evaluate((el) => el === document.querySelector('#world canvas'))).toBe(true)
      }
      expect(await snapshot(page)).toEqual(before)
      await closePanel(page)
      const room = before.rooms.find((r) => r.progress === 1)!
      await hit(page, (await layout(page)).ready[room.id], !!isMobile)
      await expect
        .poll(async () => (await snapshot(page)).rooms.find((r) => r.id === room.id)!.progress)
        .toBeLessThan(1)
      const collected = await snapshot(page)
      await page.reload()
      await checkPixels(page, dpr)
      expect(await snapshot(page)).toEqual(collected)
      await openPanel(page, 'settings')
      await expect(page.getByRole('button', { name: '高清' })).toHaveAttribute('aria-pressed', 'true')
    })
  })
}

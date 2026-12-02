import { expect, type Page } from '@playwright/test'
import type { State } from '../../src/core/types'

export interface Point {
  x: number
  y: number
}
export interface Layout {
  rooms: Record<string, Point>
  residents: Record<string, Point>
  sites: Record<string, Point>
  ready: Record<string, Point>
  zoom: number
  placing: string | null
}

declare global {
  interface Window {
    __shelterSnapshot?: () => State
  }
}

export async function boot(page: Page, url = '/?qa=1') {
  const requestedMode = process.env.PRESENTATION_UNDER_TEST
  if (requestedMode && !/[?&]presentation=/.test(url))
    url += (url.includes('?') ? '&' : '?') + 'presentation=' + requestedMode
  await page.goto(url)
  // Cold start includes IndexedDB recovery and rasterizing the local Phaser atlases.
  await expect.poll(() => page.locator('#world').getAttribute('data-layout'), { timeout: 25_000 }).toBeTruthy()
  await expect
    .poll(() => page.evaluate(() => window.__shelterSnapshot?.().rooms.length ?? 0))
    .toBeGreaterThan(0)
}

export async function snapshot(page: Page): Promise<State> {
  return page.evaluate(() => window.__shelterSnapshot!())
}

export async function layout(page: Page): Promise<Layout> {
  return JSON.parse((await page.locator('#world').getAttribute('data-layout'))!)
}

export async function screenPoint(page: Page, point: Point): Promise<Point> {
  const box = await page.locator('#world').boundingBox()
  if (!box) throw new Error('World is hidden')
  if (await page.locator('html[data-rotated]').count())
    return { x: box.x + box.width - point.y, y: box.y + point.x }
  return { x: box.x + point.x, y: box.y + point.y }
}

export async function visiblePoint(page: Page, point: Point): Promise<boolean> {
  return page.evaluate(
    ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('#world'),
    await screenPoint(page, point)
  )
}

export async function hit(page: Page, point: Point, touch: boolean) {
  const { x, y } = await screenPoint(page, point)
  if (touch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

export async function openPanel(page: Page, view: string) {
  await page
    .locator('button[data-view="' + view + '"]')
    .first()
    .click()
  await expect(page.locator('[data-action="close"]').first()).toBeVisible()
}

export async function closePanel(page: Page) {
  const close = page.locator('[data-action="close"]:visible').first()
  if (await close.count()) await close.click()
}

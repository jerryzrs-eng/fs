import { expect, test, type Page } from '@playwright/test'
import { boot, closePanel, openPanel, snapshot } from './helpers'

interface ScenePerson {
  playing: boolean
  frame: string
  state: string
  targetRoomId: string
  worldY: number
}

async function people(page: Page): Promise<Record<string, ScenePerson>> {
  const layout = await page.locator('#world').getAttribute('data-layout')
  return JSON.parse(layout!).anims
}

async function checkPlayback(page: Page, enabled: boolean) {
  await expect.poll(async () => (await people(page)).p10?.playing).toBe(enabled)
  const frame = (await people(page)).p10.frame
  if (enabled) {
    await expect.poll(async () => (await people(page)).p10.frame, { intervals: [80, 120] }).not.toBe(frame)
  } else {
    await page.waitForTimeout(460)
    expect((await people(page)).p10.frame).toBe(frame)
  }
}

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`系统 ${reducedMotion}：动画默认开启，关动画仍可招募派岗，偏好持久化`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    await boot(page)
    await checkPlayback(page, true)
    await openPanel(page, 'settings')
    await expect(page.locator('[data-motion=on]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('[data-motion=off]').click()
    await closePanel(page)
    await checkPlayback(page, false)

    const initialIds = Object.keys(await people(page))
    await page.locator('#home-recruit').click()
    await expect.poll(async () => Object.keys(await people(page)).length).toBe(initialIds.length + 1)
    const resident = (await snapshot(page)).residents.find(p => !initialIds.includes(p.id))!
    const origin = (await people(page))[resident.id]
    const water = (await snapshot(page)).rooms.find(r => r.kind === 'water')!
    await openPanel(page, 'people')
    await page.locator(`[data-resident="${resident.id}"]`).first().click()
    await page.locator('[data-action=assign-picker]').click()
    await page.locator(`[data-assign-room="${water.id}"]`).click()
    await expect.poll(async () => (await people(page))[resident.id]).toMatchObject({
      targetRoomId: water.id, playing: false, state: 'work',
    })
    expect((await people(page))[resident.id].worldY).toBeGreaterThan(origin.worldY)

    await boot(page)
    await checkPlayback(page, false)
    expect((await people(page))[resident.id].targetRoomId).toBe(water.id)
    await openPanel(page, 'settings')
    await expect(page.locator('[data-motion=off]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('[data-motion=system]').click()
    await checkPlayback(page, reducedMotion === 'no-preference')
    await page.emulateMedia({ reducedMotion: reducedMotion === 'reduce' ? 'no-preference' : 'reduce' })
    await checkPlayback(page, reducedMotion === 'reduce')
    await page.locator('[data-motion=on]').click()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await checkPlayback(page, true)
  })
}

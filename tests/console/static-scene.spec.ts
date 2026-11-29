import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { decodeSave } from '../../src/storage/codec'
import { boot, closePanel, hit, layout, openPanel, snapshot, visiblePoint } from '../browser/helpers'

async function scene(page: Page) {
  return JSON.parse((await page.locator('#world').getAttribute('data-layout'))!)
}

test('静态场景随建造、训练和火情提交更新', async ({ page }) => {
  const file = await readFile(new URL('../fixtures/saves/training-v2.json', import.meta.url))
  const start = decodeSave(file.toString())
  await page.clock.setFixedTime(new Date(start.lastTick))
  await boot(page, '/dist-test-console/?qa=1')
  await openPanel(page, 'settings')
  await page.locator('[data-motion=off]').click()
  await page.locator('[data-import]').setInputFiles({ name: 'training.json', mimeType: 'application/json', buffer: file })
  await page.locator('[data-action=confirm-import]').click()
  await expect.poll(async () => (await scene(page)).anims.p12).toMatchObject({ state: 'train', playing: false })

  await openPanel(page, 'build')
  await page.locator('[data-build=lift]').click()
  // The Phaser layout is published after the DOM switches to placement mode.
  await expect.poll(async () => (await layout(page)).placing).toBe('lift')
  const sites = Object.values((await layout(page)).sites)
  const visible = await Promise.all(sites.map(point => visiblePoint(page, point)))
  expect(visible).toContain(true)
  await hit(page, sites[visible.indexOf(true)], false)
  await expect.poll(async () => (await snapshot(page)).rooms.length).toBe(start.rooms.length + 1)
  await expect.poll(async () => Object.keys((await scene(page)).rooms).length).toBe(start.rooms.length + 1)
  await closePanel(page)

  const roomId = start.residents.find(p => p.id === 'p12')!.roomId!
  const fire = await page.evaluate(id => window.shelterTest!({ type: 'triggerFire', roomId: id }), roomId)
  expect(fire.ok).toBe(true)
  await expect.poll(async () => (await scene(page)).fires[roomId]?.activeFlames).toBeGreaterThan(0)
  await expect.poll(async () => (await scene(page)).anims.p12.state).toBe('firefight')
  expect((await page.evaluate(() => window.shelterTest!({ type: 'advanceTime', seconds: 600, mode: 'offline' }))).ok).toBe(true)
  await expect.poll(async () => (await scene(page)).fires[roomId]).toBeUndefined()
  await expect.poll(async () => (await scene(page)).anims.p12).toMatchObject({ state: 'idle', playing: false })
  expect((await snapshot(page)).residents.find(p => p.id === 'p12')!.trainingSeconds).toBeGreaterThan(120)
})

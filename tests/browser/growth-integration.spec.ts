import { expect, test } from '@playwright/test'
import { createGame, perform } from '../../src/systems/game'
import { encodeSave } from '../../src/storage/codec'
import { boot, openPanel, snapshot } from './helpers'

test('真实档案穿戴、训练领取与卸下均可在立即重开后恢复', async ({ page }) => {
  const start = 1_800_000_000_000
  const state = createGame(start)
  const resident = state.residents[0]
  const gym = perform(state, { type: 'build', kind: 'strengthRoom', x: 3, y: 0 })
  expect(gym.ok).toBe(true)
  expect(perform(state, { type: 'assign', residentId: resident.id, roomId: gym.roomId! }).ok).toBe(true)
  resident.stats.S = 4
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'practice.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(state)),
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  async function profile() {
    await openPanel(page, 'people')
    await page.locator(`[data-resident="${resident.id}"]`).first().click()
  }
  await profile()
  await page.locator('[data-action="equip"]').click()
  await expect.poll(async () => (await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBe(resident.id)
  await page.clock.setFixedTime(new Date(start + 300_000))
  await boot(page)
  expect((await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBe(resident.id)
  await profile()
  await page.locator(`[data-claim-training="${resident.id}"]`).click()
  await expect.poll(async () => (await snapshot(page)).residents[0].stats.S).toBe(5)
  await boot(page)
  expect((await snapshot(page)).residents[0]).toMatchObject({ trainingSeconds: 0, stats: { S: 5 } })
  await profile()
  await expect(page.locator(`[data-claim-training="${resident.id}"]`)).toHaveCount(0)
  await page.locator('[data-action="unequip"]').click()
  await expect.poll(async () => (await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBeNull()
  await boot(page)
  expect((await snapshot(page)).items.find(item => item.kind === 'workGloves')!.holderId).toBeNull()
})

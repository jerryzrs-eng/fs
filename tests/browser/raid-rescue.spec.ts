import { expect, test, type Page } from '@playwright/test'
import { advance, createGame, populationCap } from '../../src/systems/game'
import { defeatResident } from '../../src/systems/combat'
import { makeResident } from '../../src/systems/people'
import { startRaid } from '../../src/systems/raids'
import { decodeSave, encodeSave } from '../../src/storage/codec'
import { boot, closePanel, openPanel, snapshot } from './helpers'

function occupiedGeneratorSave() {
  const state = createGame(2 ** 40 + 731)
  state.tutorial = 99
  while (state.residents.length < populationCap(state)) state.residents.push(makeResident(state))
  state.peakPopulation = state.residents.length
  for (const resident of state.residents) defeatResident(state, resident)
  const generator = state.rooms.find(room => room.kind === 'power')!
  for (const room of state.rooms) room.progress = Number(room === generator)
  state.resources.credits = 83
  expect(startRaid(state, 2).ok).toBe(true)
  for (let t = 0; t < 180 && !(state.raid?.phase === 'combat' && state.raid.roomId === generator.id); t++)
    advance(state, state.lastTick + 1000)
  expect(state.raid).toMatchObject({ phase: 'combat', roomId: generator.id })
  expect(state.residents).toHaveLength(8)
  const data = encodeSave(state)
  expect(decodeSave(data)).toEqual(state)
  return { state, data, generatorId: generator.id }
}

async function profile(page: Page, residentId: string) {
  await closePanel(page)
  await openPanel(page, 'people')
  await page.locator('[data-resident="' + residentId + '"]').first().click()
  await expect(page.locator('[data-care="' + residentId + '"]')).toBeVisible()
}

async function batches(page: Page) {
  await closePanel(page)
  await page.locator('[data-resource=power]').click()
  await page.getByRole('button', { name: '智能领取' }).click()
}

test('生产入口：83 券满床全灭，等待敌群离开电站后领取 8 券并常规复活', async ({ page }) => {
  test.setTimeout(100_000)
  const { state, data, generatorId } = occupiedGeneratorSave()
  const residentId = state.residents[0].id
  await page.clock.setFixedTime(state.lastTick)
  await boot(page)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({
    name: 'occupied-generator-v6.json', mimeType: 'application/json', buffer: Buffer.from(data),
  })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await profile(page, residentId)
  const revive = page.locator('[data-action=revive]')
  await expect(revive).toContainText('90 建设券')
  await expect(revive).toBeDisabled()
  await expect(page.locator('[data-action=emergencyRescue]')).toHaveCount(0)
  await batches(page)
  const collect = page.locator('[data-action=collect-batch]')
  await expect(collect).toBeDisabled()
  expect(await snapshot(page)).toEqual(state)

  // Only advance the foreground model's wall clock. Its normal timer publishes
  // the raid's real room transitions; no QA command changes the active raid.
  await page.bringToFront()
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe('visible')
  const departed = structuredClone(state)
  for (let t = 0; t < 300 && departed.raid; t++) advance(departed, departed.lastTick + 1000)
  expect(departed.raid).toBeNull()
  for (let t = state.lastTick; t < departed.lastTick;) {
    t = Math.min(departed.lastTick, t + 30_000)
    await page.clock.setFixedTime(t)
    await expect.poll(async () => (await snapshot(page)).lastTick).toBe(t)
  }
  expect(await snapshot(page)).toEqual(departed)
  await expect(collect).toBeEnabled()
  await collect.click()
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBe(91)
  await expect(collect).toBeDisabled()
  await profile(page, residentId)
  await expect(revive).toBeEnabled()
  await revive.click()
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBe(1)
  const saved = await snapshot(page)
  expect(saved.residents.filter(person => person.hp > 0).map(person => person.id)).toEqual([residentId])
  expect(saved.rooms.find(room => room.id === generatorId)?.progress).toBe(0)
  await page.reload()
  await expect.poll(() => page.evaluate(() => window.__shelterSnapshot?.())).toEqual(saved)
})

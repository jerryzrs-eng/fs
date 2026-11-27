import { expect, test } from '@playwright/test'
import { encodeSave } from '../../src/storage/codec'
import { capacity, createGame, perform } from '../../src/systems/game'
import { boot, closePanel, hit, layout, openPanel, snapshot, visiblePoint } from './helpers'

test('生产入口配对、接生、解锁感知训练室，下一代成年派岗领奖后重开', async ({ page, isMobile }) => {
  const start = 1_800_000_000_000
  const state = createGame(start)
  const quarters = state.rooms.find(room => room.kind === 'quarters')!
  const mother = state.residents.find(p => p.roomId === quarters.id)!
  const father = state.residents.find(p => p.sex === 'male')!
  expect(perform(state, { type: 'recruit' }).ok).toBe(true)
  expect(perform(state, { type: 'assign', residentId: father.id, roomId: quarters.id }).ok).toBe(true)
  state.resources.power = capacity(state).power

  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'seven-residents.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(state)),
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()

  async function profile(id: string) {
    await openPanel(page, 'people')
    await page.locator(`[data-resident="${id}"]`).first().click()
  }

  const perceptionRoom = page.locator('[data-build="perceptionRoom"]')
  await openPanel(page, 'build')
  await expect(perceptionRoom).toBeDisabled()
  await closePanel(page)

  await profile(mother.id)
  await page.locator('[data-action="open-quarters-pair"]').click()
  await page.locator(`[data-pair-father="${father.id}"]`).click()
  await page.locator('[data-action="confirm-pair"]').click()
  await expect.poll(async () => (await snapshot(page)).pairs).toEqual([
    { motherId: mother.id, fatherId: father.id, elapsedSeconds: 0 },
  ])
  await page.clock.setFixedTime(new Date(start + 60_000))
  const dueAt = start + 60_000 + 3 * 3600_000
  await expect.poll(async () => (await snapshot(page)).residents.find(p => p.id === mother.id)?.pregnancy)
    .toEqual({ fatherId: father.id, dueAt })
  await page.clock.setFixedTime(new Date(dueAt))
  await openPanel(page, 'people')
  await page.locator(`[data-give-birth="${mother.id}"]`).click()
  await expect.poll(async () => (await snapshot(page)).residents.length).toBe(8)

  await boot(page)
  const family = await snapshot(page)
  const child = family.residents.find(p => p.parents?.[0] === mother.id)!
  expect(child).toMatchObject({ parents: [mother.id, father.id], adultAt: dueAt + 3 * 3600_000 })
  expect(family.peakPopulation).toBe(8)
  await profile(child.id)
  await expect(page.locator('[data-action="assign-picker"]')).toBeDisabled()
  await closePanel(page)

  await openPanel(page, 'build')
  await expect(perceptionRoom).toBeEnabled()
  await perceptionRoom.click()
  await expect.poll(async () => Object.keys((await layout(page)).sites).length).toBeGreaterThan(0)
  const sites = Object.values((await layout(page)).sites)
  const visible = await Promise.all(sites.map(point => visiblePoint(page, point)))
  expect(visible).toContain(true)
  await hit(page, sites[visible.indexOf(true)], Boolean(isMobile))
  await expect.poll(async () => (await snapshot(page)).rooms.some(r => r.kind === 'perceptionRoom')).toBe(true)
  const trainingRoom = (await snapshot(page)).rooms.find(r => r.kind === 'perceptionRoom')!

  await page.clock.setFixedTime(new Date(child.adultAt!))
  await profile(child.id)
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator(`[data-assign-room="${trainingRoom.id}"]`).click()
  await expect.poll(async () => (await snapshot(page)).residents.find(p => p.id === child.id)?.roomId)
    .toBe(trainingRoom.id)

  await page.clock.setFixedTime(new Date(child.adultAt! + 3600_000))
  await page.locator(`[data-claim-training="${child.id}"]`).click()
  await expect.poll(async () => (await snapshot(page)).residents.find(p => p.id === child.id)?.stats.P)
    .toBe(child.stats.P + 1)
  await boot(page)
  expect((await snapshot(page)).residents.find(p => p.id === child.id)).toMatchObject({
    parents: [mother.id, father.id], roomId: trainingRoom.id, adultAt: null,
    trainingSeconds: 0, stats: { ...child.stats, P: child.stats.P + 1 },
  })
})

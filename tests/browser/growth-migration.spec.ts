import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { boot, openPanel, snapshot } from './helpers'
import { decodeSave, encodeSave } from '../../src/storage/codec'
import { capacity, createGame, perform } from '../../src/systems/game'

const start = 1_800_000_000_000

/** A v2 state with a powered strength room and one resident equipped + training. */
function growthSave(): string {
  const state = createGame(start)
  state.resources.power = capacity(state).power
  const built = perform(state, { type: 'build', kind: 'strengthRoom', x: 3, y: 0 })
  const gym = state.rooms.find((r) => r.id === built.roomId)!
  const person = state.residents[0]
  person.stats.S = 4
  perform(state, { type: 'assign', residentId: person.id, roomId: gym.id })
  perform(state, { type: 'equip', residentId: person.id })
  return encodeSave(state)
}

test('从设置导入 v1 存档得到可继续游玩的 v2，刷新后保持', async ({ page }) => {
  const buffer = await readFile(new URL('../fixtures/saves/starter-v1.json', import.meta.url))
  const expected = decodeSave(buffer.toString('utf8'))
  await page.clock.setFixedTime(new Date(expected.lastTick))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'starter-v1.json',
    mimeType: 'application/json',
    buffer,
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  const migrated = await snapshot(page)
  expect(migrated.version).toBe(2)
  expect(migrated.gear).toEqual({ kind: 'workGloves', holderId: null })
  expect(migrated.residents.every((p) => p.trainingSeconds === 0)).toBe(true)
  await boot(page)
  expect(await snapshot(page)).toEqual(migrated)
})

test('导入 v1 后通过设置导出规范 v2 信封', async ({ page }) => {
  const buffer = await readFile(new URL('../fixtures/saves/starter-v1.json', import.meta.url))
  const expected = decodeSave(buffer.toString('utf8'))
  await page.clock.setFixedTime(new Date(expected.lastTick))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'starter-v1.json',
    mimeType: 'application/json',
    buffer,
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await openPanel(page, 'settings')
  const downloadPromise = page.waitForEvent('download')
  await page.locator('[data-action="export"]').click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const envelope = JSON.parse(await readFile(path!, 'utf8'))
  expect(envelope.format).toBe('ridgepost.shelter')
  expect(envelope.schema).toBe(2)
  expect(envelope.state.version).toBe(2)
  expect(decodeSave(JSON.stringify(envelope))).toEqual(expected)
})

test('v2 成长档三天离线只准备一轮，装备持有人与进度在刷新后保持', async ({ page }) => {
  const saved = growthSave()
  const before = decodeSave(saved)
  const trainee = before.residents.find((p) => p.roomId && before.rooms.find((r) => r.id === p.roomId)?.kind === 'strengthRoom')!
  await page.clock.setFixedTime(new Date(start))
  await boot(page)
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'growth-v2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(saved),
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await page.clock.setFixedTime(new Date(start + 3 * 86400_000))
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect.poll(async () => (await snapshot(page)).residents.find((p) => p.id === trainee.id)!.trainingSeconds).toBe(300)
  const after = await snapshot(page)
  expect(after.gear.holderId).toBe(trainee.id)
  expect(after.residents.find((p) => p.id === trainee.id)!.trainingSeconds).toBe(300)
  // Repeated wake at the same cursor must not prepare a second round.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  expect(await snapshot(page)).toEqual(after)
  await boot(page)
  expect(await snapshot(page)).toEqual(after)
})

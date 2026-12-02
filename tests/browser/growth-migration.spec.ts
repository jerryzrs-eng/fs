import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { boot, openPanel, snapshot } from './helpers'
import { decodeSave } from '../../src/storage/codec'
for (const name of ['legacy-v0', 'starter-v1', 'incident-v1', 'training-v2', 'family-v3', 'equipment-v4', 'survival-v5']) {
  test(`从设置导入 ${name}，导出规范 v5，刷新与重新导入均保留原进度`, async ({ page }) => {
    const buffer = await readFile(new URL(`../fixtures/saves/${name}.json`, import.meta.url))
    const expected = decodeSave(buffer.toString('utf8'))
    await page.clock.setFixedTime(new Date(expected.lastTick))
    await boot(page)
    async function importFile(bytes: Buffer) {
      await openPanel(page, 'settings')
      await page.locator('input[data-import]').setInputFiles({
        name: `${name}.json`, mimeType: 'application/json', buffer: bytes,
      })
      await page.locator('[data-action="confirm-import"]').click()
      await expect(page.locator('#panels')).toBeHidden()
      expect(await snapshot(page)).toEqual(expected)
    }
    await importFile(buffer)
    await openPanel(page, 'settings')
    const download = page.waitForEvent('download')
    await page.locator('[data-action="export"]').click()
    const path = await (await download).path()
    const exported = await readFile(path!)
    expect(JSON.parse(exported.toString('utf8'))).toMatchObject({ format: 'ridgepost.shelter', schema: 6 })
    await boot(page)
    expect(await snapshot(page)).toEqual(expected)
    await importFile(exported)
  })
}
test('v2 成长档三天离线只准备一轮，装备持有人与进度在刷新后保持', async ({ page }) => {
  const saved = await readFile(new URL('../fixtures/saves/training-v2.json', import.meta.url), 'utf8')
  const before = decodeSave(saved)
  const start = before.lastTick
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
  await expect.poll(async () => (await snapshot(page)).residents.find((p) => p.id === trainee.id)!.trainingSeconds).toBe(240)
  const after = await snapshot(page)
  expect(after.items.find(item => item.kind === 'workGloves')!.holderId).toBe(trainee.id)
  expect(after.residents.find((p) => p.id === trainee.id)!.trainingSeconds).toBe(240)
  // Repeated wake at the same cursor must not prepare a second round.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  expect(await snapshot(page)).toEqual(after)
  await boot(page)
  expect(await snapshot(page)).toEqual(after)
})

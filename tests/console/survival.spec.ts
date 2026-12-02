import { expect, test } from '@playwright/test'
import { encodeSave } from '../../src/storage/codec'
import { createGame, perform } from '../../src/systems/game'
import { boot, openPanel, snapshot } from '../browser/helpers'

test('QA 面板可设置生命、增减医疗包、生成装备和指定生物，正式入口隔离', async ({page}) => {
  test.setTimeout(90_000)
  const now = 1_800_000_000_000
  await page.clock.setFixedTime(new Date(now))
  await boot(page, '/dist/?qa=1')
  const production = await snapshot(page)
  await boot(page, '/dist-test-console/?qa=1')
  const state = createGame(now)
  state.peakPopulation = 10
  expect(perform(state, {type:'build',kind:'medbay', x:3,y:0}).ok).toBe(true)
  const person = state.residents[0]
  expect(perform(state, {type:'equip',residentId:person.id}).ok).toBe(true)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(encodeSave(state))})
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await openPanel(page, 'settings')
  await page.locator('[data-action=advanced]').click()
  await page.locator('[data-action=open-test-console]').click()
  const panel = page.locator('#test-console')
  const act = (name: string) => panel.locator('[data-tc-action="' + name + '"]').click()
  await panel.locator('[data-tc-resident]').selectOption(person.id)
  await panel.locator('[data-tc-hp]').fill('1')
  await act('set-hp')
  await expect.poll(async () => (await snapshot(page)).residents[0].hp).toBe(1)
  await panel.locator('[data-tc-kits]').fill('4')
  await act('adjust-kits')
  await expect.poll(async () => (await snapshot(page)).medical.kits).toBe(4)
  await panel.locator('[data-tc-kits]').fill('-1')
  await act('adjust-kits')
  await expect.poll(async () => (await snapshot(page)).medical.kits).toBe(3)
  await panel.locator('[data-tc-item]').selectOption('beaconCaster')
  await act('generate-item')
  await expect.poll(async () => (await snapshot(page)).items.some(i => i.kind === 'beaconCaster')).toBe(true)
  const kitchen = state.rooms.find(r => r.kind === 'diner')!
  await panel.locator('[data-tc-room]').selectOption(kitchen.id)
  await panel.locator('[data-tc-enemy]').selectOption('shaleMite')
  await panel.locator('[data-tc-count]').fill('3')
  await act('trigger-infestation')
  await expect.poll(async () => (await snapshot(page)).incidents.find(i => i.roomId === kitchen.id)).toMatchObject({
    type:'infestation', enemies:[{kind:'shaleMite'},{kind:'shaleMite'},{kind:'shaleMite'}],
  })
  const saved = await snapshot(page)
  await boot(page, '/dist-test-console/?qa=1')
  expect(await snapshot(page)).toEqual(saved)
  await boot(page, '/dist/?qa=1')
  expect(await snapshot(page)).toEqual(production)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
  await expect(page.locator('#test-console')).toHaveCount(0)
})

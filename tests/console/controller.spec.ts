import { expect, test } from '@playwright/test'
import type { Controller, TestCommand } from '../../src/core/types'
import { boot, snapshot } from '../browser/helpers'

declare global {
  interface Window { shelterTest?: Controller['testCommand'] }
}

test('测试版命令经事务提交；同源正式版独立存档并剔除控制台', async ({ page }) => {
  const run = (command: TestCommand) => page.evaluate(cmd => window.shelterTest!(cmd), command)
  await boot(page, '/dist/?qa=1')
  const original = await snapshot(page)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
  await boot(page, '/dist-test-console/?qa=1')
  const result = await run({ type: 'setCredits', amount: 9123 })
  expect(result.ok).toBe(true)
  expect((await run({ type: 'generateResident' })).ok).toBe(true)
  const resident = (await snapshot(page)).residents.at(-1)!
  expect((await run({ type: 'setStat', residentId: resident.id, stat: 'C', value: 8 })).ok).toBe(true)
  expect((await run({ type: 'advanceTime', seconds: 181, mode: 'offline' })).ok).toBe(true)
  const room = original.rooms.find(r => r.kind === 'power')!
  expect((await run({ type: 'triggerFire', roomId: room.id })).ok).toBe(true)
  await boot(page, '/dist-test-console/?qa=1')
  const saved = await snapshot(page)
  expect(saved.resources.credits).toBe(9123)
  expect(saved.residents.at(-1)?.stats.C).toBe(8)
  expect(saved.incidents[0]?.roomId).toBe(room.id)
  expect((await run({ type: 'resetTestSave', confirm: true })).ok).toBe(true)
  expect((await snapshot(page)).residents.length).toBe(6)
  await boot(page, '/dist/?qa=1')
  expect((await snapshot(page)).started).toBe(original.started)
  expect((await snapshot(page)).resources.credits).toBe(original.resources.credits)
})

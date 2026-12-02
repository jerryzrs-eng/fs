import { expect, test, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { RULES } from '../../src/config/balance'
import { encodeSave } from '../../src/storage/codec'
import { startInfestation } from '../../src/systems/combat'
import { boot, closePanel, openPanel, snapshot } from './helpers'

type AudioStats = Record<string, number | string>
const readAudio = (page: Page) => page.evaluate(() => (window as unknown as {
  __presentationDiagnostics(): { resources: { audio: AudioStats } }
}).__presentationDiagnostics().resources.audio)
const start = 1_800_000_000_000
const url = '/?qa=1&presentation=v2'

test('V2 音频随落盘确认、换档与生命周期运行，动画关闭后仍播战斗结果', async ({ page, browser }, info) => {
  const evidence: Record<string, AudioStats> = {}
  await page.addInitScript(now => { Date.now = () => now }, start)
  await boot(page, url)
  evidence.locked = await readAudio(page)
  expect(evidence.locked.state).toBe('locked')
  expect(evidence.locked.decodes).toBe(0)
  await openPanel(page, 'settings')
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  await page.getByRole('slider', { name: '主音量' }).fill('37')
  await page.locator('[data-motion=off]').click()
  await closePanel(page)
  evidence.unlocked = await readAudio(page)
  const initial = await snapshot(page)
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key?) {
      if (this.name === 'saves' && key === 'current') throw new DOMException('测试写入失败', 'QuotaExceededError')
      return put.call(this, value, key)
    }
    Object.assign(window, { restoreAudioTestWrite: () => { IDBObjectStore.prototype.put = put } })
  })
  await page.locator('#home-recruit').click()
  await expect(page.locator('#toast')).toContainText('存档失败')
  evidence.failedWrite = await readAudio(page)
  expect(evidence.failedWrite['resident.recruit'] ?? 0).toBe(0)
  expect(await snapshot(page)).toEqual(initial)
  await page.evaluate(() => (window as unknown as { restoreAudioTestWrite(): void }).restoreAudioTestWrite())
  await page.locator('#home-recruit').click()
  await expect.poll(async () => (await readAudio(page))['resident.recruit']).toBe(1)

  const saved = await snapshot(page)
  const target = saved.rooms.find(r => r.kind === 'power')!
  expect(startInfestation(saved, target, 'shaleMite', 1).ok).toBe(true)
  const infestation = saved.incidents.find(i => i.type === 'infestation')!
  infestation.enemies[0].hp = 1
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'audio.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(saved)) })
  await page.locator('[data-action=confirm-import]').click()
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.combat')
  evidence.imported = await readAudio(page)
  expect(evidence.imported['alarm.invasion'] ?? 0).toBe(0)
  expect(evidence.imported['resident.recruit']).toBe(1)
  expect(await snapshot(page)).toEqual(saved)
  // Freeze the actual clock between steps. Rendering frames alone cannot generate a hit.
  expect(evidence.imported['enemy.hit'] ?? 0).toBe(0)
  await page.evaluate(now => { Date.now = () => now }, start + RULES.combat.roundSeconds * 1000)
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  await expect.poll(async () => (await readAudio(page))['combat.win']).toBe(1)
  evidence.victory = await readAudio(page)
  expect(evidence.victory['enemy.hit']).toBe(1)
  expect(evidence.victory['resident.attack']).toBe(1)
  expect((await snapshot(page)).incidents).toEqual([])

  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect.poll(async () => (await readAudio(page)).state).toBe('suspended')
  evidence.suspended = await readAudio(page)
  expect(evidence.suspended.decodedBytes).toBe(0)
  expect(evidence.suspended.voices).toBe(0)
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await openPanel(page, 'settings')
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  evidence.returned = await readAudio(page)
  expect(evidence.returned['combat.win']).toBe(1)
  expect(evidence.returned['resident.attack']).toBe(1)
  expect(evidence.returned.decodedBytes).toBeLessThanOrEqual(evidence.returned.maxDecodedBytes as number)
  await page.locator('#presentation-mode').selectOption('classic')
  evidence.classic = await readAudio(page)
  expect(evidence.classic.voices).toBe(0)
  expect(evidence.classic.decodedBytes).toBe(0)
  await page.locator('#presentation-mode').selectOption('v2')
  await expect(page.getByRole('slider', { name: '主音量' })).toHaveValue('37')
  expect((await readAudio(page))['combat.win'] ?? 0).toBe(0)
  await page.getByLabel('静音', { exact: true }).check()
  expect((await readAudio(page)).nodes).toBe(0)
  if (process.env.PRESENTATION_AUDIO_EVIDENCE) {
    const dir = 'docs/evidence/presentation-v2/audio'
    await mkdir(dir, { recursive: true })
    await writeFile(dir + '/' + info.project.name + '.json', JSON.stringify({ browser: browser.version(), platform: process.platform, evidence }, null, 2) + '\n')
  }
})

test('V2 音频接口不可用时可继续经营', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { value: undefined })
    Object.defineProperty(window, 'webkitAudioContext', { value: undefined })
  })
  await boot(page, url)
  const population = (await snapshot(page)).residents.length
  await page.locator('#home-recruit').click()
  await expect.poll(async () => (await snapshot(page)).residents.length).toBe(population + 1)
  expect((await readAudio(page)).nodes).toBe(0)
})

import { expect, test, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { RAID, RULES } from '../../src/config/balance'
import { encodeSave } from '../../src/storage/codec'
import { perform, receiveItem } from '../../src/systems/game'
import { startInfestation } from '../../src/systems/combat'
import { boot, closePanel, openPanel, snapshot } from './helpers'

type AudioStats = Record<string, number | string>
const readAudio = (page: Page) => page.evaluate(() => (window as unknown as {
  __presentationDiagnostics(): { resources: { audio: AudioStats } }
}).__presentationDiagnostics().resources.audio)
const start = 1_800_000_000_000
const url = '/?qa=1&presentation=classic'

test('共用音频在事务提交后播放，换档和前后台静默重同步，关闭动画后仍播战斗结果', async ({ page, browser }, info) => {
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
  await expect.poll(async () => (await readAudio(page))['enemy.hit']).toBe(1)
  await expect.poll(async () => (await readAudio(page))['resident.attack']).toBe(1)
  evidence.victory = await readAudio(page)
  expect(evidence.victory['enemy.hit']).toBe(1)
  expect(evidence.victory['resident.attack']).toBe(1)
  expect((await snapshot(page)).incidents).toEqual([])

  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect.poll(async () => (await readAudio(page)).state).toBe('suspended')
  await expect.poll(async () => (await readAudio(page)).contextState).toBe('absent')
  evidence.suspended = await readAudio(page)
  expect(evidence.suspended.decodedBytes).toBe(0)
  expect(evidence.suspended.voices).toBe(0)
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await openPanel(page, 'settings')
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  evidence.returned = await readAudio(page)
  expect(evidence.returned.contextState).toBe('running')
  expect(evidence.returned['combat.win']).toBe(1)
  expect(evidence.returned['resident.attack']).toBe(1)
  expect(evidence.returned.decodedBytes).toBeLessThanOrEqual(evidence.returned.maxDecodedBytes as number)
  const beforeSwitch = await snapshot(page)
  await page.locator('#presentation-mode').selectOption('v2')
  await expect(page.getByRole('slider', { name: '主音量' })).toHaveValue('37')
  evidence.v2 = await readAudio(page)
  expect(evidence.v2.state).toBe('running')
  expect(evidence.v2.music).toBe('music.daily')
  expect(evidence.v2['music.daily']).toBe(evidence.returned['music.daily'])
  expect(evidence.v2['combat.win']).toBe(1)
  await page.locator('#presentation-mode').selectOption('classic')
  expect((await readAudio(page))['music.daily']).toBe(evidence.v2['music.daily'])
  expect(await snapshot(page)).toEqual(beforeSwitch)
  await page.getByLabel('静音', { exact: true }).check()
  expect((await readAudio(page)).nodes).toBe(0)
  if (process.env.PRESENTATION_AUDIO_EVIDENCE) {
    const dir = 'docs/unified/evidence/audio'
    await mkdir(dir, { recursive: true })
    await writeFile(dir + '/' + info.project.name + '.json', JSON.stringify({ browser: browser.version(), platform: process.platform, evidence }, null, 2) + '\n')
  }
})

test('音频接口不可用时可继续经营', async ({ page }) => {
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

test('正式外袭警报、接近、攻门、破门、战斗、修复和实领战果在两模式切换中逐次播放', async ({ page }, info) => {
  test.setTimeout(130_000)
  await page.addInitScript(now => { Date.now = () => now }, start)
  await boot(page,url)
  await openPanel(page,'settings')
  const saved = await snapshot(page)
  saved.tutorial = 99
  saved.peakPopulation = RAID.minPopulation
  saved.raidCooldown = 0
  saved.seed = 1972
  const gate = saved.rooms.find(r => r.kind === 'entrance')!
  const guard = saved.residents.find(p => p.roomId === gate.id)!
  expect(perform(saved,{type:'equipItem',residentId:guard.id,itemId:saved.items[0].id}).ok).toBe(true)
  expect(receiveItem(saved,'beaconCaster').ok).toBe(true)
  expect(perform(saved,{type:'equipItem',residentId:guard.id,itemId:saved.items.at(-1)!.id}).ok).toBe(true)
  await page.locator('[data-import]').setInputFiles({name:'gate-audio.json', mimeType:'application/json', buffer:Buffer.from(encodeSave(saved))})
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  const cue = (sound:string) => expect.poll(async () => (await readAudio(page))[sound] ?? 0).toBe(1)
  async function moveClock(seconds:number) {
    const now = start + seconds * 1000
    await page.evaluate(time => { Date.now = () => time },now)
    await expect.poll(async () => (await snapshot(page)).lastTick).toBe(now)
  }
  await moveClock(1)
  await cue('alarm.raid')
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.combat')
  const raid = (await snapshot(page)).raid!
  expect(raid.enemies).toHaveLength(1)
  await openPanel(page,'settings')
  await page.locator('#presentation-mode').selectOption('v2')
  await page.locator('[data-motion=off]').click()
  await closePanel(page)
  await moveClock(1 + Math.ceil(RAID.warningSeconds / 2))
  await cue('raid.approach')
  const attackAt = 1 + RAID.warningSeconds
  await moveClock(attackAt + 1)
  await cue('gate.impact')
  const breachAt = attackAt + Math.ceil(raid.gateMaxHp / RAID.gateDamage)
  await moveClock(breachAt)
  await cue('gate.breach')
  await moveClock(breachAt + RULES.combat.roundSeconds)
  await cue('resident.attack')
  await cue('enemy.hit')
  await cue('enemy.attack')
  await cue('resident.hit')
  await moveClock(breachAt + 4 * RULES.combat.roundSeconds)
  await cue('combat.win')
  await cue('gate.repair')
  await expect.poll(async () => (await readAudio(page)).music).toBe('music.daily')
  await page.locator('.guide-main').click()
  await page.locator('[data-claim-raid]').click()
  await cue('voucher.gain')
  await openPanel(page,'settings')
  await page.locator('#presentation-mode').selectOption('classic')
  await cue('alarm.raid')
  await cue('combat.win')
  await cue('gate.repair')
  if (process.env.PRESENTATION_AUDIO_EVIDENCE) {
    const dir = 'docs/unified/evidence/audio'
    await mkdir(dir, { recursive:true })
    await writeFile(dir + '/raid-' + info.project.name + '.json', JSON.stringify(await readAudio(page),null,2) + '\n')
  }
})

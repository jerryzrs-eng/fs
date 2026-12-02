import { mkdir, writeFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { ENTRANCE_LEVELS, RAID, RULES } from '../../src/config/balance'
import { encodeSave } from '../../src/storage/codec'
import type { State } from '../../src/core/types'
import { createGame, perform, receiveItem } from '../../src/systems/game'
import { startRaid } from '../../src/systems/raids'
import { boot, closePanel, openPanel, snapshot } from './helpers'
import { test } from './offline-site'

test.use({ video: process.env.DEFENSE_EVIDENCE ? { mode: 'on', size: { width: 956, height: 440 } } : 'off' })

async function load(page: Page, s: State, url?: string) {
  await page.clock.setFixedTime(s.lastTick)
  await boot(page, url)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'defense.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(s)) })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
}

test('生产入口：预警中调防，门破后反击，离线重开领取战果并升级大门', async ({ page, offlineSite }) => {
  test.setTimeout(150_000)
  const now = 1_800_000_000_000
  const s = createGame(now)
  s.tutorial = 99
  const gate = s.rooms.find(r => r.kind === 'entrance')!
  const support = s.residents.find(r => r.roomId !== gate.id)!
  const guard = s.residents.find(r => r.roomId === gate.id)!
  expect(perform(s, { type: 'equipItem', itemId: s.items[0].id, residentId: guard.id }).ok).toBe(true)
  expect(receiveItem(s, 'beaconCaster').ok).toBe(true)
  expect(perform(s, { type: 'equipItem', itemId: s.items.at(-1)!.id, residentId: support.id }).ok).toBe(true)
  expect(startRaid(s, 1).ok).toBe(true)

  await load(page, s, offlineSite.url)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
  await expect(page.locator('.guide-main')).toContainText('外袭预警')

  for (const [motion, quality] of [['off','economy'], ['on','high'], ['system','balanced']]) {
    await openPanel(page, 'settings')
    await page.locator('[data-motion="' + motion + '"]').click()
    await page.locator('[data-quality="' + quality + '"]').click()
    await closePanel(page)
    await expect(page.locator('.guide-main')).toContainText('外袭预警')
  }
  await page.locator('.guide-main').click()
  const controls = page.locator('[data-garrison]')
  await expect(controls).toContainText('正式驻守 1 / 2')
  await expect(controls.locator('[data-gate-upgrade]')).toBeDisabled()
  await page.locator('[data-action=assign-picker]').click()
  await page.locator('[data-assign-person="' + support.id + '"]').click()
  await expect(controls).toContainText('正式驻守 2 / 2')

  await page.clock.setFixedTime(now + RAID.warningSeconds * 1000)
  await expect.poll(async () => (await snapshot(page)).raid?.phase).toBe('breaching')
  const breachAt = RAID.warningSeconds + Math.ceil(ENTRANCE_LEVELS[0].hp / RAID.gateDamage)
  await page.clock.setFixedTime(now + breachAt * 1000)
  await expect(page.locator('[data-incident=raid]')).toBeVisible()
  await expect(page.locator('[data-gate-upgrade]')).toBeDisabled()
  await page.clock.setFixedTime(now + (breachAt + RULES.combat.roundSeconds * 3) * 1000)
  const claim = page.locator('[data-claim-raid]')
  await expect(claim).toBeVisible()
  const before = await snapshot(page)
  await expect(page.locator('html')).toHaveAttribute('data-offline', 'ready')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await offlineSite.stop()
  await boot(page, offlineSite.url)
  await page.locator('.guide-main').click()
  expect((await snapshot(page)).raidRewards).toEqual(before.raidRewards)
  await claim.click()
  await expect(claim).toHaveCount(0)
  expect((await snapshot(page)).resources.credits).toBe(before.resources.credits + RAID.credits)
  await controls.locator('[data-gate-upgrade]').click()
  await expect(controls).toContainText('正式驻守 2 / 4')
  const after = await snapshot(page)
  expect(after.raidRewards).toEqual([])
  expect(after.resources.credits).toBe(before.resources.credits + RAID.credits - ENTRANCE_LEVELS[1].cost)
})

test('窄横屏和锁竖屏：触控调防、警报和预警中换装', async ({ page, isMobile }) => {
  test.skip(!isMobile, '需要触屏横屏设备')
  test.setTimeout(120_000)
  const s = createGame(1_800_000_000_000)
  s.tutorial = 99
  const gate = s.rooms.find(r => r.kind === 'entrance')!
  const guard = s.residents.find(r => r.roomId === gate.id)!
  expect(perform(s, { type: 'equipItem', itemId: s.items[0].id, residentId: guard.id }).ok).toBe(true)
  expect(receiveItem(s, 'arcCarbine').ok).toBe(true)
  const weapon = s.items.at(-1)!
  expect(startRaid(s, 2).ok).toBe(true)
  await load(page, s)
  await page.setViewportSize({ width: 740, height: 360 })
  await page.locator('.guide-main').tap()
  await expect(page.locator('[data-gate-upgrade]')).toBeDisabled()
  await page.locator('[data-resident="' + guard.id + '"]').tap()
  await page.locator('[data-slot="weapon"]').tap()
  await page.locator('[data-item-id="' + weapon.id + '"]').tap()
  await page.locator('[data-action=equip-here]').tap()
  await expect.poll(async () => (await snapshot(page)).items.find(i => i.id === weapon.id)?.holderId).toBe(guard.id)
  await closePanel(page)
  await page.setViewportSize({ width: 440, height: 956 })
  await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
  await page.locator('.guide-main').tap()
  await expect(page.locator('[data-garrison]')).toContainText('正式驻守 1 / 2')
  await page.locator('[data-action=assign-picker]').tap()
  await page.locator('[data-assign-person="' + s.residents[0].id + '"]').tap()
  await expect(page.locator('[data-garrison]')).toContainText('正式驻守 2 / 2')
})

test.describe('实录', () => {
  test('实录预警、破门和守卫击退敌群', async ({ page }, info) => {
    test.skip(!process.env.DEFENSE_EVIDENCE || info.project.name !== 'landscape-chromium', '手动重录')
    const directory = 'docs/evidence/v033-defense'
    await mkdir(directory, { recursive: true })
    const now = 1_800_000_000_000
    const s = createGame(now)
    s.tutorial = 99
    const gate = s.rooms.find(r => r.kind === 'entrance')!
    const guard = s.residents.find(r => r.roomId === gate.id)!
    expect(perform(s, { type: 'equipItem', itemId: s.items[0].id, residentId: guard.id }).ok).toBe(true)
    expect(receiveItem(s, 'beaconCaster').ok).toBe(true)
    expect(perform(s, { type: 'equipItem', itemId: s.items.at(-1)!.id, residentId: guard.id }).ok).toBe(true)
    expect(startRaid(s, 1).ok).toBe(true)
    s.raid!.remaining = 2
    await load(page, s)
    await page.locator('.guide-main').tap()
    const samples = []
    const end = 2 + Math.ceil(s.raid!.gateMaxHp / RAID.gateDamage) + 8
    for (let sec = 0; sec <= end; sec++) {
      await page.clock.setFixedTime(now + sec * 1000)
      await expect.poll(async () => (await snapshot(page)).lastTick).toBe(now + sec * 1000)
      const state = await snapshot(page)
      samples.push({ sec, phase: state.raid?.phase ?? 'idle', gateHp: state.raid?.gateHp ?? ENTRANCE_LEVELS[gate.level - 1].hp,
        guardHp: state.residents.find(p => p.id === guard.id)!.hp, enemies: state.raid?.enemies ?? [], pendingRewards: state.raidRewards })
      if (state.raid?.phase === 'combat') await page.locator('[data-incident=raid]').scrollIntoViewIfNeeded()
      if (state.raidRewards.length) break
    }
    expect(samples.at(-1)?.pendingRewards.length).toBe(1)
    await writeFile(directory + '/timeline.json', JSON.stringify({ viewport: '956x440', modelStart: now, seed: s.seed, samples }, null, 2) + '\n')
    const video = page.video()!
    await page.close()
    await video.saveAs(directory + '/gate-defense.webm')
  })
})

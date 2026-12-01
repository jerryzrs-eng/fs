import { expect, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { RULES } from '../../src/config/balance'
import type { Action, InfestationIncident, State } from '../../src/core/types'
import { decodeSave, encodeSave } from '../../src/storage/codec'
import { advance, createGame, perform, receiveItem } from '../../src/systems/game'
import { startInfestation } from '../../src/systems/combat'
import { boot, closePanel, openPanel, snapshot } from './helpers'
import { test } from './offline-site'

test.use({ video: process.env.SURVIVAL_EVIDENCE ? { mode: 'on', size: { width: 956, height: 440 } } : 'off' })

const start = 1_800_000_000_000
const evidence = 'docs/evidence/v032-survival'
function apply(s: State, action: Action) {
  const result = perform(s, action)
  if (!result.ok) throw new Error(JSON.stringify(action) + ' · ' + result.message)
}
function drill(now = start, count = 2) {
  const s = createGame(now)
  s.tutorial = 99
  s.peakPopulation = 10
  const kitchen = s.rooms.find(r => r.kind === 'diner')!
  const [guard, second, cook, medic] = s.residents
  apply(s, { type: 'build', kind: 'medbay', x: 3, y: 0 })
  const medbay = s.rooms.find(r => r.kind === 'medbay')!
  apply(s, { type: 'assign', residentId: medic.id, roomId: medbay.id })
  apply(s, { type: 'equipItem', residentId: cook.id, itemId: s.items[0].id })
  expect(receiveItem(s, 'arcCarbine').ok).toBe(true)
  apply(s, { type: 'equipItem', residentId: guard.id, itemId: s.items.at(-1)!.id })
  medbay.progress = 1
  cook.hp = 1
  expect(startInfestation(s, kitchen, 'glowMoth', count).ok).toBe(true)
  return { s, kitchen, medbay, guard, second, cook, medic }
}
async function load(page: Page, state: State, url?: string) {
  await page.clock.setFixedTime(new Date(state.lastTick))
  await boot(page, url)
  await openPanel(page, 'settings')
  await page.locator('[data-import]').setInputFiles({ name: 'survival.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(state)) })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
  expect(await snapshot(page)).toEqual(state)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
}
async function profile(page: Page, id: string) {
  await closePanel(page)
  await openPanel(page, 'people')
  await page.locator('[data-resident="' + id + '"]').first().click()
}
async function alarm(page: Page) {
  await closePanel(page)
  await page.locator('.guide-main').click()
  await expect(page.locator('[data-incident=infestation]')).toBeVisible()
}
async function send(page: Page, id: string) {
  await page.locator('[data-action=assign-picker]').click()
  await page.locator('[data-assign-person="' + id + '"]').click()
}
async function exportFromUI(page: Page) {
  await closePanel(page)
  await openPanel(page, 'settings')
  const download = page.waitForEvent('download')
  await page.locator('[data-action=export]').click()
  const bytes = await readFile((await (await download).path())!)
  await closePanel(page)
  return decodeSave(bytes.toString('utf8'))
}
async function doubleDispatch(page: Page, selector: string) {
  await page.locator(selector).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
}
async function scene(page: Page) {
  return page.locator('#world').evaluate(el => JSON.parse(el.dataset.layout!))
}
async function failWrites(page: Page) {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key?) {
      if (this.name === 'saves' && key === 'current') throw new DOMException('模拟设备写满', 'QuotaExceededError')
      return put.call(this, value, key)
    }
    Object.defineProperty(window, 'restoreSurvivalWrite', { value: () => { IDBObjectStore.prototype.put = put }, configurable: true })
  })
}
async function restoreWrites(page: Page) {
  await page.evaluate(() => (window as unknown as {restoreSurvivalWrite(): void}).restoreSurvivalWrite())
}

test('生产入口战斗与医疗：事务回滚、增援撤出、收取治疗、复活、停服后冷启动', async ({ page, context, offlineSite }) => {
  test.setTimeout(160_000)
  const { s, kitchen, medbay, guard, second, cook, medic } = drill()
  await load(page, s, offlineSite.url)
  await alarm(page)
  await expect(page.locator('[data-enemy-id]')).toHaveCount(2)

  await failWrites(page)
  const round = start + RULES.combat.roundSeconds * 1000
  await page.clock.setFixedTime(new Date(round))
  await expect(page.locator('#toast')).toContainText('存档失败')
  expect(await snapshot(page)).toEqual(s)
  await restoreWrites(page)
  const settled = structuredClone(s)
  advance(settled, round)
  await expect.poll(() => snapshot(page)).toEqual(settled)
  expect(settled.residents.find(r => r.id === cook.id)?.hp).toBe(0)
  expect(settled.items.find(i => i.kind === 'workGloves')?.holderId).toBe(cook.id)
  expect(await exportFromUI(page)).toEqual(settled)
  await boot(page, offlineSite.url)
  expect(await snapshot(page)).toEqual(settled)
  await alarm(page)
  await send(page, second.id)
  await expect.poll(async () => (await snapshot(page)).residents.find(r => r.id === second.id)?.roomId).toBe(kitchen.id)
  await page.locator('[data-withdraw="' + second.id + '"]').click()
  await expect.poll(async () => (await snapshot(page)).residents.find(r => r.id === second.id)?.roomId).toBe(null)
  await send(page, guard.id)
  await expect.poll(async () => (await snapshot(page)).residents.find(r => r.id === guard.id)?.roomId).toBe(kitchen.id)
  const expected = await snapshot(page)
  const finish = start + 24_000
  advance(expected, finish)
  expect(expected.incidents).toEqual([])
  await page.clock.setFixedTime(new Date(finish))
  await expect.poll(() => snapshot(page)).toEqual(expected)

  await profile(page, medic.id)
  await page.locator('[data-room="' + medbay.id + '"]').click()
  await page.locator('[data-action=collect]').click()
  await expect.poll(async () => (await snapshot(page)).medical.kits).toBeGreaterThan(0)
  await profile(page, cook.id)
  const before = await snapshot(page)
  await failWrites(page)
  await page.locator('[data-action=revive]').click()
  await expect(page.locator('#toast')).toContainText('存档失败')
  expect(await snapshot(page)).toEqual(before)
  await restoreWrites(page)
  await doubleDispatch(page, '[data-action=revive]')
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBe(before.resources.credits - RULES.medical.reviveCost)
  expect((await snapshot(page)).residents.find(r => r.id === cook.id)?.roomId).toBe(null)
  await doubleDispatch(page, '[data-action=heal]')
  await expect.poll(async () => (await snapshot(page)).medical.kits).toBe(before.medical.kits - 1)
  const after = await snapshot(page)
  expect(after.residents.find(r => r.id === cook.id)!.hp).toBeGreaterThan(RULES.medical.healHP)
  expect(after.items).toEqual(s.items)
  expect(await exportFromUI(page)).toEqual(after)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.close()
  await offlineSite.stop()
  const reopened = await context.newPage()
  await reopened.clock.setFixedTime(new Date(finish))
  await boot(reopened, offlineSite.url)
  expect(await snapshot(reopened)).toEqual(after)
  await profile(reopened, cook.id)
  await expect(reopened.locator('[data-action=heal]')).toBeDisabled()
})

test('动画与画质三档中的战斗可推进；后台三天只推进已发生入侵的前 180 秒', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile, '横屏触摸与旋转布局在移动配置运行')
  test.setTimeout(135_000)
  const { s, kitchen, cook } = drill()
  const event = s.incidents[0] as InfestationIncident
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await load(page, s)
  let time = start
  for (const [motion, quality] of [['off','economy'], ['system','balanced'], ['on','high']]) {
    if (quality === 'high') await page.setViewportSize({ width: 740, height: 360 })
    await closePanel(page)
    await openPanel(page, 'settings')
    await page.locator('[data-motion="' + motion + '"]').tap()
    await page.locator('[data-quality="' + quality + '"]').tap()
    await closePanel(page)
    time += RULES.combat.roundSeconds * 1000
    await page.clock.setFixedTime(new Date(time))
    await expect.poll(async () => (await snapshot(page)).lastTick).toBe(time)
    await expect.poll(async () => (await scene(page)).battles[kitchen.id]?.enemies?.map((e: {id:string}) => e.id)).toEqual(event.enemies.map(e => e.id))
    if (motion === 'off') {
      await expect.poll(async () => (await scene(page)).anims[cook.id]?.state).toBe('dead')
      await expect.poll(async () => (await scene(page)).anims[cook.id]?.playing).toBe(false)
    }
  }
  await page.setViewportSize({ width: 440, height: 956 })
  await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
  await alarm(page)
  await expect(page.locator('[data-enemy-id]')).toHaveCount(2)
  const before = await snapshot(page)
  const future = time + 3 * 86_400_000
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true})))
  await page.clock.setFixedTime(new Date(future))
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true})))
  const expected = structuredClone(before)
  advance(expected, future, true)
  await expect.poll(() => snapshot(page)).toEqual(expected)
  const frozen = expected.incidents[0] as InfestationIncident
  expect(frozen.elapsedSeconds).toBe((before.incidents[0] as InfestationIncident).elapsedSeconds + 180)
  expect(frozen.enemies.map(e => e.id)).toEqual(event.enemies.map(e => e.id))
  await boot(page)
  expect(await snapshot(page)).toEqual(expected)
  if (process.env.SURVIVAL_EVIDENCE && browserName === 'chromium') {
    await mkdir(evidence, {recursive:true})
    await alarm(page)
    await page.screenshot({path: evidence + '/battle-portrait.png'})
  }
})

test.describe('生物入侵连续录像', () => {
  test('真实时间的战斗警报、居民和生物交战、房间恢复', async ({ page }, info) => {
    test.skip(!process.env.SURVIVAL_EVIDENCE || info.project.name !== 'landscape-chromium', '由证据采集命令在移动 Chromium 中录制')
    test.setTimeout(100_000)
    await mkdir(evidence, { recursive: true })
    await boot(page)
    await openPanel(page, 'settings')
    const { s, cook, guard, kitchen } = drill(Date.now(), 4)
    cook.hp = 48
    apply(s, { type: 'assign', residentId: cook.id, roomId: null })
    // A mixed group in the imported combat save exercises both original creature atlases.
    const encounter = s.incidents[0] as InfestationIncident
    for (const i of [1,3]) encounter.enemies[i] = { id: encounter.enemies[i].id, kind: 'shaleMite', hp: 5 }
    const bytes = Buffer.from(encodeSave(s))
    await page.locator('[data-import]').setInputFiles({name:'room-battle.json',mimeType:'application/json',buffer:bytes})
    await page.locator('[data-action=confirm-import]').click()
    await expect(page.locator('#panels')).toBeHidden()
    expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
    await alarm(page)
    await page.screenshot({path:evidence + '/room-alert.png', scale:'device'})
    await page.locator('[data-action=focus]').click()
    await closePanel(page)
    for (let i = 0; i < 2; i++) await page.locator('[data-camera=plus]').click()
    await expect.poll(async () => (await scene(page)).battles[kitchen.id]?.enemies?.length).toBeGreaterThan(0)
    await alarm(page)
    await send(page, cook.id)
    await send(page, guard.id)
    await closePanel(page)
    await expect.poll(async () => (await scene(page)).anims[guard.id]?.state).toBe('combat')
    await page.screenshot({path:evidence + '/room-battle.png', scale:'device'})
    const samples: { elapsed: number; guards: number[]; enemies: number[]; poses: string[] }[] = []
    await expect.poll(async () => {
      const view = await scene(page)
      const state = await snapshot(page)
      const event = state.incidents.find(i => i.type === 'infestation' && i.roomId === kitchen.id) as InfestationIncident | undefined
      samples.push({
        elapsed: (state.lastTick - s.lastTick) / 1000,
        guards: [cook, guard].map(p => state.residents.find(r => r.id === p.id)!.hp),
        enemies: event?.enemies.map(e => e.hp) ?? [],
        poses: (view.battles[kitchen.id]?.enemies ?? []).map((e: {pose:string,frame:string}) => e.pose + '/' + e.frame),
      })
      return !event
    }, {timeout:45_000, intervals:[180]}).toBe(true)
    expect(samples.length).toBeGreaterThan(3)
    expect(samples.some(sample => sample.guards[0] < cook.hp || sample.guards[1] < guard.hp)).toBe(true)
    expect(samples.some(sample => sample.enemies.length > 0)).toBe(true)
    expect(new Set(samples.flatMap(sample => sample.poses)).size).toBeGreaterThan(1)
    const state = await snapshot(page)
    expect(state.log.some(l => l.text.includes('入侵已解除'))).toBe(true)
    await profile(page, cook.id)
    await page.screenshot({path:evidence + '/survivor-care.png', scale:'device'})
    const entry = await page.locator('script[type=module][src]').getAttribute('src')
    const response = await page.request.get(new URL(entry!, page.url()).href)
    expect(response.ok()).toBe(true)
    const bundleSHA256 = createHash('sha256').update(await response.body()).digest('hex')
    await writeFile(evidence + '/battle-samples.json', JSON.stringify({
      entry, bundleSHA256, viewport:page.viewportSize(), production:true, elapsedSeconds:(state.lastTick - s.lastTick)/1000,
      roomId:kitchen.id, samples,
    },null,2) + '\n')
    const video = page.video()!
    await page.close()
    await video.saveAs(evidence + '/room-battle.webm')
  })
})

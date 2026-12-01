import { expect, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { ITEM_TYPES } from '../../src/config/balance'
import type { Action, ItemKind, State } from '../../src/core/types'
import { createGame, itemStorage, perform } from '../../src/systems/game'
import { decodeSave, encodeSave } from '../../src/storage/codec'
import { boot, closePanel, hit, layout, openPanel, snapshot } from './helpers'
import { test } from './offline-site'

const time = 1_800_000_000_000
const evidence = 'docs/evidence/v031-equipment'

function apply(state: State, action: Action) {
  const result = perform(state, action)
  if (!result.ok) throw new Error(JSON.stringify(action) + ' · ' + result.message)
}

function starter(withStore = false) {
  const state = createGame(time)
  state.tutorial = 99
  for (let i = 0; i < 2; i++) {
    state.recruitedAt = 0
    apply(state, { type: 'recruit' })
  }
  state.resources.credits = 50_000
  if (withStore) apply(state, { type: 'build', kind: 'storageRoom', x: -4, y: 1 })
  return state
}

async function importBytes(page: Page, bytes: Buffer) {
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'equipment.json', mimeType: 'application/json', buffer: bytes,
  })
  await page.locator('[data-action=confirm-import]').click()
  await expect(page.locator('#panels')).toBeHidden()
}

async function importFixture(page: Page, state: State, url?: string) {
  await page.clock.setFixedTime(new Date(time))
  await boot(page, url)
  await importBytes(page, Buffer.from(encodeSave(state)))
  expect(await snapshot(page)).toEqual(state)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
}

async function resident(page: Page, id: string) {
  await openPanel(page, 'people')
  await page.locator('[data-resident="' + id + '"]').first().click()
}

async function openStock(page: Page, kind: ItemKind) {
  await closePanel(page)
  await openPanel(page, 'storage')
  await page.locator('[data-stock-kind="' + kind + '"]').click()
}

async function weaponInScene(page: Page, id: string) {
  return page.locator('#world').evaluate((node, id) => JSON.parse(node.dataset.layout!).anims[id]?.weapon, id)
}

async function chooseHolder(page: Page, id: string) {
  await page.locator('[data-action=choose-holder]').click()
  await page.locator('[data-item-target="' + id + '"]').click()
}

async function holder(page: Page, id: string) {
  return (await snapshot(page)).items.find(item => item.id === id)?.holderId
}

test('生产仓库选址、订领、双槽穿戴、移交和离线存档闭环', async ({ page, context, isMobile, offlineSite }) => {
  test.setTimeout(115_000)
  const state = starter()
  const [first, second] = state.residents
  await importFixture(page, state, offlineSite.url)
  await openPanel(page, 'build')
  await page.locator('[data-build=storageRoom]').click()
  await expect.poll(async () => (await layout(page)).sites['-4,1']).toBeTruthy()
  await hit(page, (await layout(page)).sites['-4,1'], !!isMobile)
  await expect.poll(async () => (await snapshot(page)).rooms.some(room => room.kind === 'storageRoom')).toBe(true)
  const credits = (await snapshot(page)).resources.credits
  await openPanel(page, 'storage')
  await page.locator('[data-action=supply]').click()
  await page.locator('[data-order-item=signalPistol]').click()
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBe(credits - ITEM_TYPES.signalPistol.price)
  const weapon = (await snapshot(page)).items.find(item => item.kind === 'signalPistol')!
  const glove = state.items.find(item => item.kind === 'workGloves')!

  await openStock(page, 'workGloves')
  await chooseHolder(page, first.id)
  await expect.poll(() => holder(page, glove.id)).toBe(first.id)
  await openStock(page, 'signalPistol')
  await chooseHolder(page, first.id)
  await expect.poll(() => weaponInScene(page, first.id)).toBe('signalPistol')
  await resident(page, first.id)
  await expect(page.locator('[data-slot=weapon]')).toContainText(ITEM_TYPES.signalPistol.name)
  await expect(page.locator('[data-slot=outfit]')).toContainText(ITEM_TYPES.workGloves.name)
  await expect(page.locator('[data-radar-axis=S]')).toHaveAttribute('data-radar-value', String(first.stats.S + 2))
  await expect(page.locator('[data-stats-list] [data-stat=S] strong')).toHaveText((first.stats.S + 2) + '+2')
  await page.locator('[data-slot=weapon]').click()
  await chooseHolder(page, second.id)
  await expect.poll(() => holder(page, weapon.id)).toBe(second.id)
  await expect.poll(() => weaponInScene(page, first.id)).toBe(null)
  await expect.poll(() => weaponInScene(page, second.id)).toBe('signalPistol')
  await resident(page, first.id)
  await page.locator('[data-slot=outfit]').click()
  await page.locator('[data-action=return-item]').click()
  await expect.poll(() => holder(page, glove.id)).toBe(null)
  await resident(page, first.id)
  await expect(page.locator('[data-radar-axis=S]')).toHaveAttribute('data-radar-value', String(first.stats.S))

  await openPanel(page, 'storage')
  await page.locator('[data-action=supply]').click()
  await page.locator('[data-order-item=surveyCoat]').click()
  await expect(page.locator('[data-stock-kind=surveyCoat]')).toBeVisible()
  const coat = (await snapshot(page)).items.find(item => item.kind === 'surveyCoat')!
  await resident(page, first.id)
  await page.locator('[data-slot=outfit]').click()
  await page.locator('[data-item-id="' + coat.id + '"]').click()
  await page.locator('[data-action=equip-here]').click()
  for (const stat of ['P', 'A'] as const) {
    const effective = first.stats[stat] + ITEM_TYPES.surveyCoat.bonus[stat]!
    await expect(page.locator('[data-radar-axis=' + stat + ']')).toHaveAttribute('data-radar-value', String(effective))
  }
  await openPanel(page, 'people')
  await expect(page.locator('[data-resident="' + first.id + '"]').first()).toContainText(ITEM_TYPES.surveyCoat.name)

  const persisted = await snapshot(page)
  await boot(page, offlineSite.url)
  expect(await snapshot(page)).toEqual(persisted)
  await openPanel(page, 'settings')
  const download = page.waitForEvent('download')
  await page.locator('[data-action=export]').click()
  const exported = await readFile((await (await download).path())!)
  expect(decodeSave(exported.toString('utf8'))).toEqual(persisted)
  await closePanel(page)
  await importBytes(page, exported)
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await page.close()
  await offlineSite.stop()
  const offline = await context.newPage()
  await offline.clock.setFixedTime(new Date(time))
  await boot(offline, offlineSite.url)
  expect(await snapshot(offline)).toEqual(persisted)
  await expect.poll(() => weaponInScene(offline, second.id)).toBe('signalPistol')
  await openPanel(offline, 'storage')
  await expect(offline.locator('[data-stock-kind=workGloves]')).toBeVisible()
})

test('满仓仍可移交，冲突槽、失败写盘和连点不改变其他物品', async ({ page, isMobile }) => {
  test.setTimeout(95_000)
  if (isMobile) await page.setViewportSize({ width: 740, height: 360 })
  const state = starter(true)
  const [first, second, third] = state.residents
  for (const id of [first.id, second.id]) {
    apply(state, { type: 'orderItem', kind: 'signalPistol' })
    const item = state.items.find(item => item.kind === 'signalPistol' && !item.holderId)!
    apply(state, { type: 'equipItem', itemId: item.id, residentId: id })
  }
  while (itemStorage(state).used < itemStorage(state).capacity)
    apply(state, { type: 'orderItem', kind: 'surveyCoat' })
  await importFixture(page, state)
  const weapon = state.items.find(item => item.holderId === first.id)!
  await openPanel(page, 'storage')
  await page.locator('[data-action=supply]').click()
  await expect(page.locator('[data-order-item=signalPistol]')).toBeDisabled()
  await resident(page, first.id)
  await page.locator('[data-slot=weapon]').click()
  await expect(page.locator('[data-action=return-item]')).toBeDisabled()
  await page.locator('[data-action=choose-holder]').click()
  await expect(page.locator('[data-item-target="' + second.id + '"]')).toBeDisabled()
  const target = page.locator('[data-item-target="' + third.id + '"]')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key?) {
      if (this.name === 'saves' && key === 'current') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('测试写入失败', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await target.click()
  await expect(page.locator('#toast')).toContainText('存档失败')
  expect(await snapshot(page)).toEqual(state)
  // Deliver two clicks within a single browser task before the IndexedDB transaction commits.
  await target.evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
  await expect.poll(() => holder(page, weapon.id)).toBe(third.id)
  const after = await snapshot(page)
  const expected = structuredClone(state)
  apply(expected, { type: 'transferItem', itemId: weapon.id, fromId: first.id, toId: third.id })
  expect(after).toEqual(expected)
  await boot(page)
  expect(await snapshot(page)).toEqual(expected)
})

test('两份同源存档同时给不同居民装备同一件物品，只能提交一次', async ({ page, context, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, '双窗口争用在桌面 Chromium 验证')
  const state = starter(true)
  await importFixture(page, state)
  const other = await context.newPage()
  await other.clock.setFixedTime(new Date(time))
  await boot(other)
  expect(await snapshot(other)).toEqual(state)
  const glove = state.items.find(item => item.kind === 'workGloves')!
  const windows = [page, other]
  for (const tab of windows) {
    await openStock(tab, 'workGloves')
    await tab.locator('[data-action=choose-holder]').click()
  }
  await Promise.all(windows.map((tab, index) =>
    tab.locator('[data-item-target="' + state.residents[index].id + '"]').dispatchEvent('click')))
  await expect.poll(async () => (await Promise.all(windows.map(tab => holder(tab, glove.id)))).filter(Boolean)).toHaveLength(1)
  const stale = (await holder(page, glove.id)) === null ? page : other
  await expect(stale.getByRole('button', { name: '读取最新存档' })).toBeVisible()
  await stale.getByRole('button', { name: '读取最新存档' }).click()
  await expect(stale.locator('#world[data-layout]')).toBeVisible()
  expect(await snapshot(stale)).toEqual(await snapshot(stale === page ? other : page))
})

function showcase() {
  const state = starter(true)
  const store = state.rooms.find(room => room.kind === 'storageRoom')!
  apply(state, { type: 'assign', residentId: state.residents[0].id, roomId: store.id })
  for (const [index, kind] of (['signalPistol', 'arcCarbine', 'beaconCaster'] as const).entries()) {
    apply(state, { type: 'orderItem', kind })
    const item = state.items.find(item => item.kind === kind)!
    apply(state, { type: 'equipItem', itemId: item.id, residentId: state.residents[index].id })
  }
  const glove = state.items.find(item => item.kind === 'workGloves')!
  apply(state, { type: 'equipItem', itemId: glove.id, residentId: state.residents[0].id })
  for (const kind of ['arcCarbine', 'surveyCoat', 'valleyMantle', 'surveyCoat'] as const)
    apply(state, { type: 'orderItem', kind })
  return state
}

// One full-size backdrop blit is issued per rendered Phaser frame. Capture timestamps on
// the production canvas itself, including intervals where the renderer missed a refresh.
async function frameSample(page: Page) {
  return page.locator('#world canvas').evaluate((canvas: HTMLCanvasElement) => new Promise<{
    css: number[], backing: number[], raw: number[]
  }>((resolve, reject) => {
    const ctx = canvas.getContext('2d')!
    const draw = ctx.drawImage
    const times: number[] = []
    const timeout = window.setTimeout(() => {
      ctx.drawImage = draw
      reject(new Error('90 frames not rendered in the sampling window'))
    }, 45_000)
    ctx.drawImage = new Proxy(draw, { apply(target, receiver, args) {
      Reflect.apply(target, receiver, args)
      const source = args[0]
      if (!(source instanceof HTMLCanvasElement) || source.width !== canvas.width || source.height !== canvas.height) return
      times.push(performance.now())
      if (times.length === 91) {
        ctx.drawImage = draw
        clearTimeout(timeout)
        resolve({ css: [canvas.clientWidth, canvas.clientHeight], backing: [canvas.width, canvas.height],
          raw: times.slice(1).map((t, i) => Number((t - times[i]).toFixed(2))) })
      }
    } })
  }))
}

test('移动布局呈现已穿戴装备、仓库分组及详情，锁竖屏可点选', async ({ page, isMobile, browserName, browser }) => {
  test.skip(!isMobile, '横屏和旋转布局使用触摸设备配置')
  test.setTimeout(120_000)
  const gather = Boolean(process.env.EQUIPMENT_EVIDENCE)
  if (gather) await mkdir(evidence, { recursive: true })
  const capture = async (label: string) => {
    if (gather && browserName === 'chromium')
      await page.screenshot({ path: evidence + '/' + label + '.png', scale: 'device' })
  }
  const state = showcase()
  const first = state.residents[0]
  await importFixture(page, state)
  await expect.poll(() => weaponInScene(page, first.id)).toBe('signalPistol')
  if (gather) await expect(page.locator('#toast')).not.toHaveClass(/show/)
  await capture('scene-956x440')
  if (gather) {
    const sample = await frameSample(page)
    const sorted = [...sample.raw].sort((a, b) => a - b)
    const data = { engine: browserName, version: browser.version(), viewport: page.viewportSize(), deviceDpr: await page.evaluate(() => devicePixelRatio),
      zoom: (await layout(page)).zoom, residents: state.residents.length, equipped: state.items.filter(item => item.holderId !== null).length,
      p50Ms: sorted[44], p95Ms: sorted[85], ...sample }
    await writeFile(evidence + '/frames-' + browserName + '.json', JSON.stringify(data, null, 2) + '\n')
  }
  await openPanel(page, 'storage')
  await expect(page.locator('[data-stock-kind=surveyCoat]')).toContainText(ITEM_TYPES.surveyCoat.name)
  await expect(page.locator('[data-stock-kind=surveyCoat]')).toContainText('× 2')
  await capture('storage-956x440')
  await page.setViewportSize({ width: 740, height: 360 })
  const storageButton = page.locator('#actions [data-view=storage]')
  const bounds = await storageButton.boundingBox()
  expect(bounds).toBeTruthy()
  expect(bounds!.width).toBeGreaterThanOrEqual(44)
  expect(bounds!.height).toBeGreaterThanOrEqual(44)
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(740)
  await page.locator('[data-stock-kind=arcCarbine]').tap()
  await expect(page.locator('#panels')).toContainText(ITEM_TYPES.arcCarbine.name)
  await capture('item-740x360')
  await closePanel(page)
  await page.setViewportSize({ width: 440, height: 956 })
  await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
  await resident(page, first.id)
  await page.locator('[data-slot=weapon]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-slot=outfit]')).toContainText(ITEM_TYPES.workGloves.name)
  await capture('resident-440x956')
  await page.locator('[data-slot=weapon]').tap()
  await expect(page.locator('[data-action=choose-holder]')).toBeVisible()
})

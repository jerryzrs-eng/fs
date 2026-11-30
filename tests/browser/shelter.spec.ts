import { expect } from '@playwright/test'
import { test } from './offline-site'
import { mkdir, readFile } from 'node:fs/promises'
import { boot, closePanel, hit, layout, openPanel, screenPoint, snapshot, visiblePoint } from './helpers'
import { createGame, perform, workerCap } from '../../src/systems/game'
import { decodeSave, encodeSave } from '../../src/storage/save'
import type { Action, Kind } from '../../src/core/types'

test('横截面、资源与居民面板在目标视口可用', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await boot(page)
  const state = await snapshot(page)
  expect(state.rooms.map((r) => r.kind)).toEqual(
    expect.arrayContaining(['entrance', 'lift', 'power', 'diner', 'water', 'quarters'])
  )
  await expect(page.locator('#hud')).toBeVisible()
  await expect(page.locator('#world canvas')).toBeVisible()
  const positions = await layout(page)
  for (const room of state.rooms)
    expect(await visiblePoint(page, positions.rooms[room.id]), room.kind).toBeTruthy()
  const generator = state.rooms.find((room) => room.kind === 'power')!
  const roomColors = await page.locator('#world canvas').evaluate((element, point) => {
    const canvas = element as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const sx = canvas.width / canvas.clientWidth, sy = canvas.height / canvas.clientHeight
    const patch = ctx.getImageData(
      Math.floor((point.x - 20) * sx), Math.floor((point.y - 8) * sy),
      Math.ceil(40 * sx), Math.ceil(16 * sy)
    ).data
    const colors = new Set<number>()
    for (let i = 0; i < patch.length; i += 4) colors.add((patch[i] << 16) | (patch[i + 1] << 8) | patch[i + 2])
    return colors.size
  }, positions.rooms[generator.id])
  expect(roomColors).toBeGreaterThan(12)
  await page.getByRole('button', { name: '放大', exact: true }).click()
  await expect.poll(async () => (await layout(page)).zoom).toBeGreaterThan(positions.zoom)
  await page.getByRole('button', { name: '视角归位' }).click()
  await expect.poll(async () => (await layout(page)).zoom).toBeCloseTo(positions.zoom, 4)
  const viewport = page.viewportSize()!
  expect(
    await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }))
  ).toEqual(viewport)
  if (process.env.SHELTER_SCREENSHOTS && info.project.name !== 'landscape-chromium') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/' + info.project.name + '.png', scale: 'css' })
  }
  await openPanel(page, 'people')
  await page
    .locator('[data-resident="' + state.residents[0].id + '"]')
    .first()
    .click()
  await expect(page.getByText(state.residents[0].name, { exact: true }).last()).toBeVisible()
  await expect(page.locator('[data-action="assign-picker"]')).toBeVisible()
  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/resident-webkit.png', scale: 'css' })
  }
  await closePanel(page)
  expect(errors).toEqual([])
})

test('在剖面中手动收取，选址建造，刷新与关闭后离线重开', async ({ page, context, isMobile, offlineSite }) => {
  await boot(page, offlineSite.url)
  const initial = await snapshot(page)
  const ready = initial.rooms.find((room) => room.progress >= 1)!
  expect(ready).toBeTruthy()
  const priorCredits = initial.resources.credits
  await hit(page, (await layout(page)).ready[ready.id], isMobile)
  await expect
    .poll(async () => (await snapshot(page)).rooms.find((r) => r.id === ready.id)!.progress)
    .toBeLessThan(1)
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBeGreaterThanOrEqual(priorCredits)
  await openPanel(page, 'build')
  await page.locator('[data-build="quarters"]').click()
  await expect.poll(async () => Object.keys((await layout(page)).sites).length).toBeGreaterThan(0)
  const sites = Object.entries((await layout(page)).sites)
  const active = await Promise.all(sites.map(([, point]) => visiblePoint(page, point)))
  const index = active.indexOf(true)
  expect(index).toBeGreaterThanOrEqual(0)
  await hit(page, sites[index][1], isMobile)
  function countUnits(rooms: typeof initial.rooms) {
    return rooms.filter((r) => r.kind === 'quarters').reduce((n, r) => n + r.size, 0)
  }
  await expect.poll(async () => countUnits((await snapshot(page)).rooms)).toBe(countUnits(initial.rooms) + 1)
  const built = await snapshot(page)
  const fingerprint = (s: typeof initial) => s.rooms.map((r) => [r.id, r.kind, r.x, r.y, r.size, r.level])
  await boot(page, offlineSite.url)
  expect(fingerprint(await snapshot(page))).toEqual(fingerprint(built))
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
      )
    }
  })
  await page.close()
  await offlineSite.stop()
  await expect(fetch(offlineSite.url)).rejects.toThrow()
  const offline = await context.newPage()
  await boot(offline, offlineSite.url)
  const restored = await snapshot(offline)
  expect(fingerprint(restored)).toEqual(fingerprint(built))
  expect(restored.residents.map((r) => r.id)).toEqual(initial.residents.map((r) => r.id))
  await openPanel(offline, 'log')
  await closePanel(offline)
})

for (const locked of [false, true]) {
  test.describe(locked ? '锁定竖屏' : '原生布局', () => {
    test('长按居民后跨房调动，手势结束不误开面板', async ({ page, context, browserName, isMobile }) => {
      if (locked) {
        test.skip(!isMobile, '锁屏模拟需要触屏设备')
        await page.setViewportSize({ width: 440, height: 956 })
      }
      await boot(page)
      const before = await snapshot(page)
      const map = await layout(page)
      const person = before.residents.find((p) => p.roomId && map.residents[p.id])!
      const candidates = before.rooms.filter(
        (r) =>
          r.id !== person.roomId &&
          ['power', 'diner', 'water', 'quarters'].includes(r.kind) &&
          before.residents.filter((p) => p.roomId === r.id).length < workerCap(r)
      )
      const flags = await Promise.all(candidates.map((room) => visiblePoint(page, map.rooms[room.id])))
      const target = candidates[flags.indexOf(true)]
      expect(target).toBeTruthy()
      const a = await screenPoint(page, map.residents[person.id])
      const b = await screenPoint(page, map.rooms[target.id])
      if (isMobile && browserName === 'chromium') {
        const session = await context.newCDPSession(page)
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 0 }] })
        await page.waitForTimeout(450) // user holds the resident before moving
        for (let step = 1; step <= 8; step++) {
          const p = { x: a.x + ((b.x - a.x) * step) / 8, y: a.y + ((b.y - a.y) * step) / 8, id: 0 }
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await session.detach()
      } else {
        await page.mouse.move(a.x, a.y)
        await page.mouse.down()
        await page.waitForTimeout(450)
        await page.mouse.move(b.x, b.y, { steps: 8 })
        await page.mouse.up()
      }
      await expect
        .poll(async () => (await snapshot(page)).residents.find((p) => p.id === person.id)!.roomId)
        .toBe(target.id)
      await expect(page.locator('[data-action="close"]:visible')).toHaveCount(0)
    })

    test('真实双触点缩放与单指平移不会误操作房间', async ({ page, context, browserName, isMobile }) => {
      test.skip(!isMobile || browserName !== 'chromium', '多触点通过 Chromium DevTools Protocol 投递')
      if (locked) {
        test.skip(!isMobile, '锁屏模拟需要触屏设备')
        await page.setViewportSize({ width: 440, height: 956 })
      }
      await boot(page)
      const session = await context.newCDPSession(page)
      const view = page.viewportSize()!
      const center = { x: view.width / 2, y: view.height * 0.45 }
      const pair = (span: number) => [
        { x: center.x - span, y: center.y, id: 0 },
        { x: center.x + span, y: center.y, id: 1 },
      ]
      const start = await layout(page)
      const initial = await snapshot(page)
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(36) })
      for (const span of [42, 50, 61, 73])
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(span) })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(async () => (await layout(page)).zoom).toBeGreaterThan(start.zoom * 1.12)
      const mid = await layout(page)
      const ref = Object.keys(mid.rooms)[0]
      const pan = { x: view.width * 0.27, y: view.height * 0.28 }
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pan] })
      for (const delta of [12, 26, 52, 74]) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [locked ? { x: pan.x, y: pan.y + delta } : { x: pan.x + delta, y: pan.y }],
        })
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect
        .poll(async () => Math.abs((await layout(page)).rooms[ref].x - mid.rooms[ref].x))
        .toBeGreaterThan(15)
      await session.detach()
      const after = await snapshot(page)
      expect(after.residents.map((p) => p.roomId)).toEqual(initial.residents.map((p) => p.roomId))
      expect(after.rooms.length).toBe(initial.rooms.length)
      await expect(page.locator('[data-action="close"]:visible')).toHaveCount(0)
    })
  })
}

function largeShelter(now: number) {
  const state = createGame(now)
  function act(action: Action) {
    const result = perform(state, action)
    if (!result.ok) throw new Error(JSON.stringify(action) + ' ' + result.message)
  }
  function add(kind: Kind, x: number, y: number) {
    state.resources.credits = 50_000
    act({ type: 'build', kind, x, y })
  }
  for (let y = 2; y <= 5; y++) {
    add('lift', 0, y)
    for (const x of [-2, -4]) add('quarters', x, y)
    const production: Kind = y === 3 ? 'water' : y === 4 ? 'diner' : 'power'
    for (const x of [1, 3, 5]) add(production, x, y)
  }
  while (state.residents.length < 32) {
    state.recruitedAt = 0
    act({ type: 'recruit' })
  }
  for (const r of state.residents.filter(
    (p) => p.roomId === null || state.rooms.find((room) => room.id === p.roomId)?.kind === 'entrance'
  )) {
    const room = state.rooms.find(
      (room) =>
        ['power', 'diner', 'water'].includes(room.kind) &&
        state.residents.filter((p) => p.roomId === room.id).length < workerCap(room)
    )
    if (room) act({ type: 'assign', residentId: r.id, roomId: room.id })
  }
  state.tutorial = 99
  return state
}

test('导入六层三十二人避难所，跨三天离线结算只执行一次', async ({ page }, info) => {
  await boot(page)
  const original = largeShelter(Date.now())
  await openPanel(page, 'settings')
  await page.locator('input[data-import]').setInputFiles({
    name: 'six-floors.json',
    mimeType: 'application/json',
    buffer: Buffer.from(encodeSave(original)),
  })
  await page.locator('[data-action="confirm-import"]').click()
  await expect.poll(async () => (await snapshot(page)).residents.length).toBe(32)
  await closePanel(page)
  await boot(page)
  const populated = await snapshot(page)
  expect(populated.rooms.some((r) => r.size === 3)).toBeTruthy()
  expect(Math.max(...populated.rooms.map((r) => r.y))).toBe(5)
  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await page.screenshot({ path: 'docs/screenshots/six-floors.png', scale: 'css' })
  }
  if (process.env.SHELTER_FRAME_SAMPLE) {
    const timing = await page.evaluate(async () => {
      const intervals: number[] = []
      let previous = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      while (intervals.length < 150) {
        const next = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
        intervals.push(next - previous)
        previous = next
      }
      const sorted = intervals.slice().sort((a, b) => a - b)
      return {
        frames: intervals.length,
        meanFps: Math.round(1000 * intervals.length / intervals.reduce((sum, n) => sum + n, 0)),
        p50Ms: Number(sorted[74].toFixed(1)),
        p95Ms: Number(sorted[142].toFixed(1)),
      }
    })
    await info.attach('raf-sample', { body: JSON.stringify(timing), contentType: 'application/json' })
    console.log('Frame sample', info.project.name, JSON.stringify(timing))
  }
  const future = populated.lastTick + 3 * 24 * 60 * 60 * 1000
  await page.clock.setFixedTime(new Date(future))
  await boot(page)
  const later = await snapshot(page)
  expect(later.lastTick).toBe(future)
  expect(later.rooms.filter((room) => room.progress >= 1).length).toBeGreaterThan(1)
  expect(later.residents.every((r) => r.hp > 0)).toBeTruthy()
  expect(Object.values(later.resources).every((v) => Number.isFinite(v) && v >= 0)).toBeTruthy()
  await boot(page)
  const again = await snapshot(page)
  expect(again.resources).toEqual(later.resources)
  expect(again.incidents).toEqual(later.incidents)
  expect(again.residents.map((p) => p.hp)).toEqual(later.residents.map((p) => p.hp))
})

test('窄横屏按钮可以触达，竖屏锁定仍可操作', async ({ page, isMobile }) => {
  test.skip(!isMobile, '横竖屏测试在移动设备配置执行')
  await page.setViewportSize({ width: 740, height: 360 })
  await boot(page)
  await expect(page.locator('#actions [data-view=storage]')).toBeHidden()
  const actions = page.locator('#hud button[data-view]:visible, #actions button[data-view]:visible')
  expect(await actions.count()).toBeGreaterThanOrEqual(4)
  for (const button of await actions.all()) {
    const box = await button.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(740)
  }
  await page.setViewportSize({ width: 440, height: 956 })
  await expect(page.locator('html')).toHaveAttribute('data-rotated', '')
  await page.setViewportSize({ width: 956, height: 440 })
  await expect(page.locator('#portrait')).toBeHidden()
  await openPanel(page, 'settings')
  await expect(page.locator('input[data-import]')).toBeAttached()
})

test('从名册招募并指派居民，通过详情升级、加速，再导出存档', async ({ page }) => {
  await boot(page)
  const initial = await snapshot(page)
  const water = initial.rooms.find((r) => r.kind === 'water')!
  await openPanel(page, 'people')
  await page.locator('[data-action="recruit"]').click()
  await expect.poll(async () => (await snapshot(page)).residents.length).toBe(initial.residents.length + 1)
  const arrival = (await snapshot(page)).residents.find(
    (p) => !initial.residents.some((old) => old.id === p.id)
  )!
  await page.locator('[data-resident="' + arrival.id + '"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="' + water.id + '"]').click()
  await expect
    .poll(async () => (await snapshot(page)).residents.find((p) => p.id === arrival.id)!.roomId)
    .toBe(water.id)
  await page.locator('[data-room="' + water.id + '"]').click()
  await page.locator('[data-action="upgrade"]').click()
  await expect.poll(async () => (await snapshot(page)).rooms.find((r) => r.id === water.id)!.level).toBe(2)
  await page.locator('[data-action="rush"]').click()
  await expect
    .poll(async () => (await snapshot(page)).rooms.find((r) => r.id === water.id)!.heat)
    .toBeGreaterThan(0)
  const rushed = await snapshot(page)
  expect(
    rushed.log.some((item) => item.text.includes('加速成功') || item.text.includes('加速失败'))
  ).toBeTruthy()
  await closePanel(page)
  await openPanel(page, 'settings')
  await page.locator('[data-action="save"]').click()
  const exported = page.waitForEvent('download')
  await page.locator('[data-action="export"]').click()
  const file = await (await exported).path()
  const restored = decodeSave(await readFile(file!, 'utf8'))
  expect(restored.residents.find((p) => p.id === arrival.id)?.roomId).toBe(water.id)
  expect(restored.rooms.find((r) => r.id === water.id)?.level).toBe(2)
})

test('拆除与重新开始均支持取消，确认后才修改存档', async ({ page, isMobile }) => {
  await page.clock.setFixedTime(new Date(1_800_000_000_000))
  await boot(page)
  const initial = await snapshot(page)
  await openPanel(page, 'build')
  await page.locator('[data-build="diner"]').click()
  await expect.poll(async () => (await layout(page)).placing).toBe('diner')
  await hit(page, (await layout(page)).sites['-4,1'], isMobile)
  await expect.poll(async () => (await snapshot(page)).rooms.length).toBe(initial.rooms.length + 1)
  const added = (await snapshot(page)).rooms.find((r) => r.kind === 'diner' && r.y === 1)!
  await expect.poll(async () => (await layout(page)).rooms[added.id]).toBeTruthy()
  await hit(page, (await layout(page)).rooms[added.id], isMobile)
  await page.locator('[data-action="demolish"]').click()
  await page.locator('[data-action="back"]').click()
  expect((await snapshot(page)).rooms.some((r) => r.id === added.id)).toBe(true)
  await page.locator('[data-action="demolish"]').click()
  await page.locator('[data-action="confirm-demolish"]').click()
  await expect.poll(async () => (await snapshot(page)).rooms.some((r) => r.id === added.id)).toBe(false)
  const afterSalvage = (await snapshot(page)).resources.credits
  expect(afterSalvage).toBeLessThan(initial.resources.credits)
  await openPanel(page, 'settings')
  await page.locator('[data-action="reset"]').click()
  await page.locator('[data-action="back"]').click()
  expect((await snapshot(page)).resources.credits).toBe(afterSalvage)
  await page.locator('[data-action="reset"]').click()
  await page.locator('[data-action="confirm-reset"]').click()
  await expect.poll(async () => (await snapshot(page)).resources.credits).toBe(initial.resources.credits)
  await boot(page)
  expect(await snapshot(page)).toEqual(initial)
})

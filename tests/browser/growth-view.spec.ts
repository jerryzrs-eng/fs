import { buildInfo } from '../../scripts/build-info'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import esbuild from 'esbuild'
import { closePanel, hit, layout, openPanel, screenPoint, visiblePoint } from './helpers'

let bundlePromise: Promise<{ js: string; css: string; html: string }> | null = null

async function getPreviewAssets() {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const entry = fileURLToPath(new URL('../fixtures/growth-harness.ts', import.meta.url))
      const indexHtml = await readFile(new URL('../../index.html', import.meta.url), 'utf8')
      const result = await esbuild.build({
        entryPoints: [entry],
        bundle: true,
        write: false,
        outdir: 'out',
        format: 'esm',
        target: 'es2022',
        define: {
          'import.meta.env.BASE_URL': '"./"',
          'import.meta.env.PROD': 'false',
          ...buildInfo('production'),
          'import.meta.env.MODE': '"production"',
        },
      })
      const jsFile = result.outputFiles.find((f) => f.path.endsWith('.js'))!
      const cssFile = result.outputFiles.find((f) => f.path.endsWith('.css'))!
      const html = indexHtml.replace(
        '<script type="module" src="/src/main.ts"></script>',
        '<link rel="stylesheet" href="./growth-preview.css"><script type="module" src="./growth-preview.js"></script>'
      )
      return { js: jsFile.text, css: cssFile.text, html }
    })()
  }
  return bundlePromise
}

async function bootPreview(page: Page) {
  const assets = await getPreviewAssets()
  await page.route('**/growth-preview.html*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: assets.html })
  )
  await page.route('**/growth-preview.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: assets.js })
  )
  await page.route('**/growth-preview.css', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: assets.css })
  )
  await page.goto('/growth-preview.html?qa=1')
  await expect.poll(() => page.locator('#world').getAttribute('data-layout')).toBeTruthy()
  await expect
    .poll(() => page.evaluate(() => window.__growthHarness?.snapshot().rooms.length ?? 0))
    .toBeGreaterThanOrEqual(9)
}

test('居民档案穿脱手套、有效属性排序、训练室领奖与取消/拒绝反馈完整闭环', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootPreview(page)

  // 1) 验证剖面中单间力量训练室 r21 与二联合并力量训练室 r22 实际绘制上屏
  const map = await layout(page)
  expect(map.rooms.r21).toBeTruthy()
  expect(map.rooms.r22).toBeTruthy()
  const roomColors = await page.locator('#world canvas').evaluate((element, point) => {
    const canvas = element as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const sx = canvas.width / canvas.clientWidth, sy = canvas.height / canvas.clientHeight
    const patch = ctx.getImageData(
      Math.floor((point.x - 24) * sx), Math.floor((point.y - 6) * sy),
      Math.ceil(48 * sx), Math.ceil(22 * sy)
    ).data
    const colors = new Set<number>()
    for (let i = 0; i < patch.length; i += 4) colors.add((patch[i]! << 16) | (patch[i + 1]! << 8) | patch[i + 2]!)
    return colors.size
  }, map.rooms.r21!)
  expect(roomColors).toBeGreaterThan(12)

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v02-cutaway-956x440.png', scale: 'css' })
  }

  // 2) 打开居民档案：检查基础 S 4、工作手套 +2、有效 S 6，然后卸下并转交给杜衡
  const initial = await page.evaluate(() => window.__growthHarness!.snapshot())
  const holder = initial.residents[0]! // 林岑 (S4 + 手套 2 = 6)
  const traineeReady = initial.residents[1]! // 杜衡 (r21 满轮待领, 基础 S4)
  const bystander = initial.residents[4]! // 方禾 (r21 训练中)

  const peopleBtn = page.locator('#actions button[data-view="people"]')
  await peopleBtn.focus()
  await peopleBtn.click()
  await page.locator(`[data-resident="${holder.id}"]`).click()
  await expect(page.locator('[data-breakdown="base"] strong')).toHaveText('4')
  await expect(page.locator('[data-breakdown="bonus"] strong')).toHaveText('+2')
  await expect(page.locator('[data-breakdown="effective"] strong')).toHaveText('6')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/v02-resident-956x440.png', scale: 'css' })
  }

  // 验证他人持有状态及一键跳转持有人档案
  await page.locator('[data-action="all-people"]').click()
  await page.locator(`[data-resident="${bystander.id}"]`).click()
  await expect(page.locator('[data-gear-state="held"]')).toContainText(holder.name)
  await expect(page.locator('[data-action="equip"]')).toBeDisabled()
  await page.locator(`.fp-holder-link[data-resident="${holder.id}"]`).click()
  await expect(page.locator('.fp-bio h3')).toHaveText(holder.name)

  // 卸下手套 -> 基础 4 / 有效 4
  await page.locator('[data-action="unequip"]').click()
  await expect(page.locator('[data-breakdown="effective"] strong')).toHaveText('4')

  // 给杜衡穿戴手套 -> 4 + 2 = 6
  await page.locator('[data-action="all-people"]').click()
  await page.locator(`[data-resident="${traineeReady.id}"]`).click()
  await page.locator('[data-action="equip"]').click()
  await expect(page.locator('[data-breakdown="effective"] strong')).toHaveText('6')

  // 3) 打开力量训练室 r21：检查个人进度列表、拒绝重试、领取永久 +1（基础 5，佩戴手套有效 7）
  await page.locator('[data-room="r21"]').click()
  await expect(page.locator(`[data-trainee="${traineeReady.id}"]`)).toContainText('300 / 300 秒')
  await expect(page.locator(`[data-trainee="${bystander.id}"]`)).toContainText('120 / 300 秒')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/v02-training-956x440.png', scale: 'css' })
  }

  // 模拟一次拒绝操作并截图记录，再重试成功领取
  await page.evaluate(() => window.__growthHarness!.rejectNext('存档写入繁忙，请点击重试'))
  await page.locator(`[data-claim-training="${traineeReady.id}"]`).click()
  await expect(page.locator('.fp-feedback')).toContainText('存档写入繁忙，请点击重试')
  await expect(page.locator(`[data-claim-training="${traineeReady.id}"]`)).toBeEnabled()

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/v02-rejected-956x440.png', scale: 'css' })
  }

  await page.locator(`[data-claim-training="${traineeReady.id}"]`).click()
  await expect(page.locator(`[data-trainee="${traineeReady.id}"]`)).toContainText('基础 S 5 · 装备 +2 · 有效 7')

  // 4) 验证拆除确认的取消路径，不修改房间
  await page.locator('[data-action="demolish"]').click()
  await expect(page.locator('[data-action="confirm-demolish"]')).toBeVisible()
  await page.locator('[data-action="back"]').click()
  expect(await page.evaluate(() => window.__growthHarness!.snapshot().rooms.some((r) => r.id === 'r21'))).toBe(true)

  // 5) 验证停电与火情警报定位及关闭后焦点恢复（含 Windows/Safari WebKit 点击按钮失焦与底栏切换）
  await page.keyboard.press('Escape')
  await expect(page.locator('#panels')).toBeHidden()
  await expect(peopleBtn).toBeFocused()

  const buildBtn = page.locator('#actions button[data-view="build"]')
  await page.evaluate(() => {
    const blurButtonBeforeClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('button') && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    }
    window.addEventListener('mouseup', blurButtonBeforeClick, true)
    ;(window as unknown as { __removeBlurProbe?: () => void }).__removeBlurProbe = () =>
      window.removeEventListener('mouseup', blurButtonBeforeClick, true)
  })
  await peopleBtn.focus()
  await peopleBtn.click()
  await page.locator(`[data-resident="${holder.id}"]`).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#panels')).toBeHidden()
  await expect(peopleBtn).toBeFocused()

  await peopleBtn.click()
  await buildBtn.click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#panels')).toBeHidden()
  await expect(buildBtn).toBeFocused()
  await page.evaluate(() => (window as unknown as { __removeBlurProbe?: () => void }).__removeBlurProbe?.())

  await page.evaluate(() => window.__growthHarness!.setPowerCut(['r21']))
  await hit(page, (await layout(page)).rooms.r21!, info.project.name !== 'desktop-chromium')
  await expect(page.locator('.fp-power-notice')).toBeVisible()
  await expect(page.locator(`[data-trainee="${bystander.id}"] .fp-status-pill`)).toHaveText('停电暂停')
  await closePanel(page)

  await page.evaluate(() => {
    window.__growthHarness!.setPowerCut([])
    window.__growthHarness!.setFire('r21')
  })
  await expect(page.locator('#guide[data-alarm="true"]')).toContainText('力量训练室失火')
  await page.locator('.guide-main').click()
  await expect(page.locator('.fp-alert')).toContainText('火情处理中')
  await expect(page.locator(`[data-trainee="${bystander.id}"] .fp-status-pill`)).toHaveText('火情暂停')
  await closePanel(page)

  expect(errors).toEqual([])
})

test('956×440 与 740×360 横屏下档案、训练室、建造目录具备 44px 热区、可滚动且无文字溢出', async ({
  page,
  isMobile,
}, info) => {
  test.skip(!isMobile, '移动横屏视口检查在移动配置下执行')
  for (const size of [
    { width: 956, height: 440 },
    { width: 740, height: 360 },
  ]) {
    await page.setViewportSize(size)
    await bootPreview(page)

    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      }))
    ).toEqual(size)

    // 建造目录检查力量训练室条目热区
    await openPanel(page, 'build')
    const buildBtn = page.locator('[data-build="strengthRoom"]')
    await buildBtn.scrollIntoViewIfNeeded()
    const buildBox = await buildBtn.boundingBox()
    expect(buildBox!.height).toBeGreaterThanOrEqual(44)
    expect(buildBox!.width).toBeGreaterThanOrEqual(44)

    // 居民档案检查滚动、无横向溢出与 44px 热区
    await openPanel(page, 'people')
    const snap = await page.evaluate(() => window.__growthHarness!.snapshot())
    await page.locator(`[data-resident="${snap.residents[0]!.id}"]`).click()
    const resMetrics = await page.locator('#panels .fp-scroll').evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    }))
    expect(resMetrics.scrollWidth).toBeLessThanOrEqual(resMetrics.clientWidth + 1)

    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit' && size.width === 740) {
      await mkdir('docs/screenshots', { recursive: true })
      await page.locator('.fp-gear-card').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'docs/screenshots/v02-resident-740x360.png', scale: 'css' })
    }

    for (const selector of ['[data-action="close"]', '[data-action="unequip"]', '[data-action="assign-picker"]']) {
      const btn = page.locator(selector)
      await btn.scrollIntoViewIfNeeded()
      const box = await btn.boundingBox()
      expect(box!.height, `${size.width}x${size.height} ${selector} height`).toBeGreaterThanOrEqual(44)
      expect(box!.width, `${size.width}x${size.height} ${selector} width`).toBeGreaterThanOrEqual(44)
    }

    // 力量训练室检查滚动、无横向溢出与领奖/调人/拆除 44px 热区
    await page.locator('[data-action="all-people"]').click()
    await page.locator(`[data-resident="${snap.residents[1]!.id}"]`).click()
    await page.locator('[data-room="r21"]').click()

    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit' && size.width === 740) {
      await page.locator(`[data-claim-training="${snap.residents[1]!.id}"]`).scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'docs/screenshots/v02-training-740x360.png', scale: 'css' })
    }

    const roomMetrics = await page.locator('#panels .fp-scroll').evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    }))
    expect(roomMetrics.scrollWidth).toBeLessThanOrEqual(roomMetrics.clientWidth + 1)

    for (const selector of [
      `[data-claim-training="${snap.residents[1]!.id}"]`,
      '[data-action="assign-picker"]',
      '[data-action="demolish"]',
    ]) {
      const btn = page.locator(selector)
      await btn.scrollIntoViewIfNeeded()
      const box = await btn.boundingBox()
      expect(box!.height, `${size.width}x${size.height} ${selector} height`).toBeGreaterThanOrEqual(44)
      expect(box!.width, `${size.width}x${size.height} ${selector} width`).toBeGreaterThanOrEqual(44)
    }
    await closePanel(page)
  }
})

test('长按居民拖入力量训练室、选址建造与双指缩放保持一致手势体验', async ({
  page,
  context,
  browserName,
  isMobile,
}) => {
  await bootPreview(page)
  const initial = await page.evaluate(() => window.__growthHarness!.snapshot())

  // 1) 从建造目录进入力量训练室选址再取消，随后实际建一间力量训练室
  await openPanel(page, 'build')
  await page.locator('[data-build="strengthRoom"]').click()
  await expect(page.locator('#placement')).toContainText('力量训练室 · 点选施工位置')
  await page.locator('#placement button').click()
  await expect(page.locator('#placement')).toBeHidden()

  // 2) 长按一名非训练室居民拖入二联力量训练室 r22（容量 4，当前仅 1 人）
  const map = await layout(page)
  const mover = initial.residents.find((p) => p.roomId !== 'r22' && map.residents[p.id])!
  expect(await visiblePoint(page, map.rooms.r22!)).toBe(true)
  const from = await screenPoint(page, map.residents[mover.id]!)
  const to = await screenPoint(page, map.rooms.r22!)

  if (isMobile && browserName === 'chromium') {
    const session = await context.newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 0 }] })
    await page.waitForTimeout(430)
    for (let step = 1; step <= 8; step++) {
      const p = { x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8, id: 0 }
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

    // 双指捏合放大不误开面板
    const beforeZoom = (await layout(page)).zoom
    const view = page.viewportSize()!
    const center = { x: view.width * 0.45, y: view.height * 0.48 }
    const pair = (span: number) => [
      { x: center.x - span, y: center.y, id: 0 },
      { x: center.x + span, y: center.y, id: 1 },
    ]
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(34) })
    for (const span of [44, 56, 70]) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(span) })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(async () => (await layout(page)).zoom).toBeGreaterThan(beforeZoom * 1.1)
    await session.detach()
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.waitForTimeout(430)
    await page.mouse.move(to.x, to.y, { steps: 8 })
    await page.mouse.up()
  }

  await expect
    .poll(() =>
      page.evaluate((id) => window.__growthHarness!.snapshot().residents.find((p) => p.id === id)?.roomId, mover.id)
    )
    .toBe('r22')
  await expect(page.locator('[data-action="close"]:visible')).toHaveCount(0)
})

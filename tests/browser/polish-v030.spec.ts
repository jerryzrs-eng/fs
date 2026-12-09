import { buildInfo } from '../../scripts/build-info'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import esbuild from 'esbuild'
import { closePanel, layout, openPanel, screenPoint, type Layout } from './helpers'

interface AnimLayout extends Layout {
  anims: Record<string, { key: string; frame: string; playing: boolean; skin: number }>
}

let bundlePromise: Promise<{ js: string; css: string; html: string }> | null = null

async function getPreviewAssets() {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const entry = fileURLToPath(new URL('../fixtures/population-harness.ts', import.meta.url))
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
          ...buildInfo('test-console'),
          'import.meta.env.MODE': '"test-console"',
        },
      })
      const jsFile = result.outputFiles.find((f) => f.path.endsWith('.js'))!
      const cssFile = result.outputFiles.find((f) => f.path.endsWith('.css'))!
      const html = indexHtml.replace(
        '<script type="module" src="/src/main.ts"></script>',
        '<link rel="stylesheet" href="./population-preview.css"><script type="module" src="./population-preview.js"></script>'
      )
      return { js: jsFile.text, css: cssFile.text, html }
    })()
  }
  return bundlePromise
}

async function bootPolishPreview(page: Page, withConsole = false) {
  const assets = await getPreviewAssets()
  await page.route('**/population-preview.html*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: assets.html })
  )
  await page.route('**/population-preview.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: assets.js })
  )
  await page.route('**/population-preview.css', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: assets.css })
  )
  await page.goto(`/population-preview.html?qa=1${withConsole ? '&console=1' : ''}`)
  await expect.poll(() => page.locator('#world').getAttribute('data-layout'), { timeout: 25_000 }).toBeTruthy()
  await expect
    .poll(() => page.evaluate(() => window.__populationHarness?.snapshot().rooms.length ?? 0))
    .toBeGreaterThanOrEqual(9)
}

async function animLayout(page: Page): Promise<AnimLayout> {
  return JSON.parse((await page.locator('#world').getAttribute('data-layout'))!) as AnimLayout
}

test('Phaser 动画播放核查：待机/行走/工作/七维训练/孕妇/儿童真实切帧及性别外观一致', async ({ page }) => {
  const errors: string[] = []
  const failedAssets: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (res) => {
    if (res.url().includes('/assets/art/') && res.status() >= 400) {
      failedAssets.push(`${res.status()} ${res.url()}`)
    }
  })

  await bootPolishPreview(page, false)
  // 无 console=1 时不挂载测试控制台
  await expect(page.locator('#test-console')).toHaveCount(0)
  await expect(page.locator('#test-console-pill')).toHaveCount(0)

  await page.evaluate(() => window.__populationHarness!.showcaseActiveAnimations())
  await page.waitForTimeout(260)

  const registered = JSON.parse((await page.locator('#world').getAttribute('data-animation-frames'))!)
  const clips = [
    'idle',
    'walk',
    'work',
    'work-diner',
    'work-water',
    'guard',
    'firefight',
    'pair',
    ...'SPECIAL'.split('').map((s) => 'train-' + s),
    'preg-idle',
    'preg-walk',
    'preg-work',
    'preg-evade',
    'child-idle',
    'child-walk',
    'child-evade',
  ]
  expect(Object.keys(registered)).toHaveLength(6 * clips.length)
  for (let skin = 0; skin < 6; skin++)
    for (const clip of clips) expect(registered[`person${skin}:${clip}`]).toBeGreaterThanOrEqual(2)

  const snap1 = await animLayout(page)
  const residents = await page.evaluate(() => window.__populationHarness!.snapshot().residents)

  // 1) 全员场景贴图皮肤编号严格符合男 0/2/4、女 1/3/5（含逆奇偶 look 的 p40/p41/p42/p43）
  for (const r of residents) {
    const anim = snap1.anims[r.id]
    expect(anim, `missing anim state for ${r.id}`).toBeTruthy()
    expect(anim!.playing, `${r.id} anim should be playing`).toBe(true)
    if (r.sex === 'female') {
      expect([1, 3, 5]).toContain(anim!.skin)
    } else {
      expect([0, 2, 4]).toContain(anim!.skin)
    }
  }
  expect(snap1.anims.p40!.skin).toBe(0) // male, look=1 -> 0
  expect(snap1.anims.p41!.skin).toBe(5) // female, look=4 -> 5
  expect(snap1.anims.p42!.skin).toBe(3) // female child, look=2 -> 3
  expect(snap1.anims.p43!.skin).toBe(4) // male, look=5 -> 4

  // 2) 核查待机/门岗、工作、孕妇专属工作、儿童专属待机及七种训练动画剪辑键名
  expect(snap1.anims.p40!.key).toMatch(/^person0:(idle|walk|guard)$/)
  expect(snap1.anims.p43!.key).toBe('person4:work')
  expect(snap1.anims.p41!.key).toBe('person5:preg-work')
  expect(snap1.anims.p42!.key).toMatch(/^person3:child-(idle|walk)$/)
  expect(snap1.anims.p31!.key).toBe('person4:train-S')
  expect(snap1.anims.p32!.key).toBe('person1:train-P')
  expect(snap1.anims.p33!.key).toBe('person0:train-A')
  expect(snap1.anims.p34!.key).toBe('person5:train-I')
  expect(snap1.anims.p35!.key).toBe('person2:train-E')
  expect(snap1.anims.p36!.key).toBe('person3:train-C')
  expect(snap1.anims.p37!.key).toBe('person3:train-L')

  // 3) 持续采样直至各角色精灵图集推进到至少两帧，确认动画真实播放而非静态单图（兼容 3x 软件渲染 WebKit 帧率）
  const trackedIds = ['p43', 'p41', 'p31', 'p32', 'p33', 'p34', 'p35', 'p36', 'p37']
  const seenFrames = new Map<string, Set<string>>(trackedIds.map((id) => [id, new Set([snap1.anims[id]!.frame])]))
  await expect
    .poll(
      async () => {
        const cur = await animLayout(page)
        for (const id of trackedIds) {
          if (cur.anims[id]) seenFrames.get(id)!.add(cur.anims[id]!.frame)
        }
        return [...seenFrames.values()].filter((s) => s.size >= 2).length
      },
      { timeout: 6_000, intervals: [140, 180, 220] }
    )
    .toBeGreaterThanOrEqual(7)

  // 4) 跨楼层调岗触发走廊/电梯真实 walk 动画
  await openPanel(page, 'people')
  await page.locator('[data-resident="p40"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r7"]').click()
  await closePanel(page)
  await expect.poll(async () => (await animLayout(page)).anims.p40?.key).toBe('person0:walk')

  expect(failedAssets).toEqual([])
  expect(errors).toEqual([])
})

test('七维正七边形雷达图与独立测试控制台：命令闭环、44px 触控热区、不遮挡主区且不干扰拖拽/面板/缩放', async ({
  page,
  context,
  isMobile,
  browserName,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))

  await bootPolishPreview(page, true)

  // 1) 居民档案：默认展示正七边形雷达图并折叠原列表，切换按钮 >= 44×44px
  await openPanel(page, 'people')
  await page.locator('[data-resident="p11"]').click()
  const radarSvg = page.locator('.fp-radar-svg')
  await expect(radarSvg).toBeVisible()
  const radarBox = await radarSvg.boundingBox()
  expect(radarBox!.width).toBeGreaterThanOrEqual(180)
  expect(radarBox!.height).toBeGreaterThanOrEqual(110)
  await expect(page.locator('[data-radar-axis]')).toHaveCount(7)
  await expect(page.locator('[data-stats-list]')).toBeHidden()

  const listToggle = page.locator('[data-action="toggle-stats-list"]')
  await listToggle.scrollIntoViewIfNeeded()
  const toggleBox = await listToggle.boundingBox()
  expect(toggleBox!.height).toBeGreaterThanOrEqual(43.5)
  expect(toggleBox!.width).toBeGreaterThanOrEqual(43.5)
  await listToggle.click()
  await expect(page.locator('[data-stats-list]')).toBeVisible()
  await listToggle.click()
  await expect(page.locator('[data-stats-list]')).toBeHidden()

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.locator('.fp-radar-card').scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'docs/screenshots/v030-polish-landscape-956x440-radar.png', scale: 'css' })
  }

  // 2) 从设置打开独立测试控制台，核查不遮挡主要游戏区域且主要触控区 >= 44×44px

  await openPanel(page, 'settings')
  await page.locator('[data-action=advanced]').click()
  const openConsoleBtn = page.locator('[data-action="open-test-console"]')
  await expect(openConsoleBtn).toBeVisible()
  const openConsoleBox = await openConsoleBtn.boundingBox()
  expect(openConsoleBox!.height).toBeGreaterThanOrEqual(43.5)
  await openConsoleBtn.click()

  await expect(page.locator('#panels')).toBeHidden()
  const consolePanel = page.locator('#test-console')
  await expect(consolePanel).toBeVisible()

  const vp = page.viewportSize()!
  const consoleBox = (await consolePanel.boundingBox())!
  // 左侧独立停靠，主游戏视野保留超过 62% 宽度
  expect(consoleBox.width).toBeLessThanOrEqual(vp.width * 0.4)

  for (const sel of [
    '#test-console [data-tc-action="close"]',
    '#test-console [data-tc-action="set-credits"]',
    '#test-console [data-tc-action="generate-resident"]',
    '#test-console [data-tc-action="set-stat"]',
    '#test-console [data-tc-action="advance-custom"]',
    '#test-console [data-tc-action="trigger-fire"]',
    '#test-console [data-tc-action="arm-reset"]',
  ]) {
    const loc = page.locator(sel)
    await loc.scrollIntoViewIfNeeded()
    const b = await loc.boundingBox()
    expect(b!.height, `${sel} height`).toBeGreaterThanOrEqual(43.5)
    expect(b!.width, `${sel} width`).toBeGreaterThanOrEqual(43.5)
  }

  // 3) 六类测试命令闭环验证
  const creditPreset = page.locator('#test-console [data-tc-credit-preset="5000"]')
  await creditPreset.scrollIntoViewIfNeeded()
  await creditPreset.click()
  await expect(page.locator('[data-resource="credits"] .res-value')).toHaveText('5,000')

  const genBtn = page.locator('#test-console [data-tc-action="generate-resident"]')
  await genBtn.scrollIntoViewIfNeeded()
  await genBtn.click()
  await expect(page.locator('.crew-count')).toHaveText('8/8')
  // 再次点击触发满床拒绝提示
  await genBtn.click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('床位不足')

  const statInput = page.locator('#test-console [data-tc-stat-value]')
  await statInput.scrollIntoViewIfNeeded()
  await statInput.fill('9')
  await page.locator('#test-console [data-tc-action="set-stat"]').click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('设为 9')

  const advBtn = page.locator('#test-console [data-tc-advance="60"]')
  await advBtn.scrollIntoViewIfNeeded()
  await advBtn.click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('推进 60 秒')

  await page.locator('#test-console [data-tc-time-mode="offline"]').click()
  await page.locator('#test-console [data-tc-advance="600"]').click()
  await expect(page.locator('#test-console [data-tc-status]')).toContainText('离线已推进 600 秒')

  const fireBtn = page.locator('#test-console [data-tc-action="trigger-fire"]')
  await fireBtn.scrollIntoViewIfNeeded()
  await fireBtn.click()
  await expect.poll(() => page.evaluate(() => window.__populationHarness!.snapshot().incidents.length)).toBe(1)

  const armReset = page.locator('#test-console [data-tc-action="arm-reset"]')
  await armReset.scrollIntoViewIfNeeded()
  await armReset.click()
  const confirmReset = page.locator('#test-console [data-tc-action="confirm-reset"]')
  await confirmReset.scrollIntoViewIfNeeded()
  await confirmReset.click()
  await expect(page.locator('[data-resource="credits"] .res-value')).toHaveText('1,200')
  await expect(page.locator('.crew-count')).toHaveText('7/8')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.locator('#test-console .tc-scroll').evaluate((el) => el.scrollTo(0, 0))
    await page.screenshot({ path: 'docs/screenshots/v030-polish-landscape-956x440-console.png', scale: 'css' })
  }

  // 4) 控制台开启状态下验证：不干扰缩放操作、居民拖拽与右侧面板切换
  const zoomBefore = (await animLayout(page)).zoom
  await page.locator('#camera [data-camera="plus"]').click()
  await expect.poll(async () => (await animLayout(page)).zoom).toBeGreaterThan(zoomBefore)
  await page.locator('#camera [data-camera="target"]').click()
  await page.waitForTimeout(260)

  // 在中央主区将居住区 r6 的 p9 拖拽至入口 r1
  const mapDrag = await animLayout(page)
  const fromPt = await screenPoint(page, mapDrag.residents.p9!)
  const toPt = await screenPoint(page, mapDrag.rooms.r1!)
  if (isMobile && browserName === 'chromium') {
    const session = await context.newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...fromPt, id: 0 }] })
    await page.waitForTimeout(430)
    for (let step = 1; step <= 5; step++) {
      const p = { x: fromPt.x + ((toPt.x - fromPt.x) * step) / 5, y: fromPt.y + ((toPt.y - fromPt.y) * step) / 5, id: 0 }
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
  } else {
    await page.mouse.move(fromPt.x, fromPt.y)
    await page.mouse.down()
    await page.waitForTimeout(430)
    await page.mouse.move(toPt.x, toPt.y, { steps: 6 })
    await page.mouse.up()
  }
  await expect
    .poll(() => page.evaluate(() => window.__populationHarness!.snapshot().residents.find((r) => r.id === 'p9')?.roomId))
    .toBe('r1')

  // 面板切换正常
  await openPanel(page, 'people')
  await page.locator('[data-resident="p11"]').click()
  await expect(page.locator('.fp-radar-svg')).toBeVisible()

  // 桌面端同屏截图（左测试控制台 + 中动画前哨 + 右正七边形雷达图）
  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.locator('#test-console .tc-scroll').evaluate((el) => el.scrollTo(0, 0))
    await page.screenshot({ path: 'docs/screenshots/v030-polish-desktop-1440x900.png', scale: 'css' })

    // 桌面非旋转竖屏 430×932 布局检查与截图（底部停靠测试台，不遮挡上方避难所）
    await closePanel(page)
    await page.setViewportSize({ width: 430, height: 932 })
    await bootPolishPreview(page, true)
    await openPanel(page, 'settings')
    await page.locator('[data-action=advanced]').click()
    await page.locator('[data-action=open-test-console]').click()
    await expect(page.locator('#test-console')).toBeVisible()
    const portraitBox = (await page.locator('#test-console').boundingBox())!
    expect(portraitBox.height).toBeLessThanOrEqual(932 * 0.5)
    await page.screenshot({ path: 'docs/screenshots/v030-polish-portrait-430x932-vertical.png', scale: 'css' })
  }

  // 移动端 740×360 紧凑横屏与 440×956 锁定竖屏旋转布局检查与截图
  if (isMobile) {
    await closePanel(page)
    await page.setViewportSize({ width: 740, height: 360 })
    await bootPolishPreview(page, true)
    await openPanel(page, 'settings')
    await page.locator('[data-action=advanced]').click()
    await page.locator('[data-action=open-test-console]').click()
    await expect(page.locator('#test-console')).toBeVisible()
    const box740 = (await page.locator('#test-console').boundingBox())!
    expect(box740.width).toBeLessThanOrEqual(740 * 0.4)
    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
      await page.screenshot({ path: 'docs/screenshots/v030-polish-landscape-740x360-console.png', scale: 'css' })
    }
    // 在 740px 窄横屏下打开右侧主面板时自动收起左侧控制台，防止两侧夹挤遮挡主区
    await openPanel(page, 'people')
    await expect(page.locator('#test-console')).toBeHidden()
    await expect(page.locator('#test-console-pill')).toHaveCount(0)
    await closePanel(page)

    await page.setViewportSize({ width: 440, height: 956 })
    await bootPolishPreview(page, true)
    await expect(page.locator('html[data-rotated]')).toHaveCount(1)
    await openPanel(page, 'settings')
    await page.locator('[data-action=advanced]').click()
    await page.locator('[data-action=open-test-console]').click()
    await expect(page.locator('#test-console')).toBeVisible()
    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
      await page.screenshot({ path: 'docs/screenshots/v030-polish-portrait-440x956-rotated.png', scale: 'css' })
    }
  }

  expect(errors).toEqual([])
})

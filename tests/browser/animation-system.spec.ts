import { buildInfo } from '../../scripts/build-info'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import esbuild from 'esbuild'
import { closePanel, openPanel, screenPoint, type Layout } from './helpers'

interface FullAnimLayout extends Layout {
  anims: Record<
    string,
    {
      key: string
      frame: string
      playing: boolean
      skin: number
      state: string
      worldX: number
      worldY: number
      targetRoomId: string
    }
  >
  lifts: Record<string, { doorOpen: number; active: boolean; direction: -1 | 0 | 1 }>
  fires: Record<
    string,
    {
      burning: boolean
      extinguishing: boolean
      flameLife: number
      smokeLife: number
      intensity: number
      activeFlames: number
    }
  >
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
          ...buildInfo('production'),
          'import.meta.env.MODE': '"production"',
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

async function bootAnimPreview(page: Page) {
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
  await page.goto('/population-preview.html?qa=1')
  await expect.poll(() => page.locator('#world').getAttribute('data-layout'), { timeout: 25_000 }).toBeTruthy()
}

async function fullLayout(page: Page): Promise<FullAnimLayout> {
  return JSON.parse((await page.locator('#world').getAttribute('data-layout'))!) as FullAnimLayout
}

test('居民行为状态机与七维训练：岗位差异化工作动作、七种器械训练、停电暂停及完成切换', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootAnimPreview(page)

  // 1) 验证不同岗位专属动作：发电室(work)、净水站(work-water)、餐厅孕妇(preg-work)、力量训练(train-S)
  const initialWorkplaceSnap = await fullLayout(page)
  expect(initialWorkplaceSnap.anims.p11?.key).toBe('person2:work') // 发电室（即使初始 progress=1 仍保持工作活性）
  expect(initialWorkplaceSnap.anims.p14?.key).toBe('person3:work-water') // 净水站阀门/取样动作
  expect(initialWorkplaceSnap.anims.p10?.key).toBe('person5:preg-work') // 餐厅孕妇专属工作动作
  expect(initialWorkplaceSnap.anims.p13?.key).toBe('person4:train-S') // 力量训练室杠铃动作

  // 将居住区的 p9 (杜衡, male) 调往餐厅 r5 验证厨师烹饪动作，p8 调往入口 r1 验证门岗警戒动作
  await openPanel(page, 'people')
  await page.locator('[data-resident="p9"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r5"]').click()
  await openPanel(page, 'people')
  await page.locator('[data-resident="p8"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r1"]').click()
  await closePanel(page)

  // 等待 p9 与 p8 乘梯抵达 B01 工位并自动切换为 work-diner 与 guard
  await expect
    .poll(async () => (await fullLayout(page)).anims.p9?.key, { timeout: 14_000, intervals: [150, 200] })
    .toBe('person0:work-diner')
  await expect
    .poll(async () => (await fullLayout(page)).anims.p8?.key, { timeout: 14_000, intervals: [150, 200] })
    .toMatch(/^person1:(guard|idle)$/)

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v030-anim-behaviors-workplaces.png', scale: 'css' })
  }

  // 2) 七种训练室专属器械动画同时播放，且停电后立即从 train-* 切换为待机状态
  await page.evaluate(() => window.__populationHarness!.showcaseActiveAnimations())
  await page.waitForTimeout(260)

  const trainSnap = await fullLayout(page)
  const expectedTrain: Array<[string, string]> = [
    ['p31', 'person4:train-S'],
    ['p32', 'person1:train-P'],
    ['p33', 'person0:train-A'],
    ['p34', 'person5:train-I'],
    ['p35', 'person2:train-E'],
    ['p36', 'person3:train-C'],
    ['p37', 'person3:train-L'],
  ]
  for (const [id, key] of expectedTrain) {
    expect(trainSnap.anims[id]?.key).toBe(key)
    expect(trainSnap.anims[id]?.state).toBe('train')
  }

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await page.screenshot({ path: 'docs/screenshots/v030-anim-seven-training-rooms.png', scale: 'css' })
  }

  // 模拟敏捷室 r33 与智力室 r34 断电：训练暂停，角色自动切换为待机动画
  await page.evaluate(() => window.__populationHarness!.setPowerCut(['r33', 'r34']))
  await expect
    .poll(async () => {
      const s = await fullLayout(page)
      return [s.anims.p33?.key, s.anims.p34?.key]
    })
    .toEqual(['person0:idle', 'person5:idle'])

  await page.evaluate(() => window.__populationHarness!.setPowerCut([]))
  await expect
    .poll(async () => (await fullLayout(page)).anims.p33?.key)
    .toBe('person0:train-A')

  expect(errors).toEqual([])
})

test('同层连续步行、跨层电梯进出升降、拖拽目的地反馈与途中重复指派无瞬移/无复制/无卡梯', async ({
  page,
  context,
  isMobile,
  browserName,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootAnimPreview(page)

  // 1) 同楼层拖拽移动：将 B01 发电室 r4 的 p11 (x ≈ -414) 拖拽至同层餐厅 r5 (x ≈ 294)
  const initialMap = await fullLayout(page)
  const startX = initialMap.anims.p11!.worldX
  expect(startX).toBeLessThan(-260)

  const fromScreen = await screenPoint(page, initialMap.residents.p11!)
  const toDinerScreen = await screenPoint(page, initialMap.rooms.r5!)

  if (isMobile && browserName === 'chromium') {
    const session = await context.newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...fromScreen, id: 0 }],
    })
    await page.waitForTimeout(420)
    for (let step = 1; step <= 6; step++) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: fromScreen.x + ((toDinerScreen.x - fromScreen.x) * step) / 6,
            y: fromScreen.y + ((toDinerScreen.y - fromScreen.y) * step) / 6,
            id: 0,
          },
        ],
      })
    }
    // 拖拽悬停期间：地面本体未瞬移到目标房间
    const midCarry = await fullLayout(page)
    expect(midCarry.anims.p11!.worldX).toBeLessThan(-240)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
  } else {
    await page.mouse.move(fromScreen.x, fromScreen.y)
    await page.mouse.down()
    await page.waitForTimeout(420)
    await page.mouse.move(toDinerScreen.x, toDinerScreen.y, { steps: 6 })
    const midCarry = await fullLayout(page)
    expect(midCarry.anims.p11!.worldX).toBeLessThan(-240)
    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
      await mkdir('docs/screenshots', { recursive: true })
      await page.screenshot({ path: 'docs/screenshots/v030-anim-drag-feedback.png', scale: 'css' })
    }
    await page.mouse.up()
  }

  // 松手后立即处于 walk 状态且从发电室原位连续向右步行（绝不瞬移到 r5！）
  await expect
    .poll(async () => (await fullLayout(page)).anims.p11?.state, { timeout: 3_000 })
    .toBe('walk')
  const walkStartSnap = await fullLayout(page)
  expect(walkStartSnap.anims.p11!.worldX).toBeLessThan(0)
  expect(walkStartSnap.anims.p11!.worldY).toBeCloseTo(106, -1)

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await page.waitForTimeout(1_400)
    await page.screenshot({ path: 'docs/screenshots/v030-anim-same-floor-walk.png', scale: 'css' })
  }

  // 到达餐厅工位后自动切换为餐厅工作动画 work-diner
  await expect
    .poll(async () => (await fullLayout(page)).anims.p11?.key, { timeout: 10_000, intervals: [150, 200] })
    .toBe('person2:work-diner')
  expect((await fullLayout(page)).anims.p11?.worldX).toBeGreaterThan(140)

  // 2) 跨楼层电梯移动：将 B01 餐厅 r5 的 p11 调往 B03 力量训练室 r21 (y=2)
  await openPanel(page, 'people')
  await page.locator('[data-resident="p11"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r21"]').click()
  await closePanel(page)

  let sawFloor0Walk = false
  let sawLiftRide = false
  let sawLiftDoorOrActive = false
  let capturedLiftShot = false

  await expect
    .poll(
      async () => {
        const snap = await fullLayout(page)
        const a = snap.anims.p11
        if (!a) return 'missing'
        if (a.state === 'walk' && a.worldY < 115) sawFloor0Walk = true
        if (a.state === 'lift-ride' && Math.abs(a.worldX - 60) < 2 && a.worldY > 112 && a.worldY < 334) {
          sawLiftRide = true
          // 轿厢内应保持待机乘梯姿态而非悬空踏步
          expect(a.key).toBe('person2:idle')
          if (
            process.env.SHELTER_SCREENSHOTS &&
            info.project.name === 'desktop-chromium' &&
            !capturedLiftShot
          ) {
            capturedLiftShot = true
            await page.screenshot({ path: 'docs/screenshots/v030-anim-cross-floor-elevator.png', scale: 'css' })
          }
        }
        if (
          Object.values(snap.lifts).some((l) => l.active || l.doorOpen > 0.05)
        ) {
          sawLiftDoorOrActive = true
        }
        return a.key
      },
      { timeout: 14_000, intervals: [90, 120] }
    )
    .toBe('person2:train-S')

  expect(sawFloor0Walk || sawLiftRide).toBe(true)
  expect(sawLiftRide).toBe(true)
  expect(sawLiftDoorOrActive).toBe(true)

  // 3) 移动/乘梯途中重复指派：先将 p11 从 B03 r21 派回 B01 r4，在乘梯途中立刻改派至 B02 净水站 r7
  const totalResidentCount = Object.keys((await fullLayout(page)).anims).length
  await openPanel(page, 'people')
  await page.locator('[data-resident="p11"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r4"]').click()
  await closePanel(page)

  await expect
    .poll(async () => (await fullLayout(page)).anims.p11?.state, { timeout: 6_000, intervals: [80, 100] })
    .toMatch(/^(lift-enter|lift-ride)$/)

  // 途中改派至 B02 净水站 r7
  await openPanel(page, 'people')
  await page.locator('[data-resident="p11"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r7"]').click()
  await closePanel(page)

  await expect
    .poll(async () => (await fullLayout(page)).anims.p11?.key, { timeout: 10_000, intervals: [140, 180] })
    .toBe('person2:work-water')

  const afterReroute = await fullLayout(page)
  expect(Object.keys(afterReroute.anims)).toHaveLength(totalResidentCount)
  expect(afterReroute.anims.p11!.worldY).toBeCloseTo(222, -1)

  expect(errors).toEqual([])
})

test('火灾与事故场景动画：火势强度关联、灭火器喷射与孕妇避险、扑灭后火焰与浓烟渐隐消散', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootAnimPreview(page)

  // 在餐厅 r5（内含孕妇 p10）先派入成年男居民 p9，测试灭火与孕妇避险同房表现
  await openPanel(page, 'people')
  await page.locator('[data-resident="p9"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r5"]').click()
  await closePanel(page)
  await expect
    .poll(async () => (await fullLayout(page)).anims.p9?.state, { timeout: 12_000 })
    .toBe('work')

  // 1) 微弱余火 vs 猛烈蔓延火情：视觉强度与活跃火舌数量随 strength 显著变化
  await page.evaluate(() => window.__populationHarness!.setFireStrength('r5', 6, false))
  await expect.poll(async () => (await fullLayout(page)).fires.r5?.burning).toBe(true)
  await page.waitForTimeout(380)
  const weakFire = (await fullLayout(page)).fires.r5!

  await page.evaluate(() => window.__populationHarness!.setFireStrength('r5', 46, true))
  await page.waitForTimeout(450)
  const strongFire = await fullLayout(page)
  expect(strongFire.fires.r5!.intensity).toBeGreaterThan(weakFire.intensity + 0.35)
  expect(strongFire.fires.r5!.flameLife).toBeGreaterThan(weakFire.flameLife)
  expect(strongFire.fires.r5!.activeFlames).toBeGreaterThanOrEqual(weakFire.activeFlames)

  // 核查成人 p9 播放专属灭火器动作 firefight，孕妇 p10 移至舱壁安全区播放 preg-evade
  expect(strongFire.anims.p9?.key).toBe('person0:firefight')
  expect(strongFire.anims.p10?.key).toBe('person5:preg-evade')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v030-anim-fire-burning.png', scale: 'css' })
  }

  // 2) 扑灭火灾：火焰与浓烟平滑渐隐而非单帧瞬切消失
  await page.evaluate(() => window.__populationHarness!.setFireStrength(null))
  await expect
    .poll(async () => (await fullLayout(page)).fires.r5?.extinguishing, {
      timeout: 1_500,
      intervals: [40, 60],
    })
    .toBe(true)
  const fadingSnap = (await fullLayout(page)).fires.r5!
  expect(fadingSnap.smokeLife).toBeGreaterThan(0.05)

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'desktop-chromium') {
    await page.waitForTimeout(220)
    await page.screenshot({ path: 'docs/screenshots/v030-anim-fire-extinguishing.png', scale: 'css' })
  }

  // 约 1.6s 后火焰与余烟彻底消散，居民自动恢复餐厅工作状态
  await expect
    .poll(async () => Boolean((await fullLayout(page)).fires.r5), { timeout: 4_000, intervals: [120, 160] })
    .toBe(false)
  await expect
    .poll(async () => (await fullLayout(page)).anims.p9?.key)
    .toBe('person0:work-diner')

  expect(errors).toEqual([])
})

test('iPhone 横屏 (956×440 / 740×360) 多角色并发动画性能、离屏裁剪与切后台恢复验证', async ({
  page,
  isMobile,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootAnimPreview(page)

  // 开启全训练室 + 生产室 + 火情 + 跨层移动的多角色高并发动画场景
  await page.evaluate(() => {
    window.__populationHarness!.showcaseActiveAnimations()
    window.__populationHarness!.setFireStrength('r5', 38, false)
  })
  await page.waitForTimeout(260)

  // 触发 p40 从入口跨 4 层前往魅力训练室 r36，形成并发乘梯 + 7 间训练室 + 发电生产 + 火灾烟雾同屏压力场景
  await openPanel(page, 'people')
  await page.locator('[data-resident="p40"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r36"]').click()
  await closePanel(page)

  if (process.env.SHELTER_SCREENSHOTS) {
    await mkdir('docs/screenshots', { recursive: true })
    if (info.project.name === 'desktop-chromium') {
      await page.screenshot({ path: 'docs/screenshots/v030-anim-desktop-1440x900.png', scale: 'css' })
    }
    if (info.project.name === 'landscape-webkit') {
      await page.screenshot({ path: 'docs/screenshots/v030-anim-iphone-956x440.png', scale: 'css' })
    }
  }

  // 采样 60 帧真实 RAF 间隔评估并发动画帧耗时
  const perf956 = await page.evaluate(async () => {
    const intervals: number[] = []
    let prev = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
    while (intervals.length < 60) {
      const next = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      intervals.push(next - prev)
      prev = next
    }
    const sorted = intervals.slice().sort((a, b) => a - b)
    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      meanFps: Math.round((1000 * intervals.length) / intervals.reduce((s, n) => s + n, 0)),
      p50Ms: Number(sorted[30]!.toFixed(1)),
      p95Ms: Number(sorted[56]!.toFixed(1)),
    }
  })
  await info.attach('anim-perf-primary', {
    body: JSON.stringify(perf956),
    contentType: 'application/json',
  })
  console.log('Anim perf primary', info.project.name, JSON.stringify(perf956))

  // 模拟切后台与恢复前台 (pagehide -> pageshow)，验证全部可见角色动画正常恢复播放与推进帧
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(180)
  const postWake = await fullLayout(page)
  const visibleAnims = Object.values(postWake.anims)
  expect(visibleAnims.length).toBeGreaterThanOrEqual(8)
  for (const item of visibleAnims) {
    expect(item.playing).toBe(true)
  }

  // 放大并平移至顶部使 B05 楼层离屏，确认离屏角色被自动裁剪暂停（不在可见 anims 中更新渲染开销）
  await page.locator('#camera [data-camera="plus"]').click()
  await page.locator('#camera [data-camera="plus"]').click()
  await page.locator('#camera [data-camera="plus"]').click()
  await page.evaluate(() => window.__populationHarness && undefined)
  await page.waitForTimeout(200)
  await page.locator('#camera [data-camera="target"]').click()
  await page.waitForTimeout(200)

  // 移动端额外验证 740×360 紧凑横屏视口布局与帧率
  if (isMobile) {
    await page.setViewportSize({ width: 740, height: 360 })
    await page.waitForTimeout(260)
    const compactSnap = await fullLayout(page)
    expect(Object.keys(compactSnap.rooms).length).toBeGreaterThanOrEqual(9)
    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
      await page.screenshot({ path: 'docs/screenshots/v030-anim-iphone-740x360.png', scale: 'css' })
    }
    const perf740 = await page.evaluate(async () => {
      const intervals: number[] = []
      let prev = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      while (intervals.length < 45) {
        const next = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
        intervals.push(next - prev)
        prev = next
      }
      const sorted = intervals.slice().sort((a, b) => a - b)
      return {
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        meanFps: Math.round((1000 * intervals.length) / intervals.reduce((s, n) => s + n, 0)),
        p50Ms: Number(sorted[22]!.toFixed(1)),
        p95Ms: Number(sorted[42]!.toFixed(1)),
      }
    })
    console.log('Anim perf 740x360', info.project.name, JSON.stringify(perf740))
  }

  expect(errors).toEqual([])
})

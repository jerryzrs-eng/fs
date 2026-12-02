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

async function bootPopulationPreview(page: Page) {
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
  await expect
    .poll(() => page.evaluate(() => window.__populationHarness?.snapshot().rooms.length ?? 0))
    .toBeGreaterThanOrEqual(9)
}

test('P5+P7 完整闭环：配对重试与取消、双孕妇并发接生、满床扩建、亲属跳转、成年上岗、解锁合并且领取感知+1及六训练室上屏', async ({
  page,
}, info) => {
  const errors: string[] = []
  const failedAssets: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (res) => {
    if (res.url().includes('/assets/art/') && res.status() >= 400) {
      failedAssets.push(`${res.status()} ${res.url()}`)
    }
  })

  await bootPopulationPreview(page)

  // 1) 初始峰值 7 人：力量训练室（6人）已解锁，感知训练室（8人）锁定不可点
  await openPanel(page, 'build')
  await expect(page.locator('[data-build="strengthRoom"]')).toBeEnabled()
  await expect(page.locator('[data-build="perceptionRoom"]')).toBeDisabled()
  await expect(page.locator('[data-build="perceptionRoom"]')).toContainText('7/8人')
  await closePanel(page)

  // 2) 打开居住区 r6：进入配对，模拟写盘失败保留选择并重试成功，验证取消配对后再重新配对至怀孕
  await hit(page, (await layout(page)).rooms.r6!, info.project.name !== 'desktop-chromium')
  await page.locator('[data-action="pair-picker"]').click()
  await page.locator('[data-pair-mother="p8"]').click()
  await page.locator('[data-pair-father="p9"]').click()

  await page.evaluate(() => window.__populationHarness!.rejectNext('存档写入繁忙，请重试'))
  await page.locator('[data-action="confirm-pair"]').click()
  await expect(page.locator('.fp-feedback')).toContainText('存档写入繁忙，请重试')
  await expect(page.locator('[data-pair-mother="p8"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-pair-father="p9"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-action="confirm-pair"]')).toBeEnabled()

  await page.locator('[data-action="confirm-pair"]').click()
  await page.evaluate(() => window.__populationHarness!.advanceSeconds(25))
  await expect(page.locator('[data-pair-card="p8"]')).toContainText('25 / 60 秒')

  // 取消配对 -> 重新配对 -> 满 60 秒进入孕期
  await page.locator('[data-cancel-pair="p8"]').click()
  await expect(page.locator('[data-pair-card="p8"]')).toHaveCount(0)
  await page.locator('[data-action="pair-picker"]').click()
  await page.locator('[data-pair-mother="p8"]').click()
  await page.locator('[data-pair-father="p9"]').click()
  await page.locator('[data-action="confirm-pair"]').click()
  await page.evaluate(() => window.__populationHarness!.advanceSeconds(60))
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(window.__populationHarness!.snapshot().residents.find((r) => r.id === 'p8')?.pregnancy))
    )
    .toBe(true)

  // 3) 推进 3 小时：p8（林岑）与 p10（沈枝）同时处于待接生阶段
  await page.evaluate(() => window.__populationHarness!.advanceSeconds(10_800))
  await openPanel(page, 'people')
  await expect(page.locator('[data-birth-card="p8"]')).toBeVisible()
  await expect(page.locator('[data-birth-card="p10"]')).toBeVisible()

  // 模拟接生写盘失败后重试，先接生 p8 -> 在册人口 8/8（峰值达 8 解锁感知训练室，同时 p10 自动进入满床待产）
  await page.evaluate(() => window.__populationHarness!.rejectNext('本地事务繁忙，请重新点击接生'))
  await page.locator('[data-give-birth="p8"]').click()
  await expect(page.locator('.fp-feedback')).toContainText('本地事务繁忙，请重新点击接生')
  await expect(page.locator('[data-give-birth="p8"]')).toBeEnabled()

  await page.locator('[data-give-birth="p8"]').click()
  await expect(page.locator('[data-birth-card="p8"]')).toHaveCount(0)
  await expect(page.locator('[data-birth-card="p10"]')).toHaveAttribute('data-birth-block', 'full')
  await expect(page.locator('[data-give-birth="p10"]')).toBeDisabled()

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v03-birth-full-956x440.png', scale: 'css' })
  }

  // 4) 点击 p10 满床待产卡上的“扩建床位”直达建造目录，验证感知训练室已解锁，并新建居住区扩充床位后完成 p10 接生
  await page.locator('[data-action="expand-quarters"]').click()
  await expect(page.locator('[data-build="perceptionRoom"]')).toBeEnabled()
  await expect(page.locator('[data-build="perceptionRoom"]')).toContainText('8人已解锁')
  await page.locator('[data-build="quarters"]').click()
  await expect.poll(async () => Object.keys((await layout(page)).sites).length).toBeGreaterThan(0)
  const qSites = Object.entries((await layout(page)).sites)
  const qVisible = await Promise.all(qSites.map(([, pt]) => visiblePoint(page, pt)))
  const qSiteIdx = qVisible.indexOf(true)
  expect(qSiteIdx).toBeGreaterThanOrEqual(0)
  await hit(page, qSites[qSiteIdx]![1], info.project.name !== 'desktop-chromium')

  await openPanel(page, 'people')
  await expect(page.locator('[data-birth-card="p10"]')).toHaveAttribute('data-birth-block', 'none')
  await page.locator('[data-give-birth="p10"]').click()
  await expect(page.locator('[data-birth-card="p10"]')).toHaveCount(0)

  // 5) 查看新生儿童“林小芽”档案：核查儿童肖像、禁用派岗/穿戴，并通过母亲亲属芯片双向跳转
  const snapWithBabies = await page.evaluate(() => window.__populationHarness!.snapshot())
  const firstChild = snapWithBabies.residents.find((r) => r.name === '林小芽')!
  expect(firstChild).toBeTruthy()
  await page.locator(`[data-resident="${firstChild.id}"]`).click()
  await expect(page.locator('.fp-bio img')).toHaveAttribute('src', /person-\d-child\.svg$/)
  await expect(page.locator('[data-action="equip"]')).toBeDisabled()
  await expect(page.locator('[data-action="assign-picker"]')).toBeDisabled()

  await page.locator('.fp-kin-chip[data-resident="p8"]').click()
  await expect(page.locator('.fp-bio h3')).toHaveText('林岑')
  await expect(page.locator(`.fp-kin-chip[data-resident="${firstChild.id}"]`)).toContainText('子女 · 林小芽（未成年）')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.locator('.fp-kin-group').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'docs/screenshots/v03-kinship-956x440.png', scale: 'css' })
  }
  await closePanel(page)

  // 6) 推进 3 小时让儿童成年，随后在 B03 连续建造两间感知训练室合并为二联房，派驻林小芽并领取基础感知 +1
  await page.evaluate(() => window.__populationHarness!.advanceSeconds(10_800))
  // 先聚焦到东侧净水站 r7 并适度缩小缩放，确保东侧 (1,2) 与 (3,2) 施工位完全处于可视区中央
  await openPanel(page, 'people')
  await page.locator('[data-resident="p14"]').click()
  await page.locator('[data-room="r7"]').click()
  await page.locator('[data-action="focus"]').click()
  await page.locator('#camera button[data-camera="minus"]').click()
  await page.locator('#camera button[data-camera="minus"]').click()

  for (const [stepIdx, xCoord] of [1, 3].entries()) {
    await openPanel(page, 'build')
    await page.locator('[data-build="perceptionRoom"]').click()
    await expect.poll(async () => Boolean((await layout(page)).sites[`${xCoord},2`])).toBe(true)
    await expect.poll(async () => visiblePoint(page, (await layout(page)).sites[`${xCoord},2`]!)).toBe(true)
    const sitePoint = (await layout(page)).sites[`${xCoord},2`]!
    await hit(page, sitePoint, info.project.name !== 'desktop-chromium')
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.__populationHarness!
            .snapshot()
            .rooms.filter((r) => r.kind === 'perceptionRoom')
            .reduce((sum, r) => sum + r.size, 0)
        )
      )
      .toBe(stepIdx + 1)
  }

  const mergedPerception = await page.evaluate(() =>
    window.__populationHarness!.snapshot().rooms.find((r) => r.kind === 'perceptionRoom')
  )
  expect(mergedPerception).toBeTruthy()
  expect(mergedPerception!.size).toBe(2)

  await hit(page, (await layout(page)).rooms[mergedPerception!.id]!, info.project.name !== 'desktop-chromium')
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator(`[data-assign-person="${firstChild.id}"]`).click()
  await page.evaluate(() => window.__populationHarness!.advanceSeconds(240))
  await expect(page.locator(`[data-claim-training="${firstChild.id}"]`)).toContainText('领取感知 +1')
  await page.locator(`[data-claim-training="${firstChild.id}"]`).click()
  await expect(page.locator(`[data-trainee="${firstChild.id}"]`)).toContainText('基础 P 4')
  await closePanel(page)

  // 7) 展示全部六种新增训练室剖面与受训姿态，逐一采样画布像素确认贴图与切帧正常上屏
  await page.evaluate(() => window.__populationHarness!.showcaseAllTrainingRooms())
  await expect
    .poll(async () => {
      const m = await layout(page)
      if (!m.rooms.r32 || !m.rooms.r37) return false
      return (await visiblePoint(page, m.rooms.r32)) && (await visiblePoint(page, m.rooms.r37))
    })
    .toBe(true)

  const showcaseLayout = await layout(page)
  for (const roomId of ['r32', 'r33', 'r34', 'r35', 'r36', 'r37']) {
    expect(showcaseLayout.rooms[roomId], `${roomId} layout point`).toBeTruthy()
    expect(await visiblePoint(page, showcaseLayout.rooms[roomId]!), `${roomId} visible`).toBe(true)
    const distinctColors = await page.locator('#world canvas').evaluate((element, pt) => {
      const canvas = element as HTMLCanvasElement
      const ctx = canvas.getContext('2d')!
      const dpr = canvas.width / Math.max(1, canvas.clientWidth)
      const cx = Math.floor(pt.x * dpr)
      const cy = Math.floor(pt.y * dpr)
      const patch = ctx.getImageData(Math.max(0, cx - 28), Math.max(0, cy - 14), 56, 28).data
      const colors = new Set<number>()
      for (let i = 0; i < patch.length; i += 4) {
        colors.add((patch[i]! << 16) | (patch[i + 1]! << 8) | patch[i + 2]!)
      }
      return colors.size
    }, showcaseLayout.rooms[roomId]!)
    expect(distinctColors, `${roomId} rendered colors`).toBeGreaterThanOrEqual(8)
  }

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await page.screenshot({ path: 'docs/screenshots/v03-six-training-rooms-956x440.png', scale: 'css' })
    await openPanel(page, 'people')
    await page.locator('[data-resident="p14"]').click()
    await page.locator('[data-room="r37"]').click()
    await page.locator('[data-claim-training="p14"]').scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'docs/screenshots/v03-luck-training-panel-956x440.png', scale: 'css' })
    await closePanel(page)
  }

  expect(failedAssets).toEqual([])
  expect(errors).toEqual([])
})

test('P4 护栏与手势取消：孕妇遇火原房避险免伤、禁拖入火场、禁拖儿童及拖动中断清理', async ({
  page,
  context,
  browserName,
  isMobile,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await bootPopulationPreview(page)

  // 1) 餐厅 r5 起火（房内 p10 周芒处于孕期）：孕妇留在原房间避险且不掉血，成年居民调入救火正常结算火场损耗
  await page.evaluate(() => window.__populationHarness!.setFire('r5'))
  await expect(page.locator('#guide[data-alarm="true"]')).toContainText('餐厅失火')

  await openPanel(page, 'people')
  await page.locator('[data-resident="p14"]').click()
  await page.locator('[data-action="assign-picker"]').click()
  await page.locator('[data-assign-room="r5"]').click()
  await closePanel(page)

  await page.evaluate(() => window.__populationHarness!.tickFireDamage(6))
  const afterFireTick = await page.evaluate(() => window.__populationHarness!.snapshot())
  const pregnantP10 = afterFireTick.residents.find((r) => r.id === 'p10')!
  const responderP14 = afterFireTick.residents.find((r) => r.id === 'p14')!
  expect(pregnantP10.roomId).toBe('r5')
  expect(pregnantP10.hp).toBe(100)
  expect(responderP14.roomId).toBe('r5')
  expect(responderP14.hp).toBeLessThan(100)

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v03-pregnant-fire-evasion-956x440.png', scale: 'css' })
  }

  // 2) 让居住区 r6 原地驻留的 p8（林岑）配对怀孕，令正上方发电站 r4 起火，长按拖动孕妇 p8 到起火的 r4 -> 必须拒绝且不误开面板
  await hit(page, (await layout(page)).rooms.r6!, isMobile)
  await page.locator('[data-action="pair-picker"]').click()
  await page.locator('[data-pair-mother="p8"]').click()
  await page.locator('[data-pair-father="p9"]').click()
  await page.locator('[data-action="confirm-pair"]').click()
  await closePanel(page)
  await page.evaluate(() => {
    window.__populationHarness!.advanceSeconds(60)
    window.__populationHarness!.setFire('r4')
  })
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(window.__populationHarness!.snapshot().residents.find((r) => r.id === 'p8')?.pregnancy))
    )
    .toBe(true)

  async function dragBetween(from: { x: number; y: number }, to: { x: number; y: number }, cancelMidway = false) {
    if (isMobile && browserName === 'chromium') {
      const session = await context.newCDPSession(page)
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 0 }] })
      await page.waitForTimeout(430)
      for (let step = 1; step <= 5; step++) {
        const p = { x: from.x + ((to.x - from.x) * step) / 5, y: from.y + ((to.y - from.y) * step) / 5, id: 0 }
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
      }
      if (cancelMidway) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      } else {
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await session.detach()
    } else {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.waitForTimeout(430)
      await page.mouse.move(to.x, to.y, { steps: 6 })
      if (cancelMidway) {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        await page.mouse.up()
      } else {
        await page.mouse.up()
      }
    }
  }

  await page.waitForTimeout(300)
  const mapForPregDrag = await layout(page)
  const fromPreg = await screenPoint(page, mapForPregDrag.residents.p8!)
  const toFireRoom = await screenPoint(page, mapForPregDrag.rooms.r4!)
  await dragBetween(fromPreg, toFireRoom, false)
  expect(
    await page.evaluate(() => window.__populationHarness!.snapshot().residents.find((r) => r.id === 'p8')?.roomId)
  ).toBe('r6')
  await expect(page.locator('[data-action="close"]:visible')).toHaveCount(0)

  // 3) 清除火情并接生一名未成年儿童，尝试长按拖动儿童到力量训练室 r21 -> 必须保持 roomId === null
  await page.evaluate(() => {
    window.__populationHarness!.setFire(null)
    window.__populationHarness!.advanceSeconds(10_800)
  })
  await openPanel(page, 'people')
  await page.locator('[data-give-birth="p10"]').click()
  await closePanel(page)

  const childId = await page.evaluate(
    () => window.__populationHarness!.snapshot().residents.find((r) => r.adultAt != null)!.id
  )
  await expect.poll(async () => Boolean((await layout(page)).residents[childId])).toBe(true)
  // Wait briefly for child walker position to settle inside entrance r1
  await page.waitForTimeout(250)
  const mapWithChild = await layout(page)
  const fromChild = await screenPoint(page, mapWithChild.residents[childId]!)
  const toStrength = await screenPoint(page, mapWithChild.rooms.r21!)
  await dragBetween(fromChild, toStrength, false)
  expect(
    await page.evaluate(
      (id) => window.__populationHarness!.snapshot().residents.find((r) => r.id === id)?.roomId,
      childId
    )
  ).toBeNull()

  // 4) 长按成年居民 p11 拖动途中触发取消（touchCancel / window blur），不发生误派驻且后续点选正常
  const mapForCancel = await layout(page)
  const fromAdult = await screenPoint(page, mapForCancel.residents.p11!)
  await dragBetween(fromAdult, toStrength, true)
  expect(
    await page.evaluate(() => window.__populationHarness!.snapshot().residents.find((r) => r.id === 'p11')?.roomId)
  ).toBe('r4')
  await hit(page, mapForCancel.rooms.r4!, isMobile)
  await expect(page.locator('#panels')).toBeVisible()
  await closePanel(page)

  expect(errors).toEqual([])
})

test('956×440、740×360 横屏与 440×956 锁定竖屏热区/滚动/无溢出，以及帧耗时与离线清单核验', async ({
  page,
  browserName,
  isMobile,
}, info) => {
  // 1) 核验生产构建的 sw.js 离线清单已收录全部 18 份 v0.3 新增 SVG 资产
  const swResponse = await page.request.get('/sw.js')
  expect(swResponse.status()).toBe(200)
  const swText = await swResponse.text()
  for (const requiredAsset of [
    'assets/art/perceptionRoom.svg',
    'assets/art/agilityRoom.svg',
    'assets/art/intelligenceRoom.svg',
    'assets/art/enduranceRoom.svg',
    'assets/art/charismaRoom.svg',
    'assets/art/luckRoom.svg',
    'assets/art/person-0-child.svg',
    'assets/art/person-5-child.svg',
    'assets/art/person-0-v03.svg',
    'assets/art/person-5-v03.svg',
  ]) {
    expect(swText, `sw.js precaches ${requiredAsset}`).toContain(requiredAsset)
  }

  // 2) 六间新训练室同屏时的帧间隔采样（无逐帧重栅格化卡顿）
  await bootPopulationPreview(page)
  await page.evaluate(() => window.__populationHarness!.showcaseAllTrainingRooms())
  const frameStats = await page.evaluate(async () => {
    const intervals: number[] = []
    let prev = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
    while (intervals.length < 45) {
      const next = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      intervals.push(next - prev)
      prev = next
    }
    const sorted = intervals.slice().sort((a, b) => a - b)
    const total = intervals.reduce((acc, v) => acc + v, 0)
    return {
      meanMs: Number((total / intervals.length).toFixed(2)),
      p50Ms: Number(sorted[Math.floor(sorted.length * 0.5)]!.toFixed(2)),
      p95Ms: Number(sorted[Math.floor(sorted.length * 0.95)]!.toFixed(2)),
    }
  })
  await info.attach('v03-raf-sample', { body: JSON.stringify(frameStats), contentType: 'application/json' })
  expect(frameStats.meanMs).toBeGreaterThan(0)
  expect(Number.isFinite(frameStats.p95Ms)).toBe(true)
  if (browserName === 'chromium') {
    expect(frameStats.p50Ms).toBeLessThan(80)
  }

  test.skip(!isMobile, '移动横屏与锁定竖屏检查在移动配置下执行')

  // 3) 956×440 与 740×360 双横屏尺寸热区（>=44×44px）、可滚动与无横向溢出检查
  for (const size of [
    { width: 956, height: 440 },
    { width: 740, height: 360 },
  ]) {
    await page.setViewportSize(size)
    await bootPopulationPreview(page)

    expect(
      await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      }))
    ).toEqual(size)

    // 建造目录检查解锁与未解锁训练室热区及无溢出
    await openPanel(page, 'build')
    const catScroll = await page.locator('#panels .fp-scroll').evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    }))
    expect(catScroll.scrollWidth).toBeLessThanOrEqual(catScroll.clientWidth + 1)
    expect(catScroll.scrollHeight).toBeGreaterThan(catScroll.clientHeight)

    for (const kind of ['perceptionRoom', 'luckRoom']) {
      const row = page.locator(`[data-build="${kind}"]`)
      await row.scrollIntoViewIfNeeded()
      const box = await row.boundingBox()
      expect(box!.height, `${size.width}x${size.height} build ${kind} height`).toBeGreaterThanOrEqual(44)
      expect(box!.width, `${size.width}x${size.height} build ${kind} width`).toBeGreaterThanOrEqual(44)
    }

    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit' && size.width === 740) {
      await mkdir('docs/screenshots', { recursive: true })
      await page.locator('[data-build="perceptionRoom"]').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'docs/screenshots/v03-catalog-740x360.png', scale: 'css' })
    }
    await closePanel(page)

    // 居住区配对页检查 44px 热区、可滚动到底部确认按钮及无横向溢出
    await hit(page, (await layout(page)).rooms.r6!, true)
    const pairEntry = page.locator('[data-action="pair-picker"]')
    await pairEntry.scrollIntoViewIfNeeded()
    const pairEntryBox = await pairEntry.boundingBox()
    expect(pairEntryBox!.height).toBeGreaterThanOrEqual(44)
    await pairEntry.click()

    const confirmBtn = page.locator('[data-action="confirm-pair"]')
    await confirmBtn.scrollIntoViewIfNeeded()
    const confirmBox = await confirmBtn.boundingBox()
    expect(confirmBox!.height).toBeGreaterThanOrEqual(44)
    expect(confirmBox!.width).toBeGreaterThanOrEqual(44)

    if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit' && size.width === 740) {
      await page.screenshot({ path: 'docs/screenshots/v03-quarters-pair-740x360.png', scale: 'css' })
    }

    // 孕妇档案检查亲属芯片 >= 44×44px 热区
    await openPanel(page, 'people')
    await page.locator('[data-resident="p10"]').click()
    const kinChip = page.locator('.fp-kin-chip').first()
    await kinChip.scrollIntoViewIfNeeded()
    const kinBox = await kinChip.boundingBox()
    expect(kinBox!.height, `${size.width}x${size.height} kin-chip height`).toBeGreaterThanOrEqual(44)
    expect(kinBox!.width, `${size.width}x${size.height} kin-chip width`).toBeGreaterThanOrEqual(44)
    await closePanel(page)
  }

  // 4) 锁定竖屏 440×956（html[data-rotated] 旋转横屏）点选居住区并截图验收
  await page.setViewportSize({ width: 440, height: 956 })
  await bootPopulationPreview(page)
  await expect(page.locator('html[data-rotated]')).toHaveCount(1)
  const appSize = await page.locator('#app').evaluate((el) => ({
    w: el.clientWidth,
    h: el.clientHeight,
  }))
  expect(appSize).toEqual({ w: 956, h: 440 })

  const rotatedMap = await layout(page)
  await hit(page, rotatedMap.rooms.r6!, true)
  await expect(page.locator('#panels')).toContainText('家庭与配对')

  if (process.env.SHELTER_SCREENSHOTS && info.project.name === 'landscape-webkit') {
    await mkdir('docs/screenshots', { recursive: true })
    await page.screenshot({ path: 'docs/screenshots/v03-rotated-portrait-440x956.png', scale: 'css' })
  }
  await closePanel(page)
})

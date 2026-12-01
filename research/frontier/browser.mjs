import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const engine = process.env.WEBKIT ? webkit : chromium
const browser = await engine.launch(
  process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : {},
)
try {
  for (const [width, height] of [
    [1280, 800],
    [740, 360],
    [956, 440],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000 })
    const p = await context.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(new URL('index.html', import.meta.url).href)
    const click = (s) => p.getByRole('button', { name: s, exact: true }).click()
    await click('派遣居民')
    await p.locator('#weapon').selectOption('3')
    await click('派遣居民')
    await click('跳过时间')
    await p.reload()
    assert.match(await p.locator('#summary').innerText(), /券余额 452/)
    await p.getByRole('button', { name: '召回' }).first().click()
    await p.locator('#skip').fill('480')
    await click('跳过时间')
    await p.getByRole('button', { name: '领取' }).first().click()
    assert.match(await p.locator('#summary').innerText(), /已结束外出 2/)
    const [download] = await Promise.all([p.waitForEvent('download'), click('导出 JSON')])
    const stream = await download.createReadStream()
    let data = ''
    for await (const chunk of stream) data += chunk
    const result = JSON.parse(data)
    assert.equal(result.trips[0].phase, 'claimed')
    assert.equal(result.trips[1].p.weapon, 3)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    // Model a tab restored after an hour away and compare its cursor with explicit stepping.
    await p.evaluate(() => {
      const key = 'ridgepost.research.frontier.v1',
        state = JSON.parse(localStorage.getItem(key))
      const t = new Frontier.Trip(Frontier.recruit(), Frontier.defaults, 55, 2)
      state.trips.push({ ...t, seed: 55, cursor: t.roll.cursor(), departure: state.time })
      state.speed = 1
      state.carry = 0
      state.since = Date.now() - 3600000
      localStorage.setItem(key, JSON.stringify(state))
    })
    // Open a fresh page so the closing page cannot overwrite the prepared snapshot.
    const restored = await p.context().newPage()
    await restored.goto(p.url())
    assert(
      await restored.evaluate(() => {
        const v = JSON.parse(localStorage.getItem('ridgepost.research.frontier.v1')).trips[2]
        const t = new Frontier.Trip(Frontier.recruit(), Frontier.defaults, 55, 2)
        t.advance(60)
        return (
          v.elapsed === 60 &&
          v.hp === t.hp &&
          v.cursor === t.roll.cursor() &&
          JSON.stringify(v.log) === JSON.stringify(t.log)
        )
      }),
    )
    await restored.close()
    await p.getByRole('link', { name: '入口防御' }).click()
    await p.locator('#bridge').check()
    await click('生成入侵')
    const mapWidth = (await p.locator('#map').boundingBox()).width
    assert(mapWidth * 16 / 630 >= 12, 'Room labels should remain legible in landscape')
    await click('派出增援')
    for (let i = 0; i < 5; i++) await click('推进 10 秒')
    await click('撤退')
    for (let i = 0; i < 5; i++) await click('推进 10 秒')
    assert.match(await p.locator('#status').innerText(), /击退|撤走/)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    console.log(engine.name(), width, height, 'passed')
    await context.close()
  }
} finally {
  await browser.close()
}

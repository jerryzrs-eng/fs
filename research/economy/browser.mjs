import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
const engine = process.env.WEBKIT ? webkit : chromium
const b = await engine.launch(
  process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : {},
)
try {
  for (const [width, height] of [
    [1280, 800],
    [740, 360],
    [956, 440],
  ]) {
    const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 1000 })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(new URL('index.html', import.meta.url).href)
    const done = () =>
      p.waitForFunction(
        () =>
          document.querySelector('#run').disabled === false &&
          document.querySelector('#status').textContent.startsWith('完成'),
      )
    await done()
    assert.equal(await p.locator('#compare tbody tr').count(), 1)
    await p.locator('#batch').click()
    await done()
    assert.equal(await p.locator('#compare tbody tr').count(), 4)
    await p.locator('#checkpoint').selectOption('1')
    await p.locator('#metric').selectOption('water')
    for (const id of ['csv', 'json', 'report']) {
      const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#' + id).click()])
      let text = ''
      for await (const part of await d.createReadStream()) text += part.toString('utf8')
      if (id === 'json') {
        const data = JSON.parse(text)
        assert.equal(data.length, 4)
        assert.equal(data[0].c.seed, 731)
        assert(data[0].actions.length > 0)
      } else assert(text.length > 150)
    }
    await p.locator('#days').selectOption('90')
    await p.locator('#run').click()
    await p.locator('#cancel').click()
    assert.match(await p.locator('#status').innerText(), /取消/)
    assert.equal(await p.locator('#compare tbody tr').count(), 4)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.locator('#clear').click()
    assert.equal(await p.locator('#compare tbody tr').count(), 0)
    await p.locator('#restoreConfig').setInputFiles({
      name: 'example.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify([
          {
            c: {
              goal: 'balanced',
              rhythm: 'low',
              clicks: 10,
              logins: 0,
              minutes: 1,
              days: 1,
              seed: 83,
              factors: {},
            },
          },
        ]),
      ),
    })
    await p.waitForFunction(() => document.querySelector('#selected').textContent.includes('83'))
    assert.equal(await p.locator('#compare tbody tr').count(), 1)
    assert.deepEqual(errors, [])
    await p.close()
    console.log(engine.name(), width, height, 'passed')
  }
} finally {
  await b.close()
}

import { chromium, expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { boot, openPanel, snapshot } from '../browser/helpers'
import { decodeSave, encodeSave } from '../../src/storage/codec'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
async function entry(page: Page) {
  return page.locator('script[type=module][src]').getAttribute('src')
}

async function storedSnapshots(page: Page) {
  return page.evaluate(() => new Promise<{current: string; backup: string; revision: number}>((resolve, reject) => {
    const open = indexedDB.open('ridgepost-shelter')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('saves', 'readonly')
      const store = tx.objectStore('saves')
      const current = store.get('current'), backup = store.get('backup'), revision = store.get('revision')
      tx.oncomplete = () => {
        db.close()
        resolve({current: current.result, backup: backup.result, revision: revision.result})
      }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
}

// Use the same installed origin, service worker scope and IndexedDB before and
// after replacement. Other Playwright workers need their own scopes/profiles.
const oldPackages = [
  {version: '0.3.3', sha256: '5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182'},
  {version: '0.3.2', sha256: '03eee8a9921b16c5419fdbf7b7ce0ccc08c77f3f39f3a96159f0bfdef8efe7f6'},
  {version: '0.3.2.1', sha256: '0ca888f5f586067899698872d68289164a80238bdbd5777ae7197e0a61f75167'},
]
for (const {version: oldVersion, sha256} of oldPackages) {
  test('生产版同址覆盖与断网重开 v' + oldVersion + ' → v' + version, async ({ baseURL }) => {
    const fixture = readFileSync(oldVersion === '0.3.3'
      ? 'tests/fixtures/unified-v033/combat.json' : 'tests/fixtures/saves/survival-v5.json', 'utf8')
    const migrated = decodeSave(fixture)
    test.setTimeout(120_000)
    const dir = mkdtempSync('release-update-')
    const profile = mkdtempSync('release-profile-')
    const url = '/' + basename(dir) + '/?qa=1'
    const launch = async () => {
      const context = await chromium.launchPersistentContext(resolve(profile), {
        baseURL, executablePath: process.env.CONSOLE_CHROMIUM_PATH,
      })
      await context.addInitScript(now => { Date.now = () => now }, migrated.lastTick)
      return context
    }
    let context = await launch()
    try {
      const oldZip = 'delivery/ridgepost-v' + oldVersion + '-production.zip'
      expect(createHash('sha256').update(readFileSync(oldZip)).digest('hex')).toBe(sha256)
      execFileSync('python', ['-m', 'zipfile', '-e', oldZip, dir])
      const oldPage = await context.newPage()
      await boot(oldPage, url)
      await oldPage.waitForFunction(() => !!navigator.serviceWorker.controller)
      await openPanel(oldPage, 'settings')
      await oldPage.locator('[data-import]').setInputFiles({
        name: 'shelter.json', mimeType: 'application/json', buffer: Buffer.from(fixture),
      })
      await oldPage.locator('[data-action=confirm-import]').click()
      const oldState = JSON.parse(fixture).state
      await expect.poll(() => snapshot(oldPage)).toEqual(oldState)
      const oldSlots = await storedSnapshots(oldPage)
      expect(JSON.parse(oldSlots.current).schema).toBe(oldState.version)
      const oldEntry = await entry(oldPage)
      const oldCaches = await oldPage.evaluate(() => caches.keys())

      // Replace the served directory, including removal of obsolete bundles.
      rmSync(dir, {recursive: true})
      cpSync('dist', dir, {recursive: true})
      await oldPage.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
      await expect.poll(() => oldPage.evaluate(async () =>
        (await navigator.serviceWorker.ready).waiting?.state), {timeout: 35_000}).toBe('installed')
      expect(await entry(oldPage)).toBe(oldEntry)
      expect(await snapshot(oldPage)).toEqual(oldState)
      await openPanel(oldPage, 'settings')
      if (oldVersion === '0.3.2.1') await expect(oldPage.locator('.game-version')).toHaveText('岚谷前哨v0.3.2.1Build 7ac2c4d')
      else if (oldVersion === '0.3.3') await expect(oldPage.locator('.game-version')).toContainText('v0.3.3')
      else await expect(oldPage.locator('.game-version')).toHaveCount(0)

      await context.close()
      context = await launch()
      const next = await context.newPage()
      await boot(next, url)
      await next.waitForFunction(() => !!navigator.serviceWorker.controller)
      expect(await entry(next)).not.toBe(oldEntry)
      expect(await snapshot(next)).toEqual(migrated)
      const newSlots = await storedSnapshots(next)
      expect(newSlots.current).toBe(encodeSave(migrated))
      expect(newSlots.backup).toBe(oldSlots.current)
      expect(newSlots.revision).toBe(oldSlots.revision + 1)
      const currentCaches = await next.evaluate(() => caches.keys())
      expect(currentCaches).toHaveLength(1)
      expect(oldCaches).not.toContain(currentCaches[0])
      await openPanel(next, 'settings')
      const sha = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {encoding: 'utf8'}).trim()
      await expect(next.locator('.game-version')).toHaveText('岚谷前哨v' + version + 'Build ' + sha)
      await next.close()
      await context.close()

      // No source files remain. A fresh browser process must boot from the new
      // worker and retain the already migrated save, including combatants/gear.
      rmSync(dir, {recursive: true})
      expect((await fetch(new URL(url, baseURL))).status).toBe(404)
      context = await launch()
      const cold = await context.newPage()
      await boot(cold, url)
      expect(await snapshot(cold)).toEqual(migrated)
      expect(await storedSnapshots(cold)).toEqual(newSlots)
      await openPanel(cold, 'settings')
      await expect(cold.locator('.game-version')).toContainText('v' + version)
    } finally {
      await context.close()
      rmSync(profile, {recursive: true, force: true})
      rmSync(dir, {recursive: true, force: true})
    }
  })
}

import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { basename } from 'node:path'
import { boot, openPanel, snapshot } from '../browser/helpers'

test('覆盖更新：旧标签保持旧运行代码，新标签使用新缓存并继承原存档', async ({page,context}) => {
  test.setTimeout(90000)
  const dir = mkdtempSync('release-update-')
  try {
    execFileSync('python',['-m','zipfile','-e','delivery/ridgepost-v0.3.2-economy-recovery-production.zip',dir])
    const url='/'+basename(dir)+'/?qa=1'
    await boot(page,url)
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await openPanel(page,'settings')
    await page.locator('[data-action=save]').click()
    const old=await snapshot(page)
    cpSync('dist',dir,{recursive:true})
    await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()})
    await page.waitForFunction(async()=> (await navigator.serviceWorker.ready).waiting?.state==='installed')
    await expect(page.locator('.game-version')).toHaveCount(0)
    const next=await context.newPage()
    await next.goto('/dist/manifest.webmanifest')
    await page.close()
    await next.waitForFunction(async scope=>{
      const registration=await navigator.serviceWorker.getRegistration(scope)
      return registration?.active?.state==='activated' && !registration.waiting
    },url)
    await boot(next,url)
    await openPanel(next,'settings')
    await expect(next.locator('.game-version')).toContainText('Build '+execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).slice(0,7))
    expect((await snapshot(next)).started).toBe(old.started)
    expect((await snapshot(next)).residents.map(p=>p.id)).toEqual(old.residents.map(p=>p.id))
    await next.close()
  } finally {rmSync(dir,{recursive:true,force:true})}
})

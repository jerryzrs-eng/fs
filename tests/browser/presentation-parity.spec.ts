import { expect, type Browser, type Page } from '@playwright/test'
import { freemem, loadavg } from 'node:os'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { ENTRANCE_LEVELS, RAID, ROOM_TYPES, RULES } from '../../src/config/balance'
import type { Action, Kind, State } from '../../src/core/types'
import { encodeSave, decodeSave } from '../../src/storage/codec'
import { createGame, perform, receiveItem, trainingStatus, capacity } from '../../src/systems/game'
import { gateDefenseStatus, startRaid } from '../../src/systems/raids'
import { connected } from '../../src/systems/layout'
import { startInfestation } from '../../src/systems/combat'
import { boot, closePanel, hit, layout, openPanel, snapshot } from './helpers'
import { startOfflineSite, test } from './offline-site'

const start = 1_800_000_000_000
const modes = ['classic', 'v2'] as const
type Mode = typeof modes[number]
type Checkpoint = { label: string; lastTick: number; seed: number; sha256: string[] }

async function action(page: Page, name: string) {
  await page.locator('[data-action="' + name + '"]').first().click()
}

async function profile(page: Page, id: string) {
  await closePanel(page)
  await openPanel(page, 'people')
  await page.locator('[data-resident="' + id + '"]').first().click()
}

function apply(s: State, command: Action) {
  const result = perform(s, command)
  expect(result.ok, JSON.stringify(command) + ' · ' + result.message).toBe(true)
  return result
}

async function modeOf(page: Page) {
  return page.evaluate(() => (window as unknown as {
    __presentationDiagnostics(): {mode: Mode}
  }).__presentationDiagnostics().mode)
}

async function visible(page: Page) {
  await page.bringToFront()
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe('visible')
}

async function enter(page: Page, url: string, mode: Mode) {
  const route = new URL(url)
  route.searchParams.set('presentation', mode)
  await page.bringToFront()
  await boot(page, route.href)
  await visible(page)
  expect(await modeOf(page)).toBe(mode)
  expect(await page.evaluate(() => 'shelterTest' in window)).toBe(false)
}

type Replay = {
  url: string
  check(label: string, predicate?: (state: State) => boolean): Promise<State>
  importState(state: State, label: string): Promise<void>
  tick(time: number, label: string): Promise<State>
}

async function replay(
  browser: Browser,
  scenario: string,
  play: (page: Page, mode: Mode, sim: Replay) => Promise<State | void>,
) {
  const states: Record<Mode, Map<string, State>> = { classic: new Map(), v2: new Map() }
  let entry = '', bundleSha256 = ''
  function record(mode: Mode, label: string, state: State) {
    expect(states[mode].has(label), label).toBe(false)
    states[mode].set(label, state)
    if (mode === 'v2') expect(state, label).toEqual(states.classic.get(label))
    return state
  }
  // Each mode gets its own origin and only one visible game page. Close and
  // cold-start that mode before the next browser context takes foreground.
  for (const mode of modes) {
    const context = await browser.newContext()
    const site = await startOfflineSite(process.env.PRESENTATION_PARITY_DIST)
    try {
      // Preserve native timers, animation frames, performance.now and audio clocks.
      await context.addInitScript(now => { Date.now = () => now }, start)
      const page = await context.newPage()
      const pageErrors: string[] = []
      page.on('crash', () => pageErrors.push('page crashed'))
      page.on('pageerror', err => pageErrors.push(err.message))
      await enter(page, site.url, mode)
      const src = await page.locator('script[type=module][src]').getAttribute('src')
      const bundle = await page.request.get(new URL(src!, site.url).href)
      expect(bundle.ok()).toBe(true)
      const hash = createHash('sha256').update(await bundle.body()).digest('hex')
      if (mode === 'classic') {
        entry = src!
        bundleSha256 = hash
      } else {
        expect(src).toBe(entry)
        expect(hash).toBe(bundleSha256)
      }
      async function check(label: string, predicate: (s: State) => boolean = () => true) {
        return test.step(mode + ' · ' + label, async () => {
          await expect.poll(async () => predicate(await snapshot(page))).toBe(true)
          return record(mode, label, await snapshot(page))
        })
      }
      async function importState(s: State, label: string) {
        await closePanel(page)
        await openPanel(page, 'settings')
        await page.locator('input[data-import]').setInputFiles({
          name: 'parity.json', mimeType: 'application/json', buffer: Buffer.from(encodeSave(s)),
        })
        await action(page, 'confirm-import')
        await expect(page.locator('#panels')).toBeHidden()
        expect(await snapshot(page)).toEqual(s)
        await check(label)
      }
      async function tick(time: number, label: string) {
        await visible(page)
        await page.evaluate(now => { Date.now = () => now }, time)
        return test.step(mode + ' · ' + label, async () => {
          const readings: unknown[] = []
          try {
            // Read the cursor without serializing a full save on each poll. The
            // checkpoint still compares the entire published State after equality.
            await expect.poll(async () => {
              const before = performance.now()
              const value = await page.evaluate(() => {
                const view = window as Window & { __clockDiagnostics?: () => { lastTick: number } }
                return view.__clockDiagnostics?.() ?? { lastTick: window.__shelterSnapshot!().lastTick }
              })
              readings.push({ roundTripMs: Math.round(performance.now()-before), ...value })
              return value.lastTick
            }).toBe(time)
            const state = await snapshot(page)
            expect(state.lastTick).toBe(time)
            return record(mode, label, state)
          } catch (error) {
            const events = await readFile('/sys/fs/cgroup/memory.events','utf8').catch(() => null)
            const report = { scenario, mode, label, expected:time, readings, pageErrors,
              connected:browser.isConnected(), closed:page.isClosed(), hostFreeBytes:freemem(), load:loadavg(), cgroup:events }
            console.error('Clock checkpoint', JSON.stringify(report))
            await test.info().attach('clock-checkpoint',{body:JSON.stringify(report,null,2),contentType:'application/json'})
            throw error
          }
        })
      }
      const saved = await play(page, mode, { url: site.url, check, importState, tick })
      if (saved) {
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
        await page.close()
        await site.stop()
        await expect(fetch(site.url)).rejects.toThrow()
        const cold = await context.newPage()
        await enter(cold, site.url, mode)
        expect(record(mode, '断开源站后新页面启动', await snapshot(cold))).toEqual(saved)
      }
    } finally {
      await context.close()
      await site.stop()
    }
  }
  expect([...states.v2.keys()]).toEqual([...states.classic.keys()])
  if (process.env.PRESENTATION_EVIDENCE) {
    const checkpoints: Checkpoint[] = [...states.classic].map(([label, state]) => ({
      label, lastTick: state.lastTick, seed: state.seed,
      sha256: modes.map(m => createHash('sha256').update(encodeSave(states[m].get(label)!)).digest('hex')),
    }))
    const dir = 'docs/unified/evidence/parity'
    await mkdir(dir, {recursive:true})
    await writeFile(dir + '/' + test.info().project.name + '-' + scenario + '.json',
      JSON.stringify({ engine: browser.version(), entry, bundleSha256, scenario, checkpoints }, null, 2) + '\n')
  }
}

test.describe.configure({timeout: 240_000})

test('双表现层逐字段：新游戏、收取、招募、建造合并、升级拆除、切换、离线冷启动', async ({ browser }) => {
  await replay(browser, 'construction', async (p, mode, sim) => {
    const initial = await sim.check('全新避难所', s => s.version === 6)
    const power = initial.rooms.find(r => r.kind === 'power')!
    await hit(p, (await layout(p)).ready[power.id], false)
    await sim.check('收取第一批电力', s => s.rooms.find(r => r.id === power.id)!.progress < 1)
    await p.locator('#home-recruit').click()
    await sim.check('招募居民', s => s.residents.length === initial.residents.length + 1)

    const s = createGame(start)
    s.tutorial = 99
    s.resources.credits = 5000
    await sim.importState(s, '相同工程存档')
    await closePanel(p)
    await openPanel(p, 'build')
    await p.locator('[data-build=diner]').click()
    await expect.poll(async () => (await layout(p)).sites['-4,1']).toBeTruthy()
    await hit(p, (await layout(p)).sites['-4,1'], false)
    const built = await sim.check('独立房建造', s => s.rooms.some(r => r.kind === 'diner' && r.y === 1))
    const added = built.rooms.find(r => r.kind === 'diner' && r.y === 1)!
    await expect.poll(async () => (await layout(p)).rooms[added.id]).toBeTruthy()
    await hit(p, (await layout(p)).rooms[added.id], false)
    await action(p, 'demolish')
    await action(p, 'confirm-demolish')
    await sim.check('拆除独立房', s => !s.rooms.some(r => r.id === added.id))
    await openPanel(p, 'build')
    await p.locator('[data-build=quarters]').click()
    await expect.poll(async () => (await layout(p)).sites['-4,1']).toBeTruthy()
    await hit(p, (await layout(p)).sites['-4,1'], false)
    const merged = await sim.check('建造并合并宿舍', s => s.rooms.some(r => r.kind === 'quarters' && r.size === 2))
    const quarters = merged.rooms.find(r => r.kind === 'quarters')!
    const resident = merged.residents.find(r => r.roomId === quarters.id)!
    await profile(p, resident.id)
    await p.locator('[data-room="' + quarters.id + '"]').click()
    await action(p, 'upgrade')
    const saved = await sim.check('升级合并房间', s => s.rooms.some(r => r.id === quarters.id && r.level === 2))
    await openPanel(p, 'settings')
    for (const next of [mode === 'classic' ? 'v2' : 'classic', mode]) {
      await p.locator('#presentation-mode').selectOption(next)
      await expect.poll(() => modeOf(p)).toBe(next)
      expect(await snapshot(p)).toEqual(saved)
    }
    const download = p.waitForEvent('download')
    await action(p, 'export')
    const path = await (await download).path()
    expect(decodeSave(await readFile(path!, 'utf8'))).toEqual(saved)
    await closePanel(p)
    await enter(p, sim.url, mode)
    expect(await snapshot(p)).toEqual(saved)
    await sim.check('设置往返、导出、刷新')
    return saved
  })
})

test('双表现层逐字段：配对、出生、成年和七维训练', async ({browser}) => {
  await replay(browser, 'population', async (p, _mode, sim) => {
    const s = createGame(start)
    const quarters = s.rooms.find(r => r.kind === 'quarters')!
    const mother = s.residents.find(p => p.roomId === quarters.id)!
    const father = s.residents.find(p => p.sex === 'male')!
    apply(s, { type: 'recruit' })
    apply(s, { type: 'assign', residentId: father.id, roomId: quarters.id })
    await sim.importState(s, '家庭初始档')
    await profile(p, mother.id)
    await action(p, 'open-quarters-pair')
    await p.locator('[data-pair-father="' + father.id + '"]').click()
    await action(p, 'confirm-pair')
    await sim.check('配对', s => s.pairs.length === 1)
    const pregnant = await sim.tick(start + 60_000, '孕期开始')
    const due = pregnant.residents.find(p => p.id === mother.id)!.pregnancy!.dueAt
    await sim.tick(due, '到达预产期')
    await closePanel(p)
    await openPanel(p, 'people')
    await p.locator('[data-give-birth="' + mother.id + '"]').click()
    const family = await sim.check('新生儿', s => s.residents.length === 8)
    const child = family.residents.find(p => p.parents?.[0] === mother.id)!
    const grown = await sim.tick(child.adultAt!, '成年')
    expect(grown.residents.find(p => p.id === child.id)?.adultAt).toBe(null)
    const training = createGame(grown.lastTick)
    apply(training, {type:'recruit'})
    training.resources.credits = 50000
    training.peakPopulation = 18
    const rooms: Kind[] = ['strengthRoom','perceptionRoom','enduranceRoom','charismaRoom','intelligenceRoom','agilityRoom','luckRoom']
    for (const [i, kind] of rooms.entries()) {
      const room = apply(training, {type:'build', kind, x: 3 + i * 2, y:0})
      const resident = training.residents[i]
      apply(training, {type:'assign',residentId:resident.id,roomId:room.roomId!})
      resident.trainingSeconds = trainingStatus(training, resident.id)!.requiredSeconds - 1
    }
    training.resources.power = capacity(training).power
    await sim.importState(training, '七间正式训练设施')
    await sim.tick(training.lastTick + 1000, '七个岗位完成训练')
    for (const [i, kind] of rooms.entries()) {
      const resident = training.residents[i]
      const stat = ROOM_TYPES[kind].trainingStat!
      await profile(p, resident.id)
      await p.locator('[data-claim-training="' + resident.id + '"]').click()
      await sim.check('领取训练 ' + stat, s => s.residents[i].stats[stat] === resident.stats[stat] + 1)
    }
  })
})

test('双表现层逐字段：装备、火情、入侵增援与撤退、死亡医疗及休眠恢复', async ({browser}) => {
  await replay(browser, 'survival', async (p, _mode, sim) => {
    const s = createGame(start)
    s.tutorial = 99
    s.peakPopulation = 10
    s.resources.credits = 5000
    apply(s, { type: 'build', kind: 'storageRoom', x:-4, y:1 })
    await sim.importState(s, '仓库初始档')
    const [guard, second, cook, medic] = s.residents
    for (const kind of ['signalPistol','surveyCoat'] as const) {
      await closePanel(p)
      await openPanel(p, 'storage')
      await action(p, 'supply')
      await p.locator('[data-order-item="' + kind + '"]').click()
      await sim.check('订领 ' + kind, s => s.items.some(item => item.kind === kind))
      for (const id of [guard.id,second.id]) {
        await closePanel(p)
        if (id === guard.id) {
          await openPanel(p, 'storage')
          await p.locator('[data-stock-kind="' + kind + '"]').click()
        } else {
          await profile(p,guard.id)
          await p.locator('[data-slot="' + (kind === 'signalPistol' ? 'weapon' : 'outfit') + '"]').click()
        }
        await action(p, 'choose-holder')
        await p.locator('[data-item-target="' + id + '"]').click()
        await sim.check('穿戴或移交 ' + kind + ' ' + id, s => s.items.find(item => item.kind === kind)?.holderId === id)
      }
    }
    const kitchen = s.rooms.find(r => r.kind === 'diner')!
    s.seed = 634785765
    await sim.importState(s, '火情随机种子')
    await profile(p, cook.id)
    await p.locator('[data-room="' + kitchen.id + '"]').click()
    await action(p,'rush')
    await sim.check('加速引发火情', s => s.incidents.some(i => i.type === 'fire'))
    await sim.tick(start + 60_000, '灭火与恢复生产')
    expect((await snapshot(p)).incidents).toHaveLength(0)

    // The second seed describes a saved encounter before its first round. All subsequent
    // casualties, inventory changes and recoveries run in the production controllers.
    const encounter = createGame(start + 60_000)
    encounter.peakPopulation = 10
    encounter.tutorial = 99
    const medbay = apply(encounter,{type:'build',kind:'medbay',x:3,y:0}).roomId!
    apply(encounter, {type:'assign',residentId:medic.id,roomId:medbay})
    apply(encounter, {type:'equipItem',residentId:cook.id,itemId:encounter.items[0].id})
    expect(receiveItem(encounter,'arcCarbine').ok).toBe(true)
    apply(encounter,{type:'equipItem',residentId:guard.id,itemId:encounter.items.at(-1)!.id})
    encounter.rooms.find(r => r.id === medbay)!.progress = 1
    encounter.residents.find(r => r.id === cook.id)!.hp = 1
    expect(startInfestation(encounter,encounter.rooms.find(r => r.id === kitchen.id)!,'glowMoth',2).ok).toBe(true)
    await sim.importState(encounter, '内部生物入侵存档')
    await openPanel(p, 'settings')
    await p.locator('[data-motion="off"]').click()
    await closePanel(p)
    const casualty = await sim.tick(encounter.lastTick + RULES.combat.roundSeconds * 1000,'关闭动画后的交战')
    expect(casualty.residents.find(r => r.id === cook.id)!.hp).toBe(0)
    await p.locator('.guide-main').click()
    await action(p, 'assign-picker')
    await p.locator('[data-assign-person="' + second.id + '"]').click()
    await sim.check('增援', s => s.residents.find(r => r.id === second.id)?.roomId === kitchen.id)
    await p.locator('[data-withdraw="' + second.id + '"]').click()
    await sim.check('撤退', s => s.residents.find(r => r.id === second.id)?.roomId === null)
    await action(p,'assign-picker')
    await p.locator('[data-assign-person="' + guard.id + '"]').click()
    await sim.check('持械增援',s => s.residents.find(r => r.id === guard.id)?.roomId === kitchen.id)
    const end = encounter.lastTick + 24_000
    const victory = await sim.tick(end,'击退入侵')
    expect(victory.incidents).toHaveLength(0)
    await profile(p,medic.id)
    await p.locator('[data-room="' + medbay + '"]').click()
    await action(p,'collect')
    await sim.check('医疗包收取', s => s.medical.kits > 0)
    await profile(p,cook.id)
    await action(p,'revive')
    const revived = await sim.check('居民复活', s => s.residents.find(r => r.id === cook.id)!.hp > 0)
    await action(p,'heal')
    await sim.check('治疗', s => s.medical.kits === revived.medical.kits - 1)
    const wake = end + 3 * 86_400_000
    await visible(p)
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
    await p.evaluate(now => { Date.now = () => now }, wake)
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
    await sim.check('后台三日后恢复', s => s.lastTick === wake)
  })
})

test('双表现层逐字段：外袭攻门、跨层、守卫接战、修复、领奖及三级入口', async ({browser}) => {
  await replay(browser, 'defense', async (p, mode, sim) => {
    const s = createGame(start)
    s.tutorial = 99
    s.resources.credits = 2400
    const gate = s.rooms.find(room => room.kind === 'entrance')!
    const lower = s.rooms.find(room => room.kind === 'quarters')!
    const guard = s.residents[0]
    for (const resident of s.residents) apply(s, {type:'assign', residentId:resident.id, roomId:null})
    apply(s, {type:'assign', residentId:guard.id, roomId:lower.id})
    apply(s, {type:'equipItem', residentId:guard.id, itemId:s.items[0].id})
    expect(receiveItem(s, 'beaconCaster').ok).toBe(true)
    apply(s, {type:'equipItem', residentId:guard.id, itemId:s.items.at(-1)!.id})
    expect(startRaid(s, 1).ok).toBe(true)
    await sim.importState(s, '已发布的外袭预警')
    const enemy = s.raid!.enemies[0]
    let time = start
    async function advanceBy(seconds: number, label: string) {
      time += seconds * 1000
      return sim.tick(time, label)
    }

    const warning = await advanceBy(RAID.warningSeconds, '到达入口开始攻门')
    expect(warning.raid).toMatchObject({phase:'breaching', gateHp:ENTRANCE_LEVELS[0].hp})
    const damage = await advanceBy(1, '门体首次受损')
    expect(damage.raid!.gateHp).toBe(ENTRANCE_LEVELS[0].hp - RAID.gateDamage)
    const breached = await advanceBy(Math.ceil(damage.raid!.gateHp / RAID.gateDamage), '破门进入入口')
    expect(breached.raid).toMatchObject({phase:'combat', roomId:gate.id, gateHp:0})

    // Keep the current raid, resident equipment, reward queue and model cursor intact
    // while rebuilding the renderer in the middle of the active encounter.
    await openPanel(p, 'settings')
    for (const next of [mode === 'v2' ? 'classic' : 'v2', mode]) {
      await p.locator('#presentation-mode').selectOption(next)
      await expect.poll(() => modeOf(p)).toBe(next)
      expect(await snapshot(p)).toEqual(breached)
    }
    await closePanel(p)
    let active = await advanceBy(RAID.roomSeconds, '入口清空后沿真实通路进发')
    let crossedFloor = false
    for (let hop = 1; hop <= RAID.maxMoves; hop++) {
      const raid = active.raid!
      expect(raid.phase).toBe('moving')
      const from = active.rooms.find(room => room.id === raid.roomId)!
      const to = active.rooms.find(room => room.id === raid.targetId)!
      expect(connected(from, to)).toBe(true)
      active = await advanceBy(raid.remaining, '抵达相邻房间 ' + hop)
      expect(active.raid!.roomId).toBe(to.id)
      expect(active.raid!.enemies[0]).toEqual(enemy)
      if (from.y !== to.y) crossedFloor = true
      if (to.id === lower.id) break
      if (active.raid!.phase === 'combat')
        active = await advanceBy(active.raid!.remaining, '空房停工结束 ' + hop)
    }
    expect(crossedFloor).toBe(true)
    expect(active.raid).toMatchObject({phase:'combat', roomId:lower.id})
    const clash = await advanceBy(RULES.combat.roundSeconds, '地下守卫首次交战')
    expect(clash.raid!.enemies.length === 0 || clash.raid!.enemies[0].hp < enemy.hp).toBe(true)
    let end = clash
    for (let round = 2; end.raid?.phase === 'combat' && round <= 10; round++)
      end = await advanceBy(RULES.combat.roundSeconds, '地下守卫交战回合 ' + round)
    expect(end.raid).toMatchObject({phase:'resolved', outcome:'repelled'})
    expect(gateDefenseStatus(end).hp).toBe(ENTRANCE_LEVELS[0].hp)
    expect(end.resources.credits).toBe(s.resources.credits)
    expect(end.raidRewards).toHaveLength(1)
    await advanceBy(1, '战后门体修复、敌群清理、战果待领')
    await p.locator('.guide-main').click()
    await p.locator('[data-claim-raid]').click()
    const claimed = await sim.check('通过入口领取本波战果', state => !state.raidRewards.length)
    expect(claimed.resources.credits).toBe(s.resources.credits + RAID.credits)
    await expect(p.locator('[data-claim-raid]')).toHaveCount(0)
    let upgraded = claimed
    for (const level of [2, 3]) {
      const credits = upgraded.resources.credits
      await p.locator('[data-gate-upgrade]').click()
      upgraded = await sim.check('升级为 ' + level + ' 级入口',
        state => state.rooms.find(room => room.id === gate.id)?.level === level)
      expect(upgraded.resources.credits).toBe(credits - ENTRANCE_LEVELS[level - 1].cost)
      expect(gateDefenseStatus(upgraded).hp).toBe(ENTRANCE_LEVELS[level - 1].hp)
    }
    await closePanel(p)
  })
})

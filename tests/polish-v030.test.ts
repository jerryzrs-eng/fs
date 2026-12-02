import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Result, Stat, State } from '../src/core/types'
import { createGame } from '../src/systems/game'
import {
  queryPortraitIndex,
  queryResidentRadar,
  type GrowthViewAdapter,
  type PresentationController,
  type PresentationState,
  type TestCommand,
} from '../src/ui/growth-view'
import { createPanels } from '../src/ui/panels'
import { createMockController } from './fixtures/controller'
import {
  MiniEvent,
  installMiniDom,
  type MiniButtonElement,
  type MiniDocument,
  type MiniElement,
  type MiniInputElement,
  type MiniSelectElement,
} from './helpers/mini-dom'

describe('v0.3.0 体验优化：性别一致头像、Phaser 动画图集、正七边形雷达图与测试控制台 UI', () => {
  let doc: MiniDocument
  let app: MiniElement
  let host: MiniElement

  beforeEach(() => {
    doc = installMiniDom()
    app = doc.createElement('main')
    app.id = 'app'
    host = doc.createElement('section')
    host.id = 'panels'
    app.append(host)
    doc.body.append(app)
  })

  it('校验 32 种合法 look 在男女成人与儿童上的头像映射一致性，并核查图集资源完整性', () => {
    const maleSet = new Set<number>()
    const femaleSet = new Set<number>()
    for (let look = 0; look < 32; look++) {
      const mIdx = queryPortraitIndex({ sex: 'male', look })
      const fIdx = queryPortraitIndex({ sex: 'female', look })
      expect([0, 2, 4]).toContain(mIdx)
      expect([1, 3, 5]).toContain(fIdx)
      maleSet.add(mIdx)
      femaleSet.add(fIdx)
    }
    expect([...maleSet].sort()).toEqual([0, 2, 4])
    expect([...femaleSet].sort()).toEqual([1, 3, 5])

    for (let i = 0; i < 6; i++) {
      const adultSvg = new URL(`../public/assets/art/person-${i}.svg`, import.meta.url)
      const childSvg = new URL(`../public/assets/art/person-${i}-child.svg`, import.meta.url)
      const animSvg = new URL(`../public/assets/art/person-${i}-anim.svg`, import.meta.url)
      expect(existsSync(adultSvg)).toBe(true)
      expect(existsSync(childSvg)).toBe(true)
      expect(existsSync(animSvg)).toBe(true)
      expect(readFileSync(adultSvg, 'utf8')).toContain('viewBox="0 0 32 54"')
      expect(readFileSync(childSvg, 'utf8')).toContain('viewBox="0 0 32 54"')
      expect(readFileSync(animSvg, 'utf8')).toContain('viewBox="0 0 128 1134"')
    }

    const state = createGame(1_700_000_000_000) as unknown as PresentationState
    // 故意制造性别与旧奇偶相反的 look（女配偶数 0/2/4，男配奇数 1/3/5），验证名册与档案仍严格匹配性别
    state.residents[0]!.sex = 'female'
    state.residents[0]!.look = 0
    state.residents[1]!.sex = 'male'
    state.residents[1]!.look = 1
    state.residents[2]!.sex = 'female'
    state.residents[2]!.look = 28
    state.residents[2]!.adultAt = state.lastTick + 3_600_000
    state.residents[2]!.roomId = null

    const c = createMockController(state as unknown as State)
    const panels = createPanels(host as unknown as HTMLElement, c)
    panels.open('people')

    const rows = host.querySelectorAll('.fp-person')
    expect(rows[0]?.querySelector('.fp-portrait')?.getAttribute('data-portrait')).toBe('1')
    expect(rows[0]?.querySelector('img')?.getAttribute('src')).toContain('person-1.svg')
    expect(rows[1]?.querySelector('.fp-portrait')?.getAttribute('data-portrait')).toBe('0')
    expect(rows[1]?.querySelector('img')?.getAttribute('src')).toContain('person-0.svg')
    expect(rows[2]?.querySelector('.fp-portrait')?.getAttribute('data-portrait')).toBe('5')
    expect(rows[2]?.querySelector('img')?.getAttribute('src')).toContain('person-5-child.svg')
  })

  it('居民档案默认展开正七边形雷达图并折叠原列表，复用单次 residentRadar 查询且几何半径精确', () => {
    const state = createGame(1_700_000_000_000)
    const resident = state.residents[0]!
    resident.stats = { S: 9, P: 6, E: 8, C: 4, I: 7, A: 5, L: 3 }
    state.items.find(item => item.kind === 'workGloves')!.holderId = resident.id

    const radarSpy = vi.fn((s: PresentationState, residentId: string) => queryResidentRadar(s, residentId))
    const adapter: GrowthViewAdapter = {
      residentRadar: radarSpy,
    }
    const c = createMockController(state as unknown as State)
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)
    c.open.mockImplementation((v, target) => panels.open(v, target))

    panels.open('resident', resident.id)
    expect(radarSpy).toHaveBeenCalledTimes(1)

    const chart = host.querySelector('[data-radar-chart]')
    expect(chart).toBeTruthy()
    expect(chart?.getAttribute('data-radar-max')).toBe('12')

    const vertices = host.querySelectorAll('[data-radar-vertex]')
    expect(vertices).toHaveLength(7)
    // S: base 9 + gloves 2 = effective 11 -> ratio 11/12 = 0.9167
    expect(vertices[0]?.getAttribute('data-radar-vertex')).toBe('S')
    expect(Number(vertices[0]?.getAttribute('data-ratio'))).toBeCloseTo(11 / 12, 3)

    // 校验正七边形顶点等角 2π/7 分布（中心 cx=154, cy=107）
    const cx = 154
    const cy = 107
    const step = (Math.PI * 2) / 7
    vertices.forEach((v, i) => {
      const vx = Number(v.getAttribute('cx')) - cx
      const vy = Number(v.getAttribute('cy')) - cy
      const angle = Math.atan2(vy, vx)
      const expected = Math.atan2(Math.sin(-Math.PI / 2 + i * step), Math.cos(-Math.PI / 2 + i * step))
      expect(angle).toBeCloseTo(expected, 2)
    })

    // 七项数值标签均显示在雷达图上
    const labels = host.querySelectorAll('[data-radar-axis]')
    expect(labels.map((el) => el.getAttribute('data-radar-axis'))).toEqual(['S', 'P', 'E', 'C', 'I', 'A', 'L'])
    expect(labels[0]?.textContent).toContain('11(+2)')
    expect(labels[1]?.textContent).toContain('6')

    // 原列表默认折叠，点击切换展开与收起，切换其他居民重置为折叠
    const toggleBtn = host.querySelector<MiniButtonElement>('[data-action="toggle-stats-list"]')!
    const collapseBox = host.querySelector('[data-stats-list]')!
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false')
    expect(collapseBox.hidden).toBe(true)

    toggleBtn.click()
    expect(host.querySelector('[data-action="toggle-stats-list"]')?.getAttribute('aria-expanded')).toBe('true')
    expect(host.querySelector('[data-stats-list]')?.hidden).toBe(false)
    expect(host.querySelectorAll('.fp-stats [data-stat]')).toHaveLength(7)

    panels.open('resident', state.residents[1]!.id)
    expect(host.querySelector('[data-action="toggle-stats-list"]')?.getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector('[data-stats-list]')?.hidden).toBe(true)
  })

  it('测试控制台仅在 testCommand 存在时挂载，支持六类命令、错误反馈与重置二次确认', async () => {
    const state = createGame(1_700_000_000_000) as unknown as PresentationState

    // 1) 无 testCommand 时不暴露任何入口或面板
    const plainCtrl = createMockController(state as unknown as State)
    const plainPanels = createPanels(host as unknown as HTMLElement, plainCtrl)
    plainPanels.open('settings')
    expect(host.querySelector('[data-action="open-test-console"]')).toBeNull()
    await Promise.resolve()
    expect(app.querySelector('#test-console')).toBeNull()
    expect(app.querySelector('#test-console-pill')).toBeNull()

    // 2) 提供 testCommand 时动态挂载独立控制台并响应全部六类命令
    const host2 = doc.createElement('section')
    app.append(host2)
    const commands: TestCommand[] = []
    let nextResult: Result = { ok: true, message: '测试命令已执行' }

    const testCtrl: PresentationController = {
      ...(createMockController(state as unknown as State) as unknown as PresentationController),
      testCommand: vi.fn(async (cmd: TestCommand) => {
        commands.push(cmd)
        if (!nextResult.ok) return nextResult
        if (cmd.type === 'setCredits') state.resources.credits = cmd.amount
        if (cmd.type === 'setStat') {
          const p = state.residents.find((r) => r.id === cmd.residentId)
          if (p) p.stats[cmd.stat] = cmd.value
        }
        return nextResult
      }),
    }
    const panels = createPanels(host2 as unknown as HTMLElement, testCtrl)
    testCtrl.close = () => panels.close()

    // 等待动态 import('./test-console') 完成
    await vi.waitFor(() => {
      expect(app.querySelector('#test-console')).toBeTruthy()
    })

    const consoleEl = app.querySelector('#test-console')!
    const pillEl = app.querySelector<MiniButtonElement>('#test-console-pill')!
    expect(consoleEl.hidden).toBe(true)
    expect(pillEl).toBeNull()

    // 从设置页打开控制台：自动收起右侧设置面板，展开左侧独立控制台
    panels.open('settings')
    host2.querySelector<MiniButtonElement>('[data-action="advanced"]')!.click()
    const openBtn = host2.querySelector<MiniButtonElement>('[data-action="open-test-console"]')!
    expect(openBtn).toBeTruthy()
    openBtn.click()
    expect(host2.hidden).toBe(true)
    expect(consoleEl.hidden).toBe(false)


    // (a) setCredits
    consoleEl.querySelector<MiniButtonElement>('[data-tc-credit-preset="5000"]')!.click()
    await vi.waitFor(() => expect(commands).toContainEqual({ type: 'setCredits', amount: 5000 }))
    expect(state.resources.credits).toBe(5000)

    // (b) generateResident（模拟满床拒绝与成功）
    nextResult = { ok: false, message: '床位不足' }
    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="generate-resident"]')!.click()
    await vi.waitFor(() => expect(consoleEl.querySelector('[data-tc-status]')?.textContent).toContain('床位不足'))
    expect(consoleEl.querySelector('[data-tc-status]')?.classList.contains('is-error')).toBe(true)

    nextResult = { ok: true, message: '测试命令已执行' }
    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="generate-resident"]')!.click()
    await vi.waitFor(() => expect(commands.filter((c) => c.type === 'generateResident')).toHaveLength(2))

    // (c) setStat
    const statSelect = consoleEl.querySelector<MiniSelectElement>('[data-tc-stat]')!
    statSelect.value = 'E'
    statSelect.dispatchEvent(new MiniEvent('change'))
    const statInput = consoleEl.querySelector<MiniInputElement>('[data-tc-stat-value]')!
    statInput.value = '8'
    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="set-stat"]')!.click()
    await vi.waitFor(() =>
      expect(commands).toContainEqual({
        type: 'setStat',
        residentId: state.residents[0]!.id,
        stat: 'E' as Stat,
        value: 8,
      })
    )

    // (d) advanceTime（foreground 与 offline）
    consoleEl.querySelector<MiniButtonElement>('[data-tc-advance="60"]')!.click()
    await vi.waitFor(() =>
      expect(commands).toContainEqual({ type: 'advanceTime', seconds: 60, mode: 'foreground' })
    )
    consoleEl.querySelector<MiniButtonElement>('[data-tc-time-mode="offline"]')!.click()
    consoleEl.querySelector<MiniButtonElement>('[data-tc-advance="3600"]')!.click()
    await vi.waitFor(() =>
      expect(commands).toContainEqual({ type: 'advanceTime', seconds: 3600, mode: 'offline' })
    )

    // (e) triggerFire
    const roomSelect = consoleEl.querySelector<MiniSelectElement>('[data-tc-room]')!
    const targetRoomId = roomSelect.value
    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="trigger-fire"]')!.click()
    await vi.waitFor(() => expect(commands).toContainEqual({ type: 'triggerFire', roomId: targetRoomId }))

    // (f) resetTestSave 显式二次确认
    const armBtn = consoleEl.querySelector<MiniButtonElement>('[data-tc-action="arm-reset"]')!
    const confirmBox = consoleEl.querySelector('[data-tc-reset-confirm]')!
    expect(confirmBox.hidden).toBe(true)
    armBtn.click()
    expect(confirmBox.hidden).toBe(false)
    expect(commands.some((c) => c.type === 'resetTestSave')).toBe(false)

    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="cancel-reset"]')!.click()
    expect(confirmBox.hidden).toBe(true)

    armBtn.click()
    consoleEl.querySelector<MiniButtonElement>('[data-tc-action="confirm-reset"]')!.click()
    await vi.waitFor(() => expect(commands).toContainEqual({ type: 'resetTestSave', confirm: true }))
    expect(confirmBox.hidden).toBe(true)
  })
})

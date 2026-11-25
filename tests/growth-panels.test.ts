import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Action, Result, Stat, State } from '../src/core/types'
import { decodeSave } from '../src/storage/codec'
import type {
  GearView,
  GrowthViewAdapter,
  PresentationState,
  StatBreakdown,
  TrainingView,
} from '../src/ui/growth-view'
import { createPanels } from '../src/ui/panels'
import { createMockController } from './fixtures/controller'
import { MiniEvent, installMiniDom, type MiniButtonElement, type MiniDocument, type MiniElement } from './helpers/mini-dom'

interface GrowthPreviewFixture {
  residentId: string
  item: GearView
  strength: StatBreakdown
  training: TrainingView[]
}

const preview: GrowthPreviewFixture = JSON.parse(
  readFileSync(new URL('./fixtures/growth-preview.json', import.meta.url), 'utf8')
)

function loadSave(name: string): State {
  const decoded = decodeSave(readFileSync(new URL(`./fixtures/saves/${name}.json`, import.meta.url), 'utf8'))
  const record = decoded as unknown as Record<string, unknown>
  if (!('gear' in record)) record.gear = { kind: 'workGloves', holderId: null }
  for (const person of decoded.residents as unknown as Record<string, unknown>[]) {
    if (!('trainingSeconds' in person)) person.trainingSeconds = 0
  }
  return decoded
}

describe('v0.2 居民档案、装备与力量训练室面板组件测试', () => {
  let doc: MiniDocument
  let host: MiniElement
  let opener: MiniButtonElement

  beforeEach(() => {
    doc = installMiniDom()
    opener = doc.createElement('button') as MiniButtonElement
    host = doc.createElement('section')
    doc.body.append(opener, host)
    opener.focus()
  })

  it('渲染基础值、装备加成与有效值，覆盖在库、本人佩戴与他人持有三种手套状态并记录命令', async () => {
    const initial = loadSave('incident-v1')
    const target = initial.residents.find((r) => r.id === preview.residentId)!
    const other = initial.residents.find((r) => r.id !== preview.residentId)!
    target.stats.S = preview.strength.base

    let gear: GearView = { kind: 'workGloves', holderId: null }
    const c = createMockController(initial)
    const adapter: GrowthViewAdapter = {
      gear: () => gear,
      statBreakdown: (s, residentId, stat: Stat) => {
        const person = s.residents.find((p) => p.id === residentId)
        if (!person) return null
        if (stat === 'S' && gear.holderId === residentId) return preview.strength
        return { base: person.stats[stat], bonus: 0, effective: person.stats[stat] }
      },
      trainingStatus: () => preview.training[5]!,
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)
    c.open.mockImplementation((nextView, nextId) => panels.open(nextView, nextId))
    c.close.mockImplementation(() => panels.close())

    // 1) 在库状态：基础 4、加成 +0、有效 4，可点击穿戴
    panels.open('resident', target.id)
    expect(host.querySelector('[data-breakdown="base"] strong')?.textContent).toBe('4')
    expect(host.querySelector('[data-breakdown="bonus"] strong')?.textContent).toBe('+0')
    expect(host.querySelector('[data-breakdown="effective"] strong')?.textContent).toBe('4')
    expect(host.querySelector('[data-gear-state="available"]')).toBeTruthy()

    c.act.mockImplementationOnce(async () => {
      gear = { ...preview.item }
      return { ok: true, message: '已穿戴工作手套' }
    })
    const equipBtn = host.querySelector<MiniButtonElement>('[data-action="equip"]')!
    expect(equipBtn.disabled).toBe(false)
    equipBtn.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({ type: 'equip', residentId: target.id })
    })

    // 2) 本人佩戴（growth-preview strength 4 / +2 / 6）：显示装备来源与卸下入口
    expect(host.querySelector('[data-breakdown="base"] strong')?.textContent).toBe('4')
    expect(host.querySelector('[data-breakdown="bonus"] span')?.textContent).toBe('工作手套')
    expect(host.querySelector('[data-breakdown="bonus"] strong')?.textContent).toBe('+2')
    expect(host.querySelector('[data-breakdown="effective"] strong')?.textContent).toBe('6')
    expect(host.querySelector('[data-stat="S"]')?.classList.contains('is-boosted')).toBe(true)
    expect(host.querySelector('[data-gear-state="equipped"]')).toBeTruthy()

    c.act.mockImplementationOnce(async () => {
      gear = { kind: 'workGloves', holderId: other.id }
      return { ok: true, message: '已卸下工作手套' }
    })
    host.querySelector<MiniButtonElement>('[data-action="unequip"]')!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({ type: 'unequip', residentId: target.id })
    })

    // 3) 他人持有：显示持有人姓名，禁用穿戴，并提供一键前往持有人档案入口
    expect(host.querySelector('[data-gear-state="held"]')?.textContent).toContain(other.name)
    const heldEquip = host.querySelector<MiniButtonElement>('[data-action="equip"]')!
    expect(heldEquip.disabled).toBe(true)
    const jumpHolder = host.querySelector<MiniButtonElement>(`.fp-holder-link[data-resident="${other.id}"]`)!
    expect(jumpHolder).toBeTruthy()
    jumpHolder.click()
    expect(c.open).toHaveBeenCalledWith('resident', other.id)
    expect(host.querySelector('h3')?.textContent).toBe(other.name)
  })

  it('完整覆盖 growth-preview 的六种训练状态，并在满轮及停电满轮时发出 claimTraining 命令', async () => {
    const base = loadSave('incident-v1')
    const state: PresentationState = {
      ...structuredClone(base),
      version: 2,
      gear: { kind: 'workGloves', holderId: null },
      incidents: [],
      rooms: [
        ...structuredClone(base.rooms),
        { id: 'r90', kind: 'strengthRoom', x: -4, y: 1, size: 1, level: 1, progress: 0, heat: 0 },
      ],
    }
    const trainee = state.residents.find((r) => r.id === preview.residentId)!
    trainee.roomId = 'r90'
    trainee.stats.S = preview.strength.base

    let currentTraining: TrainingView = preview.training[0]!
    let powered = true
    const c = createMockController(state as unknown as State)
    const adapter: GrowthViewAdapter = {
      enableStrengthBuild: true,
      isPowered: (_s, room) => (room.id === 'r90' ? powered : true),
      trainingStatus: (_s, residentId) => (residentId === trainee.id ? currentTraining : preview.training[5]!),
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)
    c.close.mockImplementation(() => panels.close())

    const expectedBadges: Record<TrainingView['status'], string> = {
      active: '训练中',
      noPower: '停电暂停',
      fire: '火情暂停',
      ready: '可领取',
      max: '力量已满',
      unassigned: '未派驻',
    }

    for (const sample of preview.training) {
      currentTraining = sample
      powered = sample.status !== 'noPower'
      state.incidents =
        sample.status === 'fire'
          ? [{ type: 'fire', roomId: 'r90', strength: 20, age: 4, spread: false }]
          : []
      c.state = () => state as unknown as State

      panels.open('room', 'r90')
      const card = host.querySelector(`[data-trainee="${trainee.id}"]`)!
      expect(card.getAttribute('data-training-status')).toBe(sample.status)
      expect(card.querySelector('.fp-status-pill')?.textContent).toBe(expectedBadges[sample.status])

      // 训练室不暴露资源收取、加速或升级按钮
      expect(host.querySelector('[data-action="collect"]')).toBeNull()
      expect(host.querySelector('[data-action="rush"]')).toBeNull()
      expect(host.querySelector('[data-action="upgrade"]')).toBeNull()

      if (sample.requiredSeconds > 0) {
        expect(card.textContent).toContain(`${sample.elapsedSeconds} / ${sample.requiredSeconds} 秒`)
      }
      const claimBtn = card.querySelector<MiniButtonElement>(`[data-claim-training="${trainee.id}"]`)
      if (sample.status === 'ready') {
        expect(claimBtn).toBeTruthy()
      } else {
        expect(claimBtn).toBeNull()
      }
    }

    // 验证满轮在停电状态下仍可领取（GROWTH_V02: 满轮可以在停电时领取）
    currentTraining = preview.training.find((t) => t.status === 'ready')!
    powered = false
    state.incidents = []
    panels.refresh()
    expect(host.textContent).toContain('电力不足，训练已暂停；已完成轮次仍可领取')
    c.act.mockResolvedValueOnce({ ok: true, message: '基础力量提升至 5' })
    host.querySelector<MiniButtonElement>(`[data-claim-training="${trainee.id}"]`)!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({ type: 'claimTraining', residentId: trainee.id })
    })
  })

  it('发电站调入名单按模型查询的有效力量排序，建造目录包含力量训练室', () => {
    const state = loadSave('starter-v1')
    const powerRoom = state.rooms.find((r) => r.kind === 'power')!
    state.residents.find((r) => r.roomId === powerRoom.id)!.roomId = null
    const candidates = state.residents.filter((r) => r.roomId !== powerRoom.id)
    const [gloved, mid, low] = candidates
    gloved!.stats.S = 4 // 基础 4，佩戴手套有效 6
    mid!.stats.S = 5 // 基础 5，有效 5
    low!.stats.S = 3 // 基础 3，有效 3
    for (const extra of candidates.slice(3)) extra.stats.S = 2

    const c = createMockController(state)
    const adapter: GrowthViewAdapter = {
      enableStrengthBuild: true,
      gear: () => ({ kind: 'workGloves', holderId: gloved!.id }),
      statBreakdown: (s, residentId, stat) => {
        const p = s.residents.find((item) => item.id === residentId)
        if (!p) return null
        if (stat === 'S' && residentId === gloved!.id) return { base: 4, bonus: 2, effective: 6 }
        return { base: p.stats[stat], bonus: 0, effective: p.stats[stat] }
      },
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)

    panels.open('room', powerRoom.id)
    host.querySelector<MiniButtonElement>('[data-action="assign-picker"]')!.click()
    const rows = host.querySelectorAll<MiniButtonElement>('[data-assign-person]')
    expect(rows.slice(0, 3).map((row) => row.dataset.assignPerson)).toEqual([gloved!.id, mid!.id, low!.id])
    expect(rows[0]!.textContent).toContain('S · 6 (+2)')

    panels.open('build')
    const strengthBuild = host.querySelector<MiniButtonElement>('[data-build="strengthRoom"]')!
    expect(strengthBuild).toBeTruthy()
    expect(strengthBuild.textContent).toContain('力量训练室')
    expect(strengthBuild.textContent).toContain('150')
    strengthBuild.click()
    expect(c.place).toHaveBeenCalledWith('strengthRoom' as never)
  })

  it('按钮等待 act 结果防连点，拒绝后显示原因并允许重试，切换档案丢弃旧选择，关闭恢复焦点', async () => {
    const state = loadSave('starter-v1')
    const [first, second] = state.residents
    let gear: GearView = { kind: 'workGloves', holderId: null }
    const c = createMockController(state)
    const adapter: GrowthViewAdapter = {
      gear: () => gear,
      trainingStatus: () => preview.training[5]!,
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)
    c.close.mockImplementation(() => panels.close())

    panels.open('resident', first!.id)
    let resolveAct!: (value: Result) => void
    c.act.mockImplementationOnce(
      (_action: Action) =>
        new Promise<Result>((resolve) => {
          resolveAct = resolve
        })
    )

    const equipBtn = host.querySelector<MiniButtonElement>('[data-action="equip"]')!
    equipBtn.click()
    // 等待期间按钮进入忙碌禁用态，重复点击不会重复触发 act
    const pendingBtn = host.querySelector<MiniButtonElement>('[data-action="equip"]')!
    expect(pendingBtn.disabled).toBe(true)
    expect(pendingBtn.textContent).toContain('穿戴中')
    pendingBtn.click()
    expect(c.act).toHaveBeenCalledTimes(1)

    // 返回拒绝结果后展示错误提示并恢复可重试状态
    resolveAct({ ok: false, message: '工作手套已被占用，请先卸下' })
    await vi.waitFor(() => {
      expect(host.querySelector('.fp-feedback')?.textContent).toContain('工作手套已被占用，请先卸下')
    })
    const retryBtn = host.querySelector<MiniButtonElement>('[data-action="equip"]')!
    expect(retryBtn.disabled).toBe(false)

    // 重试成功
    c.act.mockImplementationOnce(async () => {
      gear = { kind: 'workGloves', holderId: first!.id }
      return { ok: true, message: '已穿戴工作手套' }
    })
    retryBtn.click()
    await vi.waitFor(() => {
      expect(host.querySelector('[data-gear-state="equipped"]')).toBeTruthy()
    })
    expect(host.querySelector('.fp-feedback')).toBeNull()

    // 打开分配房间子页后切换到另一位居民档案：丢弃旧子页与在途请求结果
    host.querySelector<MiniButtonElement>('[data-action="assign-picker"]')!.click()
    expect(host.querySelector('[data-action="back"]')).toBeTruthy()
    let staleResolve!: (value: Result) => void
    c.act.mockImplementationOnce(
      () =>
        new Promise<Result>((resolve) => {
          staleResolve = resolve
        })
    )
    host.querySelector<MiniButtonElement>('[data-assign-room]')!.click()

    panels.open('resident', second!.id)
    expect(host.querySelector('[data-action="back"]')).toBeNull()
    expect(host.querySelector('h3')?.textContent).toBe(second!.name)
    staleResolve({ ok: false, message: '旧档案的过期错误不应污染新档案' })
    await Promise.resolve()
    expect(host.querySelector('.fp-feedback')).toBeNull()
    expect(host.querySelector('h3')?.textContent).toBe(second!.name)

    // 拆除确认支持取消，Escape 关闭后面板归还焦点
    const diner = state.rooms.find((r) => r.kind === 'diner')!
    panels.open('room', diner.id)
    host.querySelector<MiniButtonElement>('[data-action="demolish"]')!.click()
    expect(host.querySelector('[data-action="confirm-demolish"]')).toBeTruthy()
    const callsBeforeCancel = c.act.mock.calls.length
    host.querySelector<MiniButtonElement>('[data-action="back"]')!.click()
    expect(c.act).toHaveBeenCalledTimes(callsBeforeCancel)
    expect(host.querySelector('[data-action="confirm-demolish"]')).toBeNull()

    host.dispatchEvent(new MiniEvent('keydown', { key: 'Escape' }))
    expect(host.hidden).toBe(true)
    expect(doc.activeElement).toBe(opener)
  })

  it('兼容 Windows/Safari WebKit 点击按钮失焦行为：内部子页切换后按 Escape 仍归还触发按钮焦点，切换底栏更新归还目标', async () => {
    const state = loadSave('starter-v1')
    const diner = state.rooms.find((r) => r.kind === 'diner')!
    const resident = state.residents[0]!
    const c = createMockController(state)
    const panels = createPanels(host as unknown as HTMLElement, c)
    c.open.mockImplementation((nextView, nextId) => panels.open(nextView, nextId))
    c.close.mockImplementation(() => panels.close())

    const peopleSpan = doc.createElement('span')
    peopleSpan.textContent = '居民'
    opener.append(peopleSpan)
    opener.onclick = () => c.open('people')

    const buildBtn = doc.createElement('button') as MiniButtonElement
    buildBtn.onclick = () => c.open('build')
    const homeBtn = doc.createElement('button') as MiniButtonElement
    homeBtn.onclick = () => c.close()
    doc.body.append(buildBtn, homeBtn)

    // 模拟 Windows/Safari WebKit：mousedown 默认行为使 <button> 失焦落回 document.body，随后触发 click
    opener.focus()
    peopleSpan.dispatchEvent(new MiniEvent('pointerdown'))
    peopleSpan.dispatchEvent(new MiniEvent('mousedown'))
    opener.blur()
    expect(doc.activeElement).toBe(doc.body)
    peopleSpan.dispatchEvent(new MiniEvent('click'))
    await Promise.resolve()

    expect(host.hidden).toBe(false)
    expect(doc.activeElement).toBe(host)

    // 面板内多级跳转与取消拆除子页移除焦点按钮后，焦点仍留在面板容器内，按 Escape 归还给 opener
    host.querySelector<MiniButtonElement>(`[data-resident="${resident.id}"]`)!.click()
    panels.open('room', diner.id)
    const demolishBtn = host.querySelector<MiniButtonElement>('[data-action="demolish"]')!
    demolishBtn.focus()
    demolishBtn.click()
    const backBtn = host.querySelector<MiniButtonElement>('[data-action="back"]')!
    backBtn.focus()
    backBtn.click()
    expect(doc.activeElement).toBe(host)

    host.dispatchEvent(new MiniEvent('keydown', { key: 'Escape' }))
    expect(host.hidden).toBe(true)
    expect(doc.activeElement).toBe(opener)

    // 未预先聚焦直接点击 opener 打开，再从外部底栏切换到 buildBtn，按 Escape 归还给最新触发按钮 buildBtn
    opener.blur()
    expect(doc.activeElement).toBe(doc.body)
    opener.click()
    await Promise.resolve()
    buildBtn.click()
    await Promise.resolve()
    host.dispatchEvent(new MiniEvent('keydown', { key: 'Escape' }))
    expect(host.hidden).toBe(true)
    expect(doc.activeElement).toBe(buildBtn)

    // 通过外部总览按钮关闭面板时，不应把焦点强行拉回旧的 buildBtn
    buildBtn.blur()
    buildBtn.click()
    await Promise.resolve()
    homeBtn.focus()
    homeBtn.dispatchEvent(new MiniEvent('pointerdown'))
    homeBtn.blur()
    homeBtn.click()
    await Promise.resolve()
    expect(host.hidden).toBe(true)
    expect(doc.activeElement).not.toBe(buildBtn)
  })
})

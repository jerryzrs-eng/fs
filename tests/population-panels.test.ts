import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STAT_NAMES } from '../src/config/balance'
import type { Stat, State } from '../src/core/types'
import { decodeSave } from '../src/storage/codec'
import {
  TRAINING_ROOM_KINDS,
  roomTrainingStat,
  type BuildingUnlockView,
  type GrowthViewAdapter,
  type LifeStatusView,
  type PairReasonKind,
  type PopulationStatusView,
  type PresentationResident,
  type PresentationRoom,
  type PresentationState,
  type TrainingRoomKind,
  type TrainingView,
} from '../src/ui/growth-view'
import { createPanels } from '../src/ui/panels'
import { createMockController } from './fixtures/controller'
import { installMiniDom, type MiniButtonElement, type MiniDocument, type MiniElement } from './helpers/mini-dom'

interface PopulationPreviewFixture {
  lifeStatus: {
    adult: LifeStatusView
    pairing: LifeStatusView
    pregnant: LifeStatusView
    full: LifeStatusView
    ready: LifeStatusView
    child: LifeStatusView
  }
  populationStatus: PopulationStatusView
  buildingUnlock: {
    beforeBirth: BuildingUnlockView
    afterBirth: BuildingUnlockView
  }
  trainingStatus: TrainingView & { stat: Stat }
  pairReason: {
    halfSiblings: PairReasonKind
    sameQuartersAvailable: PairReasonKind | null
  }
}

const preview: PopulationPreviewFixture = JSON.parse(
  readFileSync(new URL('./fixtures/population-preview.json', import.meta.url), 'utf8')
)

function buildV03State(): PresentationState {
  const base = decodeSave(readFileSync(new URL('./fixtures/saves/starter-v1.json', import.meta.url), 'utf8'))
  const residents: PresentationResident[] = structuredClone(base.residents).map((p, idx) => ({
    ...p,
    sex: idx % 2 === 0 ? 'female' : 'male',
    parents: null,
    adultAt: null,
    pregnancy: null,
    training: {},
    trainingSeconds: 0,
  }))
  const rooms: PresentationRoom[] = [
    ...structuredClone(base.rooms),
    { id: 'r20', kind: 'lift', x: 0, y: 2, size: 1, level: 1, progress: 0, heat: 0 },
  ]
  return {
    ...structuredClone(base),
    version: 3,
    gear: { kind: 'workGloves', holderId: null },
    peakPopulation: 7,
    pairs: [],
    rooms,
    residents,
  }
}

describe('v0.3 家庭配对、待产接生、亲属档案、人口解锁与七维训练面板组件测试', () => {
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

  it('覆盖六种生命周期状态、多孕妇并发接生、满床扩建、火情暂缓与父母子女双向亲属跳转', async () => {
    const state = buildV03State()
    state.resources.credits = 600
    const quarters = state.rooms.find((r) => r.kind === 'quarters')!
    const [motherA, father, motherB] = state.residents
    motherA!.sex = 'female'
    father!.sex = 'male'
    motherB!.sex = 'female'
    motherA!.roomId = quarters.id
    father!.roomId = quarters.id
    motherB!.roomId = quarters.id

    const child: PresentationResident = {
      id: 'p99',
      name: '林小芽',
      sex: 'female',
      level: 1,
      xp: 0,
      hp: 100,
      happiness: 88,
      roomId: null,
      look: 4,
      stats: { S: 2, P: 3, E: 2, C: 2, I: 3, A: 2, L: 2 },
      parents: [motherA!.id, father!.id],
      adultAt: state.lastTick + 10_800_000,
      pregnancy: null,
      training: {},
    }
    state.residents.push(child)

    const lifeOverrides = new Map<string, LifeStatusView>([
      [motherA!.id, { ...preview.lifeStatus.full, partnerId: father!.id }],
      [motherB!.id, { ...preview.lifeStatus.ready, partnerId: father!.id }],
      [father!.id, { ...preview.lifeStatus.adult }],
      [child.id, { ...preview.lifeStatus.child }],
    ])
    let popView: PopulationStatusView = { count: 8, capacity: 8, peak: 8 }

    const c = createMockController(state as unknown as State)
    c.state = () => state as unknown as State
    const adapter: GrowthViewAdapter = {
      enablePopulationV03: true,
      populationStatus: () => popView,
      lifeStatus: (_s, residentId) => lifeOverrides.get(residentId) ?? preview.lifeStatus.adult,
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)
    c.open.mockImplementation((nextView, nextId) => panels.open(nextView, nextId))
    c.close.mockImplementation(() => panels.close())

    // 1) 未成年儿童档案：使用与性别一致的儿童头像，禁用派岗与装备，不显示成人训练区，并支持点击父母芯片跳转
    panels.open('resident', child.id)
    expect(host.querySelector('.fp-bio img')?.getAttribute('src')).toContain('person-5-child.svg')
    expect(host.querySelector('[data-life-phase="child"]')?.textContent).toContain('未成年成长中')
    expect(host.querySelector<MiniButtonElement>('[data-action="equip"]')?.disabled).toBe(true)
    expect(host.querySelector<MiniButtonElement>('[data-action="assign-picker"]')?.disabled).toBe(true)
    expect(host.querySelector('.fp-resident-training')).toBeNull()

    const motherChip = host.querySelector<MiniButtonElement>(`.fp-kin-chip[data-resident="${motherA!.id}"]`)!
    const fatherChip = host.querySelector<MiniButtonElement>(`.fp-kin-chip[data-resident="${father!.id}"]`)!
    expect(motherChip.textContent).toContain(`母亲 · ${motherA!.name}`)
    expect(fatherChip.textContent).toContain(`父亲 · ${father!.name}`)

    motherChip.click()
    expect(c.open).toHaveBeenCalledWith('resident', motherA!.id)
    expect(host.querySelector('.fp-bio h3')?.textContent).toBe(motherA!.name)
    expect(host.querySelector(`.fp-kin-chip[data-resident="${child.id}"]`)?.textContent).toContain(
      `子女 · ${child.name}（未成年）`
    )

    // 2) 满床待产：接生按钮禁用，提供“扩建居住区”直达建造目录
    expect(host.querySelector('[data-life-phase="birthReady"]')?.getAttribute('data-birth-block')).toBe('full')
    expect(host.querySelector<MiniButtonElement>(`[data-give-birth="${motherA!.id}"]`)?.disabled).toBe(true)
    host.querySelector<MiniButtonElement>('[data-action="expand-quarters"]')!.click()
    expect(c.open).toHaveBeenCalledWith('build')

    // 3) 火情待产暂缓：接生按钮禁用并提示灭火或调离
    lifeOverrides.set(motherA!.id, { ...preview.lifeStatus.ready, partnerId: father!.id, birthBlock: 'fire' })
    panels.open('resident', motherA!.id)
    expect(host.querySelector('[data-life-phase="birthReady"]')?.getAttribute('data-birth-block')).toBe('fire')
    expect(host.querySelector<MiniButtonElement>(`[data-give-birth="${motherA!.id}"]`)?.disabled).toBe(true)
    expect(host.textContent).toContain('所在房间起火暂缓接生')

    // 4) 多孕妇并发待产：床位扩充后两张待产卡独立绑定各自的 motherId
    popView = { count: 8, capacity: 10, peak: 8 }
    lifeOverrides.set(motherA!.id, { ...preview.lifeStatus.ready, partnerId: father!.id })
    lifeOverrides.set(motherB!.id, { ...preview.lifeStatus.ready, partnerId: father!.id })
    panels.open('people')

    const cardA = host.querySelector(`[data-birth-card="${motherA!.id}"]`)!
    const cardB = host.querySelector(`[data-birth-card="${motherB!.id}"]`)!
    expect(cardA).toBeTruthy()
    expect(cardB).toBeTruthy()

    c.act.mockImplementationOnce(async (act) => {
      const birthAct = act as unknown as { type: string; motherId: string }
      expect(birthAct).toEqual({ type: 'giveBirth', motherId: motherB!.id })
      const babyB: PresentationResident = {
        ...structuredClone(child),
        id: 'p100',
        name: '杜新苗',
        sex: 'male',
        parents: [motherB!.id, father!.id],
      }
      state.residents.push(babyB)
      lifeOverrides.set(motherB!.id, { ...preview.lifeStatus.adult })
      lifeOverrides.set(babyB.id, { ...preview.lifeStatus.child })
      popView = { count: 9, capacity: 10, peak: 9 }
      return { ok: true, message: '杜新苗 平安出生' }
    })

    host.querySelector<MiniButtonElement>(`[data-give-birth="${motherB!.id}"]`)!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({ type: 'giveBirth', motherId: motherB!.id })
    })

    // motherB 已完成接生，motherA 待产卡依然独立保留
    expect(host.querySelector(`[data-birth-card="${motherB!.id}"]`)).toBeNull()
    expect(host.querySelector(`[data-birth-card="${motherA!.id}"]`)).toBeTruthy()

    // 父亲档案中同时展示两名已出生子女
    panels.open('resident', father!.id)
    expect(host.querySelector('.fp-kin-chip[data-resident="p99"]')?.textContent).toContain('林小芽')
    expect(host.querySelector('.fp-kin-chip[data-resident="p100"]')?.textContent).toContain('杜新苗')
  })

  it('居住区配对按 pairReason 展示禁配原因，提交失败保留已选伴侣允许重试，并支持取消配对', async () => {
    const state = buildV03State()
    const quarters = state.rooms.find((r) => r.kind === 'quarters')!
    quarters.size = 3 // 6 人容量，方便在同一居住区核验多种候选人原因
    const [mother, validFather, halfBrother, sister, boy, busyMan] = state.residents
    mother!.sex = 'female'
    validFather!.sex = 'male'
    halfBrother!.sex = 'male'
    halfBrother!.parents = [mother!.id, 'p_ancestor']
    sister!.sex = 'female'
    boy!.sex = 'male'
    boy!.adultAt = state.lastTick + 5000
    busyMan!.sex = 'male'

    for (const r of [mother, validFather, halfBrother, sister, boy, busyMan]) {
      r!.roomId = quarters.id
    }

    const reasonMap = new Map<string, PairReasonKind | null>([
      [validFather!.id, preview.pairReason.sameQuartersAvailable],
      [halfBrother!.id, preview.pairReason.halfSiblings],
      [sister!.id, 'sex'],
      [boy!.id, 'child'],
      [busyMan!.id, 'busy'],
    ])

    const c = createMockController(state as unknown as State)
    c.state = () => state as unknown as State
    const adapter: GrowthViewAdapter = {
      enablePopulationV03: true,
      pairReason: (_s, mId, fId) => {
        if (mId !== mother!.id) return 'sex'
        return reasonMap.has(fId) ? reasonMap.get(fId)! : 'missing'
      },
      lifeStatus: (_s, residentId) => {
        if (residentId === boy!.id) return preview.lifeStatus.child
        const pr = state.pairs?.find((item) => item.motherId === residentId || item.fatherId === residentId)
        if (pr) return { ...preview.lifeStatus.pairing, partnerId: pr.motherId === residentId ? pr.fatherId : pr.motherId }
        return preview.lifeStatus.adult
      },
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)

    panels.open('room', quarters.id)
    host.querySelector<MiniButtonElement>('[data-action="pair-picker"]')!.click()

    // 选择女方 mother，核查各候选男方/同房居民的禁配标签与禁用态
    host.querySelector<MiniButtonElement>(`[data-pair-mother="${mother!.id}"]`)!.click()
    const fatherBtn = (id: string) => host.querySelector<MiniButtonElement>(`[data-pair-father="${id}"]`)!

    expect(fatherBtn(halfBrother!.id).disabled).toBe(true)
    expect(fatherBtn(halfBrother!.id).textContent).toContain('近亲属不可配对')
    expect(fatherBtn(sister!.id).disabled).toBe(true)
    expect(fatherBtn(sister!.id).textContent).toContain('需一女一男成年居民配对')
    expect(fatherBtn(boy!.id).disabled).toBe(true)
    expect(fatherBtn(boy!.id).textContent).toContain('未成年居民不可配对')
    expect(fatherBtn(busyMan!.id).disabled).toBe(true)
    expect(fatherBtn(busyMan!.id).textContent).toContain('正在配对或已有身孕')
    expect(fatherBtn(validFather!.id).disabled).toBe(false)

    // 显式点选合法男方 validFather
    fatherBtn(validFather!.id).click()
    expect(fatherBtn(validFather!.id).getAttribute('aria-pressed')).toBe('true')

    // 模拟第一次写盘失败：不关闭配对页、不清空已选女方与男方，显示错误并允许直接重试
    c.act.mockResolvedValueOnce({ ok: false, message: 'IndexedDB 事务繁忙，请重试' })
    host.querySelector<MiniButtonElement>('[data-action="confirm-pair"]')!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({
        type: 'startPair',
        motherId: mother!.id,
        fatherId: validFather!.id,
      })
    })
    expect(host.querySelector('.fp-feedback')?.textContent).toContain('IndexedDB 事务繁忙，请重试')
    expect(host.querySelector(`[data-pair-mother="${mother!.id}"]`)?.getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector(`[data-pair-father="${validFather!.id}"]`)?.getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector<MiniButtonElement>('[data-action="confirm-pair"]')?.disabled).toBe(false)

    // 第二次点击重试成功：返回居住区主视图并展示配对进度卡与取消按钮
    c.act.mockImplementationOnce(async () => {
      state.pairs = [{ motherId: mother!.id, fatherId: validFather!.id, elapsedSeconds: 25 }]
      return { ok: true, message: '已开始配对' }
    })
    host.querySelector<MiniButtonElement>('[data-action="confirm-pair"]')!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledTimes(2)
    })
    const pairCard = host.querySelector(`[data-pair-card="${mother!.id}"]`)!
    expect(pairCard).toBeTruthy()
    expect(pairCard.textContent).toContain('25 / 60 秒')

    // 取消配对
    c.act.mockImplementationOnce(async () => {
      state.pairs = []
      return { ok: true, message: '已取消配对' }
    })
    pairCard.querySelector<MiniButtonElement>(`[data-cancel-pair="${mother!.id}"]`)!.click()
    await vi.waitFor(() => {
      expect(c.act).toHaveBeenCalledWith({ type: 'cancelPair', residentId: mother!.id })
    })
    expect(host.querySelector(`[data-pair-card="${mother!.id}"]`)).toBeNull()
  })

  it('P4 护栏：失火房间禁调儿童与孕妇，成年居民仍可支援救火；孕妇档案禁选起火房间', () => {
    const state = buildV03State()
    const burningPower = state.rooms.find((r) => r.kind === 'power')!
    const safeDiner = state.rooms.find((r) => r.kind === 'diner')!
    // 清空两个房间的初始人员以便测试候选列表
    for (const r of state.residents) {
      if (r.roomId === burningPower.id || r.roomId === safeDiner.id) r.roomId = null
    }
    state.incidents = [{ type: 'fire', roomId: burningPower.id, strength: 18, age: 3, spread: false }]

    const [pregnantWoman, adultResponder, childResident] = state.residents
    pregnantWoman!.sex = 'female'
    pregnantWoman!.pregnancy = { fatherId: adultResponder!.id, dueAt: state.lastTick + 10_800_000 }
    childResident!.adultAt = state.lastTick + 10_800_000

    const c = createMockController(state as unknown as State)
    c.state = () => state as unknown as State
    const adapter: GrowthViewAdapter = {
      enablePopulationV03: true,
      lifeStatus: (_s, residentId) => {
        if (residentId === pregnantWoman!.id) return preview.lifeStatus.pregnant
        if (residentId === childResident!.id) return preview.lifeStatus.child
        return preview.lifeStatus.adult
      },
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)

    // 1) 从失火发电站打开“调入居民”：成年救援者排在前面且可点，孕妇与未成年人禁用并标注原因
    panels.open('room', burningPower.id)
    host.querySelector<MiniButtonElement>('[data-action="assign-picker"]')!.click()

    const adultRow = host.querySelector<MiniButtonElement>(`[data-assign-person="${adultResponder!.id}"]`)!
    const pregRow = host.querySelector<MiniButtonElement>(`[data-assign-person="${pregnantWoman!.id}"]`)!
    const childRow = host.querySelector<MiniButtonElement>(`[data-assign-person="${childResident!.id}"]`)!

    expect(adultRow.disabled).toBe(false)
    expect(pregRow.disabled).toBe(true)
    expect(pregRow.textContent).toContain('孕期避险 · 禁入火场')
    expect(childRow.disabled).toBe(true)
    expect(childRow.textContent).toContain('未成年 · 不可派岗')

    // 2) 从孕妇档案打开“分配工作”：起火发电站禁用（火情中 · 孕妇禁入），安全餐厅可点选
    panels.open('resident', pregnantWoman!.id)
    host.querySelector<MiniButtonElement>('[data-action="assign-picker"]')!.click()

    const burningRoomBtn = host.querySelector<MiniButtonElement>(`[data-assign-room="${burningPower.id}"]`)!
    const safeRoomBtn = host.querySelector<MiniButtonElement>(`[data-assign-room="${safeDiner.id}"]`)!
    expect(burningRoomBtn.disabled).toBe(true)
    expect(burningRoomBtn.textContent).toContain('火情中 · 孕妇禁入')
    expect(safeRoomBtn.disabled).toBe(false)
  })

  it('P5 建造目录分离显示人口门槛与费用，七种训练室复用同一组件并按 trainingStatus.stat 驱动领奖', async () => {
    const state = buildV03State()
    state.resources.credits = 900
    let pop: PopulationStatusView = { ...preview.populationStatus } // count 7, capacity 8, peak 7
    let perceptionUnlock: BuildingUnlockView = { ...preview.buildingUnlock.beforeBirth } // required 8, peak 7, unlocked false

    const c = createMockController(state as unknown as State)
    c.state = () => state as unknown as State
    const adapter: GrowthViewAdapter = {
      enablePopulationV03: true,
      populationStatus: () => pop,
      buildingUnlock: (s, kind) => {
        if (kind === 'perceptionRoom') return perceptionUnlock
        const thresholds: Partial<Record<TrainingRoomKind, number>> = {
          strengthRoom: 6,
          agilityRoom: 10,
          intelligenceRoom: 12,
          enduranceRoom: 14,
          charismaRoom: 16,
          luckRoom: 18,
        }
        const req = thresholds[kind as TrainingRoomKind] ?? 0
        return { required: req, peak: pop.peak, unlocked: pop.peak >= req }
      },
    }
    const panels = createPanels(host as unknown as HTMLElement, c, adapter)

    // 1) 出生前（峰值 7 人）：力量训练室（6人）可建，感知训练室（8人）锁定且同时显示人口门槛与建造费用
    panels.open('build')
    expect(host.textContent).toContain('峰值 7 人')
    const strBtn = host.querySelector<MiniButtonElement>('[data-build="strengthRoom"]')!
    const perBtnBefore = host.querySelector<MiniButtonElement>('[data-build="perceptionRoom"]')!
    expect(strBtn.disabled).toBe(false)
    expect(strBtn.getAttribute('data-unlocked')).toBe('true')
    expect(perBtnBefore.disabled).toBe(true)
    expect(perBtnBefore.getAttribute('data-unlocked')).toBe('false')
    expect(perBtnBefore.textContent).toContain('7/8人')
    expect(perBtnBefore.textContent).toContain('150')
    expect(perBtnBefore.textContent).toContain('需历史人口达到 8 人')

    // 2) 出生后（峰值升至 8 人）：感知训练室解锁并可进入选址
    pop = { count: 8, capacity: 8, peak: 8 }
    perceptionUnlock = { ...preview.buildingUnlock.afterBirth }
    panels.refresh()
    const perBtnAfter = host.querySelector<MiniButtonElement>('[data-build="perceptionRoom"]')!
    expect(perBtnAfter.disabled).toBe(false)
    expect(perBtnAfter.getAttribute('data-unlocked')).toBe('true')
    expect(perBtnAfter.textContent).toContain('8人已解锁')
    perBtnAfter.click()
    expect(c.place).toHaveBeenCalledWith('perceptionRoom' as never)

    // 3) 先验证 population-preview.json 的 P 停电暂停样例（150/300 秒）
    const trainee = state.residents[0]!
    const trainingRoom: PresentationRoom = {
      id: 'r88',
      kind: 'perceptionRoom',
      x: -4,
      y: 2,
      size: 1,
      level: 1,
      progress: 0,
      heat: 0,
    }
    state.rooms.push(trainingRoom)
    trainee.roomId = trainingRoom.id

    let activeTraining: TrainingView = { ...preview.trainingStatus }
    let powered = false
    adapter.isPowered = (_s, r) => (r.id === trainingRoom.id ? powered : true)
    adapter.trainingStatus = (_s, rId) => (rId === trainee.id ? activeTraining : null)

    panels.open('room', trainingRoom.id)
    expect(host.textContent).toContain('感知训练室')
    expect(host.querySelector(`[data-trainee="${trainee.id}"]`)?.textContent).toContain('150 / 300 秒')
    expect(host.querySelector(`[data-trainee="${trainee.id}"] .fp-status-pill`)?.textContent).toBe('停电暂停')

    // 4) 遍历全部七种 SPECIAL 训练室，验证复用同一组件并按 stat 动态显示属性名、满轮领奖按钮与上限文案
    powered = true
    for (const kind of TRAINING_ROOM_KINDS) {
      const targetStat = roomTrainingStat(kind)!
      const statName = STAT_NAMES[targetStat]
      trainingRoom.kind = kind
      trainee.stats[targetStat] = 4

      activeTraining = {
        stat: targetStat,
        status: 'ready',
        elapsedSeconds: 300,
        requiredSeconds: 300,
      }
      panels.open('room', trainingRoom.id)

      // 确认没有生产类收菜/加速/升级按钮
      expect(host.querySelector('[data-action="collect"]')).toBeNull()
      expect(host.querySelector('[data-action="rush"]')).toBeNull()
      expect(host.querySelector('[data-action="upgrade"]')).toBeNull()

      const card = host.querySelector(`[data-trainee="${trainee.id}"]`)!
      expect(card.textContent).toContain(`基础 ${targetStat} 4`)
      const claimBtn = card.querySelector<MiniButtonElement>(`[data-claim-training="${trainee.id}"]`)!
      expect(claimBtn.textContent).toContain(`领取${statName} +1`)

      c.act.mockResolvedValueOnce({ ok: true, message: `基础${statName} +1` })
      claimBtn.click()
      await vi.waitFor(() => {
        expect(c.act).toHaveBeenCalledWith({ type: 'claimTraining', residentId: trainee.id })
      })

      // 居民个人档案同步展示对应属性训练标题与按钮
      panels.open('resident', trainee.id)
      expect(host.textContent).toContain(`${statName}训练`)
      expect(host.querySelector(`[data-claim-training="${trainee.id}"]`)?.textContent).toContain(`领取${statName} +1`)

      // 上限状态显示“{属性名}已满”
      activeTraining = {
        stat: targetStat,
        status: 'max',
        elapsedSeconds: 0,
        requiredSeconds: 0,
      }
      panels.open('room', trainingRoom.id)
      expect(host.querySelector(`[data-trainee="${trainee.id}"] .fp-status-pill`)?.textContent).toBe(
        `${statName}已满`
      )
    }
  })
})

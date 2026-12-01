import { describe, expect, it, vi } from 'vitest'
import { ENEMY_TYPES, RULES } from '../src/config/balance'
import { startInfestation } from '../src/systems/combat'
import { createGame, maxHP } from '../src/systems/game'
import { createPanels } from '../src/ui/panels'
import type { Result, State } from '../src/core/types'
import { createMockController } from './fixtures/controller'
import { installMiniDom, type MiniButtonElement } from './helpers/mini-dom'

function openHost(state: State) {
  const doc = installMiniDom()
  const host = doc.createElement('section')
  doc.body.append(host)
  const c = createMockController(state)
  const panels = createPanels(host as unknown as HTMLElement, c)
  c.open.mockImplementation((view, id) => panels.open(view, id))
  c.close.mockImplementation(() => panels.close())
  const button = (selector: string) => host.querySelector<MiniButtonElement>(selector)!
  return { c, panels, button, host }
}

describe('生存系统面板与经营命令', () => {
  it('治疗附带界面显示的生命值；等待提交时不能连点，失败后可重试；复活保留装备', async () => {
    const s = createGame(100_000)
    const [injured, fallen] = s.residents
    injured.hp = 4
    fallen.hp = 0
    fallen.roomId = null
    s.medical.kits = 1
    s.items[0]!.holderId = fallen.id
    const { c, panels, host, button } = openHost(s)
    panels.open('resident', injured.id)
    let result!: (value: Result) => void
    c.act.mockImplementationOnce(() => new Promise(resolve => { result = resolve }))
    const heal = '[data-action="heal"]'
    button(heal).click()
    expect(button(heal).disabled).toBe(true)
    button(heal).click()
    expect(c.act).toHaveBeenCalledTimes(1)
    expect(c.act).toHaveBeenCalledWith({ type: 'heal', residentId: injured.id, expectedHp: 4 })
    result({ ok: false, message: '存档写入失败' })
    await vi.waitFor(() => expect(host.textContent).toContain('存档写入失败'))
    expect(c.state().medical.kits).toBe(1)
    button(heal).click()
    await vi.waitFor(() => expect(button(heal).disabled).toBe(true))
    expect(c.state().medical.kits).toBe(0)
    expect(c.state().residents[0]!.hp).toBe(Math.min(maxHP(injured), 4 + RULES.medical.healHP))
    panels.open('resident', fallen.id)
    expect(button('[data-action="assign-picker"]').disabled).toBe(true)
    expect(button('[data-slot="outfit"]').textContent).toContain('工作手套')
    const money = c.state().resources.credits
    const revive = '[data-action="revive"]'
    expect(button(revive).textContent).toContain(String(RULES.medical.reviveCost))
    button(revive).click()
    await vi.waitFor(() => expect(host.querySelector(revive)).toBeNull())
    expect(c.state().resources.credits).toBe(money - RULES.medical.reviveCost)
    expect(c.state().items[0]!.holderId).toBe(fallen.id)
  })

  it('战斗房间显示怪物血量、增援资格与撤离入口', async () => {
    const state = createGame(100_000)
    const room = state.rooms.find(r => r.kind === 'power')!
    const defender = state.residents.find(r => r.roomId === room.id)!
    expect(startInfestation(state, room, 'shaleMite', 2).ok).toBe(true)
    const { panels, host, c, button } = openHost(state)
    panels.open('room', room.id)
    expect(host.querySelectorAll('[data-enemy-id]')).toHaveLength(2)
    expect(host.textContent).toContain(ENEMY_TYPES.shaleMite.name)
    button('[data-withdraw="' + defender.id + '"]').click()
    await vi.waitFor(() => expect(host.querySelector('[data-withdraw="' + defender.id + '"]')).toBeNull())
    expect(c.state().residents.find(r => r.id === defender.id)?.roomId).toBeNull()
    button('[data-action="assign-picker"]').click()
    button('[data-assign-person="' + defender.id + '"]').click()
    await vi.waitFor(() => expect(host.querySelector('[data-withdraw="' + defender.id + '"]')).toBeTruthy())
  })

  it('医疗室绑定真实解锁条件，待收批次满库时保留并显示原因', () => {
    const s = createGame(100_000)
    const { panels, button, c, host } = openHost(s)
    panels.open('build')
    expect(button('[data-build="medbay"]').disabled).toBe(true)
    c.state().peakPopulation = 10
    panels.refresh()
    expect(button('[data-build="medbay"]').disabled).toBe(false)
    const room = c.state().rooms.find(r => r.kind === 'power')!
    room.kind = 'medbay'
    room.progress = 1
    c.state().medical.kits = RULES.medical.kitsPerLevel * room.size * room.level
    panels.open('room', room.id)
    expect(button('[data-action="collect"]').disabled).toBe(true)
    expect(host.textContent).toContain('医疗包库存已满')
    c.state().medical.kits--
    panels.refresh()
    expect(button('[data-action="collect"]').disabled).toBe(false)
  })
})

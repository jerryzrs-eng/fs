import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advance } from '../src/systems/game'
import { decodeSave, encodeSave } from '../src/storage/codec'

// Golden fixtures recorded with settlement time fixed at Unix 1700000000000.
// See tests/fixtures/README.md. These tests freeze the schema-1 decode path: if
// the v1 canonical projection (field order / field set) ever drifts, the stored
// CRC stops matching and decode throws — which is exactly the regression we guard.
const load = (name: string) =>
  readFileSync(new URL(`./fixtures/saves/${name}.json`, import.meta.url), 'utf8')

const starterV1 = load('starter-v1')
const incidentV1 = load('incident-v1')
const legacyV0 = load('legacy-v0')

describe('黄金存档冻结（schema 1 → 2 → 3 → 4 → 5 → 6 → 7 迁移）', () => {
  it('旧 v1 信封的原始 CRC 仍在冻结的 v1 投影下通过', () => {
    const starter = JSON.parse(starterV1)
    const incident = JSON.parse(incidentV1)
    // Documented checksums — these are the v1 canonical-payload CRCs.
    expect(starter.checksum).toBe('f77643b3')
    expect(incident.checksum).toBe('b58a9f8f')
    // Unmodified decode succeeding proves the frozen v1 reader reproduces them.
    expect(decodeSave(starterV1).version).toBe(7)
    expect(decodeSave(incidentV1).version).toBe(7)
  })

  it('raw v0 与带校验和 v1 迁移到完全相同的 v7 经营状态', () => {
    const fromV0 = decodeSave(legacyV0)
    const fromV1 = decodeSave(starterV1)
    expect(fromV0).toEqual(fromV1)
    expect(fromV0.residents).toHaveLength(6)
    expect(fromV0.lastTick).toBe(1700000000000)
    expect(fromV0.rooms.find((r) => r.kind === 'power')?.progress).toBe(1)
  })

  it('迁移补一副在库手套并把每人训练秒数清零，不复制多余装备', () => {
    for (const source of [legacyV0, starterV1]) {
      const state = decodeSave(source)
      expect(state.items).toEqual([{ id: 'i14', kind: 'workGloves', holderId: null }])
      expect(state.residents.every((p) => p.trainingSeconds === 0)).toBe(true)
      // Re-importing (decode) never fabricates a second glove.
      expect(decodeSave(encodeSave(state))).toEqual(state)
    }
  })

  it('保留旧档的全部业务字段：岗位、七维、资源、日志、种子与结算游标', () => {
    const v1 = decodeSave(starterV1)
    expect(v1.residents.map((p) => [p.id, p.name, p.roomId, p.stats.S])).toEqual([
      ['p8', '林岑', 'r4', 7],
      ['p9', '杜衡', 'r4', 3],
      ['p10', '周芒', 'r5', 1],
      ['p11', '莫澄', 'r7', 4],
      ['p12', '方禾', 'r6', 3],
      ['p13', '陶青', 'r1', 1],
    ])
    expect(v1.resources).toEqual({ power: 76, food: 70, water: 74, credits: 460 })
    expect(v1.seed).toBe(2496772328)
    expect(v1.nextId).toBe(15)
    expect(v1.started).toBe(1700000000000)
    expect(v1.lastTick).toBe(1700000000000)
    expect(v1.recruitedAt).toBe(0)
    expect(v1.tutorial).toBe(0)
    expect(v1.log).toEqual([{ time: 1700000000000, text: '前哨启用。首批电力已就绪，请收取。' }])
  })

  it('事故档保留三楼二联发电站、支援岗位与火情，迁移后仍可复现', () => {
    const state = decodeSave(incidentV1)
    const room = state.rooms.find((r) => r.id === 'r15')!
    expect([room.y, room.size, room.kind]).toEqual([2, 2, 'power'])
    expect(state.residents.find((p) => p.id === 'p12')?.roomId).toBe('r15')
    expect(state.incidents).toEqual([
      { type: 'fire', roomId: 'r15', strength: 53.199999999999996, age: 0, spread: false },
    ])
    expect(state.resources.credits).toBe(904)
    expect(state.tutorial).toBe(99)
  })

  it('v1 业务字段在迁移中被逐个保留，并确定性初始化人口字段', () => {
    const raw = JSON.parse(starterV1).state
    const migrated = decodeSave(starterV1)
    expect(migrated.rooms).toEqual(raw.rooms)
    expect(migrated.residents.map(({ trainingSeconds, sex, parents, adultAt, pregnancy, awaitingAssignment, ...p }) => p)).toEqual(raw.residents)
    expect(migrated.resources).toEqual(raw.resources)
    expect(migrated.incidents).toEqual(raw.incidents)
    expect(migrated.log).toEqual(raw.log)
    expect(migrated.seed).toBe(raw.seed)
    expect(migrated.nextId).toBe(raw.nextId + 1)
    expect(migrated.name).toBe(raw.name)
    expect(migrated.started).toBe(raw.started)
    expect(migrated.lastTick).toBe(raw.lastTick)
    expect(migrated.tutorial).toBe(raw.tutorial)
    expect(migrated.recruitedAt).toBe(raw.recruitedAt)
  })

  it('导出只生成规范 v7：schema 7 且可被再次导入', () => {
    const state = decodeSave(starterV1)
    const envelope = JSON.parse(encodeSave(state))
    expect(envelope.format).toBe('ridgepost.shelter')
    expect(envelope.schema).toBe(7)
    expect(envelope.state.version).toBe(7)
    expect(decodeSave(JSON.stringify(envelope))).toEqual(state)
  })

  it('迁移后按原启动时序结算一次，写盘重载后重复唤醒不再重复准备', () => {
    const state = decodeSave(starterV1)
    const future = state.lastTick + 3 * 86400_000
    advance(state, future, true)
    const reloaded = decodeSave(encodeSave(state))
    expect(reloaded).toEqual(state)
    advance(reloaded, future, true)
    expect(reloaded).toEqual(state)
  })
})

import { describe, expect, it } from 'vitest'
import type { State } from '../src/core/types'
import {
  advance,
  capacity,
  createGame,
  emergencyRescueStatus,
  output,
  perform,
  previewBatch,
  staff,
} from '../src/systems/game'
import { defeatResident, startInfestation } from '../src/systems/combat'
import { makeResident } from '../src/systems/people'
import { decodeSave, encodeSave } from '../src/storage/codec'
import { readFileSync } from 'node:fs'

const start = 1_800_000_000_000
function extinct() {
  const s = createGame(start)
  while (s.residents.length < 8) s.residents.push(makeResident(s))
  s.peakPopulation = 8
  for (const r of s.rooms) r.progress = 0
  for (const p of s.residents) defeatResident(s, p)
  s.resources.credits = 0
  return s
}
describe('production credit and bulk receipt', () => {
  it.each([0, 0.125, 1, 7, 22, 48])(
    'keeps the original positive deposit price for %s free units',
    (space) => {
      const s = createGame(start),
        r = s.rooms.find((r) => r.kind === 'power')!
      const paid = structuredClone(s)
      perform(paid, { type: 'collect', roomId: r.id })
      s.resources.power = capacity(s).power - space
      const prior = { ...s.resources },
        crew = staff(s, r)
      expect(perform(s, { type: 'collect', roomId: r.id }).ok).toBe(true)
      expect(s.resources.power - prior.power).toBe(Math.min(space, output(r)))
      expect(s.resources.credits).toBe(
        space === 0 ? prior.credits : paid.resources.credits,
      )
      expect(crew.map((p) => p.xp)).toEqual(staff(paid, r).map((p) => p.xp))
      expect(perform(s, { type: 'collect', roomId: r.id }).ok).toBe(false)
    },
  )
  it('recomputes space between rooms, preserves skipped work and debits no state on preview', () => {
    const s = createGame(start)
    const added = perform(s, { type: 'build', kind: 'power', x: 3, y: 1 })
    expect(added.ok).toBe(true)
    const generators = s.rooms.filter((r) => r.kind === 'power')
    for (const r of generators) r.progress = 1
    s.resources.power = capacity(s).power - 1
    s.rooms.reverse()
    const before = encodeSave(s),
      view = previewBatch(s, ['power'])
    expect(encodeSave(s)).toBe(before)
    expect(view.rooms.map((r) => r.roomId)).toEqual([generators[0].id])
    expect(view.skipped).toContainEqual({
      roomId: added.roomId,
      reason: 'full',
    })
    const batch = perform(s, {
      type: 'collectBatch',
      products: ['power', 'power'],
    }).batch!
    expect(batch.rooms).toEqual(view.rooms)
    expect(batch.received.power).toBe(1)
    expect(generators[1].progress).toBe(1)
    expect(batch.experience.length).toBeGreaterThan(0)
    const final = encodeSave(s)
    expect(perform(s, { type: 'collectBatch', products: ['power'] }).ok).toBe(
      false,
    )
    expect(encodeSave(s)).toBe(final)
  })
  it('executes against newer incidents, medical capacity and wallet instead of the old preview', () => {
    const s = createGame(start)
    s.peakPopulation = 10
    expect(perform(s, { type: 'build', kind: 'medbay', x: 3, y: 0 }).ok).toBe(
      true,
    )
    const water = s.rooms.find((r) => r.kind === 'water')!,
      clinic = s.rooms.find((r) => r.kind === 'medbay')!
    for (const r of s.rooms.filter((r) =>
      ['power', 'diner', 'water', 'medbay'].includes(r.kind),
    ))
      r.progress = 1
    expect(previewBatch(s).rooms.length).toBe(4)
    startInfestation(s, water, 'shaleMite', 1)
    s.medical.kits = 4
    s.resources.credits = capacity(s).credits - 1
    const batch = perform(s, { type: 'collectBatch' }).batch!
    expect(batch.rooms).toHaveLength(2)
    expect(batch.credits).toBe(1)
    expect(batch.skipped).toContainEqual({
      roomId: water.id,
      reason: 'incident',
    })
    expect(batch.skipped).toContainEqual({ roomId: clinic.id, reason: 'full' })
    s.medical.kits = 3
    expect(
      perform(s, { type: 'collectBatch', products: ['kits'] }).batch!.received
        .kits,
    ).toBe(1)
    expect(s.medical.kits).toBe(4)
  })
  it('claims a completed offline batch once and preserves unfinished and unselected rooms', () => {
    const s = createGame(start),
      initial = s.rooms.find((r) => r.kind === 'power')!
    perform(s, { type: 'collect', roomId: initial.id })
    expect(previewBatch(s).skipped).toContainEqual({
      roomId: initial.id,
      reason: 'unfinished',
    })
    advance(s, s.lastTick + 864e5, true)
    const stale = previewBatch(s)
    expect(stale.rooms.length).toBeGreaterThan(1)
    s.resources.power = capacity(s).power
    const result = perform(s, { type: 'collectBatch', products: ['power'] })
    expect(result.ok).toBe(false)
    expect(initial.progress).toBe(1)
    expect(previewBatch(s, []).rooms).toHaveLength(0)
  })
})
describe('last working adult', () => {
  const aid = (s: State, id = s.residents[0].id) =>
    perform(s, { type: 'emergencyRescue', residentId: id })
  it.each([
    'survivor',
    'bed',
    'regular',
    'batch',
    'refund',
    'futurePower',
    'afterFire',
    'medical',
  ] as const)('requires exhausting %s recovery', (route) => {
    const s = extinct(),
      r = s.rooms.find((r) => r.kind === 'power')!
    s.resources.credits = 82
    if (route === 'survivor') s.residents[1].hp = 1
    if (route === 'bed') s.residents.pop()
    if (route === 'regular') s.resources.credits = 90
    if (route === 'batch' || route === 'afterFire' || route === 'futurePower')
      r.progress = 1
    if (route === 'afterFire')
      s.incidents.push({
        type: 'fire',
        roomId: r.id,
        strength: 20,
        age: 0,
        spread: false,
      })
    if (route === 'futurePower') s.resources.power = capacity(s).power
    if (route === 'refund' || route === 'medical') {
      s.resources.credits = 500
      s.peakPopulation = 10
      expect(perform(s, { type: 'build', kind: 'medbay', x: 3, y: 0 }).ok).toBe(
        true,
      )
      s.resources.credits = 82
      if (route === 'medical')
        s.rooms.find((r) => r.kind === 'medbay')!.progress = 1
    }
    const before = encodeSave(s)
    expect(emergencyRescueStatus(s, s.residents[0].id).eligible).toBe(false)
    expect(aid(s).ok).toBe(false)
    expect(encodeSave(s)).toBe(before)
  })
  it('does not force pointless liquidation when proceeds cannot fund recovery', () => {
    const s = extinct()
    s.rooms.find((r) => r.kind === 'power')!.progress = 1
    expect(emergencyRescueStatus(s, s.residents[0].id).eligible).toBe(true)
  })
  it('charges remaining balance once, keeps ID/family/equipment and earns a second conventional revival', () => {
    const s = extinct(),
      [worker, other] = s.residents,
      r = s.rooms.find((r) => r.kind === 'power')!
    s.resources.credits = 17
    s.items[0].holderId = worker.id
    const items = structuredClone(s.items),
      parents = structuredClone(worker.parents)
    expect(aid(s).ok).toBe(true)
    expect(worker.hp).toBe(50)
    expect(worker.parents).toEqual(parents)
    expect(s.items).toEqual(items)
    expect(s.resources.credits).toBe(0)
    expect(aid(decodeSave(encodeSave(s)), other.id).ok).toBe(false)
    expect(
      perform(s, { type: 'assign', residentId: worker.id, roomId: r.id }).ok,
    ).toBe(true)
    for (let i = 0; i < 20 && s.resources.credits < 90; i++) {
      advance(s, s.lastTick + 180000, true)
      expect(perform(s, { type: 'collectBatch', products: ['power'] }).ok).toBe(
        true,
      )
    }
    const before = s.resources.credits
    expect(perform(s, { type: 'revive', residentId: other.id }).ok).toBe(true)
    expect(s.resources.credits).toBe(before - 90)
  })
  it('rejects a child, allows the first employable adult and leaves manual withdrawal legal', () => {
    const s = extinct(),
      p = s.residents[0]
    p.adultAt = s.lastTick + 1000
    expect(aid(s).ok).toBe(false)
    advance(s, s.lastTick + 1000, true)
    expect(aid(s).ok).toBe(true)
    const r = s.rooms.find((r) => r.kind === 'power')!
    startInfestation(s, r, 'shaleMite', 1)
    expect(
      perform(s, { type: 'assign', residentId: p.id, roomId: r.id }).ok,
    ).toBe(true)
    expect(
      perform(s, { type: 'assign', residentId: p.id, roomId: null }).ok,
    ).toBe(true)
  })
  it('can use existing schema 4 saves without granting aid to a living vault', () => {
    const s = decodeSave(
      readFileSync(
        new URL('./fixtures/saves/equipment-v4.json', import.meta.url),
        'utf8',
      ),
    )
    expect(s.version).toBe(7)
    expect(aid(s).ok).toBe(false)
    expect(() => previewBatch(s)).not.toThrow()
  })
})

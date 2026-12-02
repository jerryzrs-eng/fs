import { describe, expect, it } from 'vitest'
import {
  advance,
  capacity,
  createGame,
  output,
  perform,
  previewBatch,
  staff,
} from '../src/systems/game'
import { startInfestation } from '../src/systems/combat'
import { encodeSave } from '../src/storage/codec'

const start = 1_800_000_000_000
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

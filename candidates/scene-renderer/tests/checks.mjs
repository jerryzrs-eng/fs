import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Shelter, bounds, width, chunkIds, intersects } from '../world.js'
const fixtures = JSON.parse(await readFile(new URL('../fixtures.json', import.meta.url)))
for (const [name, layout] of Object.entries(fixtures)) {
  assert.equal(layout.cells, (layout.half * 2 + 1) * layout.floors)
  for (const floorCount of [1, layout.floors])
    for (const n of [8, 16, 32, 64, 96]) {
      const w = new Shelter(layout, n, floorCount)
      assert.equal(w.actors.length, n)
      for (const a of w.actors)
        for (const t of [0, 500, 4400, 8154, 12300, 65789]) {
          const p = w.actor(a, t, 'travel')
          assert.ok(w.at(p.x, p.y), name + ' actor left building')
          assert.ok(intersects(a.pathBounds, { x: p.x - 40, y: p.y - 66, w: 80, h: 72 }))
        }
      for (const r of w.rooms) {
        const b = bounds(r),
          ids = chunkIds(b)
        assert.ok(ids.length > 0 && ids.every((id) => w.chunks.get(id).includes(r)))
        assert.equal(w.at(b.x + 0.01, b.y + 0.01)?.id, r.id)
      }
      for (const box of [
        { x: -200, y: 30, w: 640, h: 330 },
        { x: 600, y: -80, w: 900, h: 440 },
      ]) {
        assert.deepEqual(
          w
            .visible(box)
            .map((r) => r.id)
            .sort(),
          w.rooms
            .filter((r) => intersects(bounds(r), box))
            .map((r) => r.id)
            .sort(),
        )
      }
      const footprint = w.rooms.reduce((s, r) => s + width(r), 0)
      for (let i = 0; i < 5; i++) {
        const change = w.mutate()
        assert.equal(change.step, (i + 1) % 5)
        for (const room of change.after) {
          if (room.kind.endsWith('Room') && room.kind !== 'storageRoom') assert.equal(room.level, 1)
        }
        for (const row of w.rows) {
          row.sort((a, b) => a.x - b.x)
          for (let j = 1; j < row.length; j++)
            assert.ok(row[j - 1].x * 120 + width(row[j - 1]) <= row[j].x * 120)
        }
      }
      assert.equal(
        w.rooms.reduce((s, r) => s + width(r), 0),
        footprint,
      )
    }
}
console.log(
  '5 layouts × 2 floor counts × 5 populations; path envelopes, contacts, culling, mutations and restoration passed',
)

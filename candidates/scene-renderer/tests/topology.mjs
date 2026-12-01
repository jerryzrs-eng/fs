// Record transactions from the unmodified v0.3.1 model, for cache-invalidation regression testing.
import { createServer } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
try {
  const { perform } = await vite.ssrLoadModule('/src/systems/game.ts')
  const { decodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
  const s = decodeSave(await readFile(new URL('./max-save.json', import.meta.url), 'utf8'))
  const site = s.rooms.find((r) => r.x === -24 && r.y === 0)
  assert.ok(site.size === 2 && site.kind === 'diner')
  s.incidents = []
  s.resources.credits = 999999
  const view = () => s.rooms.map(({ id, x, y, size, level, kind }) => ({ id, x, y, size, level, kind }))
  const events = []
  function record(action) {
    const old = view(),
      res = perform(s, action)
    assert.ok(res.ok, res.message)
    const next = view(),
      diff = (a, b) => a.filter((r) => !b.some((t) => JSON.stringify(r) === JSON.stringify(t)))
    events.push({ action, before: diff(old, next), after: diff(next, old) })
    return res.roomId
  }
  record({ type: 'demolish', roomId: site.id })
  const inner = record({ type: 'build', kind: 'diner', x: -22, y: 0 })
  record({ type: 'upgrade', roomId: inner })
  const edge = record({ type: 'build', kind: 'diner', x: -24, y: 0 })
  record({ type: 'upgrade', roomId: edge })
  assert.equal(events.at(-1).after[0].size, 2)
  await writeFile(new URL('./topology.json', import.meta.url), JSON.stringify(events, null, 2) + '\n')
  console.log(events.map((e) => [e.action.type, e.before.length, e.after.length]))
} finally {
  await vite.close()
}

// Run from the repository root. Only this adapter imports the stable model.
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = new URL('../', import.meta.url)
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
try {
  const { createGame, perform, populationCap } = await vite.ssrLoadModule('/src/systems/game.ts')
  const { roomWidth, isConnected } = await vite.ssrLoadModule('/src/systems/layout.ts')
  const { encodeSave, decodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
  const { ROOM_TYPES } = await vite.ssrLoadModule('/src/config/balance.ts')
  const kinds = [
    'quarters',
    'power',
    'water',
    'diner',
    'strengthRoom',
    'perceptionRoom',
    'enduranceRoom',
    'charismaRoom',
    'intelligenceRoom',
    'agilityRoom',
    'luckRoom',
    'storageRoom',
  ]
  const layouts = {}
  for (const [name, half, floors, n] of [
    ['small', 6, 3, 8],
    ['medium', 12, 6, 32],
    ['large', 18, 9, 64],
    ['max', 24, 12, 96],
    ['dense', 24, 12, 96],
  ]) {
    const state = createGame(1800000000000)
    state.tutorial = 99
    state.peakPopulation = 96
    const command = (a) => {
      state.resources.credits = 999999
      const result = perform(state, a)
      assert.ok(result.ok, JSON.stringify(a) + ' ' + result.message)
      return result.roomId
    }
    const at = (x, y) => state.rooms.find((r) => r.y === y && r.x <= x && r.x + roomWidth(r) > x)
    for (let y = 0; y < floors; y++) {
      if (!at(0, y)) command({ type: 'build', kind: 'lift', x: 0, y })
      for (const sign of [-1, 1])
        for (let pair = 0; pair < half / 2; pair++) {
          const x = sign < 0 ? -2 * (pair + 1) : 2 * pair + 1
          if (at(x, y)) continue
          const housing = name === 'dense' && y % 2 === 0 && pair === 0 && sign < 0
          if ((name === 'dense' && !housing) || pair === 3) {
            for (const xx of sign < 0 ? [x + 1, x] : [x, x + 1])
              command({ type: 'build', kind: 'lift', x: xx, y })
          } else {
            const kind = housing
              ? 'quarters'
              : pair === 0
                ? y % 2 === 0
                  ? 'power'
                  : 'quarters'
                : kinds[(Math.floor((pair - 1) / 3) + y * 2 + (sign + 1) * 3) % kinds.length]
            const id = command({ type: 'build', kind, x, y })
            if ((kind === 'quarters' || (pair % 4 === 2 && y % 3 === 1)) && ROOM_TYPES[kind].maxLevel === 3) {
              while (state.rooms.find((r) => r.id === id)?.level < 3) command({ type: 'upgrade', roomId: id })
            }
          }
        }
    }
    if (populationCap(state) < n) {
      for (const r of state.rooms.filter((r) => r.kind === 'quarters')) {
        while (r.level < 3 && state.rooms.includes(r)) command({ type: 'upgrade', roomId: r.id })
      }
    }
    // Dense layout needs two additional beds units. Replace noncritical one-cell lifts in horizontal pairs.
    for (let y = 1; populationCap(state) < n && y < floors; y += 2) {
      const lifts = state.rooms.filter((r) => r.kind === 'lift' && r.y === y && r.x >= 3 && r.x <= 4)
      for (const r of lifts) command({ type: 'demolish', roomId: r.id })
      const id = command({ type: 'build', kind: 'quarters', x: 3, y })
      command({ type: 'upgrade', roomId: id })
      command({ type: 'upgrade', roomId: id })
    }
    assert.ok(populationCap(state) >= n, name)
    const slots = state.rooms
      .filter((r) => !['lift', 'entrance'].includes(r.kind))
      .flatMap((r) => Array(2 * r.size).fill(r.id))
    const initial = state.residents.map((p) => structuredClone(p))
    state.residents = Array.from({ length: n }, (_, i) => ({
      ...initial[i % 6],
      id: 'p' + state.nextId++,
      roomId: slots[i] ?? null,
    }))
    state.resources.credits = 1000
    const burn = state.rooms.filter((r) => ['power', 'water', 'diner'].includes(r.kind)).slice(0, 4)
    state.incidents = burn.map((r) => ({ type: 'fire', roomId: r.id, strength: 12, age: 0, spread: false }))
    const save = encodeSave(state)
    assert.equal(decodeSave(save).residents.length, n)
    assert.ok(isConnected(state.rooms))
    const cells = state.rooms.reduce((sum, r) => sum + roomWidth(r), 0)
    assert.equal(cells, (half * 2 + 1) * floors)
    layouts[name] = {
      floors,
      half,
      cells,
      capacity: populationCap(state),
      rooms: state.rooms.map(({ id, x, y, size, level, kind }) => ({ id, x, y, size, level, kind })),
    }
    if (['small', 'max'].includes(name))
      await writeFile(new URL('tests/' + name + '-save.json', out), save + '\n')
    console.log(name, cells, state.rooms.length, n)
  }
  await writeFile(new URL('fixtures.json', out), JSON.stringify(layouts) + '\n')
} finally {
  await vite.close()
}

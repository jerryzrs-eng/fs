// Run against the production codec and preserve the input and canonical output fingerprints.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const output = process.argv[2]
if (!output) throw new Error('Pass a path for the JSON report')
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' })
try {
  const { decodeSave, encodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
  const { createGame } = await vite.ssrLoadModule('/src/systems/game.ts')
  const { startRaid, stepRaid } = await vite.ssrLoadModule('/src/systems/raids.ts')
  const sha256 = value => createHash('sha256').update(value).digest('hex')
  const fixtures = []
  const directory = 'tests/fixtures/saves/'
  for (const name of (await readdir(directory)).sort()) {
    if (!name.endsWith('.json')) continue
    const input = await readFile(directory + name, 'utf8')
    const original = JSON.parse(input)
    const state = decodeSave(input)
    const encoded = encodeSave(state)
    assert.equal(state.version, 7)
    assert.deepEqual(decodeSave(encoded), state)
    assert.equal(encodeSave(decodeSave(encoded)), encoded)
    const source = original.state ?? original
    assert.equal(state.lastTick, source.lastTick)
    assert.equal(state.seed, source.seed)
    assert.deepEqual(state.residents.map(p => p.id), source.residents.map(p => p.id))
    assert.deepEqual(state.rooms.map(r => r.id), source.rooms.map(r => r.id))
    assert.deepEqual(state.raidRewards, source.raidRewards ?? [])
    assert.deepEqual(state.raid, source.raid ?? null)
    fixtures.push({name, schema:original.schema ?? original.version, sha256:sha256(input),
      schema7Sha256:sha256(encoded), residents:state.residents.length, rooms:state.rooms.length})
  }
  const state = createGame(1800000000000)
  assert.ok(startRaid(state, 2).ok)
  let resumed = decodeSave(encodeSave(state))
  const phases = new Map()
  for (let tick = 0; state.raid && tick < 1500; tick++) {
    const bytes = encodeSave(state)
    if (!phases.has(state.raid.phase)) phases.set(state.raid.phase, {tick, sha256:sha256(bytes)})
    assert.deepEqual(resumed,state)
    stepRaid(state)
    stepRaid(resumed)
    resumed = decodeSave(encodeSave(resumed))
  }
  assert.equal(state.raid,null)
  assert.deepEqual(resumed,state)
  assert.deepEqual([...phases.keys()].sort(), ['breaching','combat','moving','resolved','warning'])
  assert.deepEqual([...new Set(fixtures.map(r=>r.schema))].sort(),[0,1,2,3,4,5,6])
  await writeFile(output,JSON.stringify({fixtures, schema7RaidPhases:Object.fromEntries(phases)},null,2)+'\n')
} finally { await vite.close() }

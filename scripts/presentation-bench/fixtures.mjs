// The two unchanged schema-4 imports originate at PR #30, 6e581e707ca3ccdce260abab7e7720e5a2d9dd4f,
// candidates/scene-renderer/tests/{small,max}-save.json. The production codec migrates them to schema 6.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

export const epoch = 1800000000000
export async function fixtures() {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  try {
    const { decodeSave, encodeSave } = await vite.ssrLoadModule('/src/storage/codec.ts')
    const { perform, workerCap, populationCap } = await vite.ssrLoadModule('/src/systems/game.ts')
    const { startRaid, stepRaid } = await vite.ssrLoadModule('/src/systems/raids.ts')
    const { RAID } = await vite.ssrLoadModule('/src/config/balance.ts')
    const { startInfestation } = await vite.ssrLoadModule('/src/systems/combat.ts')
    const { ignite } = await vite.ssrLoadModule('/src/systems/incidents.ts')
    const { receiveItem } = await vite.ssrLoadModule('/src/systems/equipment.ts')
    const result = {}
    for (const [population, floors] of [[8, 3], [16, 4], [32, 6], [64, 9], [96, 12]]) {
      const basename = population === 8 ? 'small-v4.json' : 'large-v4.json'
      const s = decodeSave(await readFile(new URL(basename, import.meta.url), 'utf8'))
      assert.equal(s.version, 6)
      s.rooms = s.rooms.filter(r => r.y < floors)
      s.residents.length = population
      s.incidents = []
      s.items = []
      const workplaces = s.rooms.filter(r => ['power', 'water', 'diner'].includes(r.kind) || r.kind.endsWith('Room') && r.kind !== 'storageRoom')
      const slots = []
      for (let slot = 0; slot < 6; slot++) {
        for (const room of workplaces) if (workerCap(room) > slot) slots.push(room)
      }
      for (const [i, p] of s.residents.entries()) {
        p.roomId = slots[i].id
        if (i % 3 === 0) continue
        for (const kind of [['workGloves', 'surveyCoat', 'valleyMantle'][i % 3], ['signalPistol', 'arcCarbine', 'beaconCaster'][i % 3]]) {
          assert.ok(receiveItem(s, kind).ok)
          assert.ok(perform(s, { type: 'equipItem', residentId: p.id, itemId: s.items.at(-1).id }).ok)
        }
      }
      if (population > 8) {
        for (const r of workplaces.slice(0, 3)) ignite(s, r)
        for (const [i, r] of workplaces.slice(3, 5).entries()) {
          assert.ok(startInfestation(s, r, ['glowMoth', 'shaleMite'][i], 4).ok)
        }
      }
      assert.ok(populationCap(s) >= population)
      result[population] = encodeSave(s)
      assert.equal(decodeSave(result[population]).residents.length, population)
      if (population === 96) {
        assert.ok(startRaid(s, 2).ok)
        result.warning = encodeSave(s)
        for (let sec = 0; sec < RAID.warningSeconds + 3; sec++) stepRaid(s)
        result.siege = encodeSave(s)
        const imported = decodeSave(result.siege)
        assert.equal(imported.raid.phase, 'breaching')
        assert.ok(imported.raid.gateHp > 0 && imported.raid.gateHp < imported.raid.gateMaxHp)
      }
    }
    return result
  } finally {
    await vite.close()
  }
}

// Run from the repository root. Vite resolves the same TypeScript modules as the game.
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { ENTRANCE_LEVELS, RAID } = await server.ssrLoadModule('/src/config/balance.ts')
  const { createGame, perform } = await server.ssrLoadModule('/src/systems/game.ts')
  const { startRaid, stepRaid } = await server.ssrLoadModule('/src/systems/raids.ts')
  const { allocateId } = await server.ssrLoadModule('/src/systems/shared.ts')
  const { makeResident } = await server.ssrLoadModule('/src/systems/people.ts')
  const seeds = Array.from({length:32}, (_, i) => i + 1)
  console.log('level,guards,weapon,seeds,warning_to_breach_s,mean_fight_s,victories,casualties')
  for (const [index, tier] of ENTRANCE_LEVELS.entries()) {
    for (const count of new Set([2,tier.capacity])) {
      for (const weapon of [null, 'signalPistol']) {
        let wins = 0, casualties = 0, totalDuration = 0, breachSeconds = 0
        for (const seed of seeds) {
          const s = createGame(1700000000000)
          // Use fixed beds and population across all layouts. Other jobs are vacant to isolate guards.
          const housing = s.rooms.find(r => r.kind === 'quarters')
          housing.level = 3
          while (s.residents.length < RAID.minPopulation) s.residents.push(makeResident(s))
          s.peakPopulation = s.residents.length
          const gate = s.rooms.find(r => r.kind === 'entrance')
          s.resources.credits = 2000
          while (gate.level < index + 1) {
            const quotedLevel = gate.level
            const result = perform(s,{type:'upgrade',roomId:gate.id,expectedLevel:quotedLevel})
            if (!result.ok) throw new Error(result.message)
          }
          for (const person of s.residents) person.roomId = null
          for (const person of s.residents.slice(0,count)) {
            perform(s,{type:'assign',roomId:gate.id,residentId:person.id})
            if (weapon) s.items.push({id:allocateId(s,'i'),kind:weapon,holderId:person.id})
          }
          s.seed = seed
          startRaid(s,2)
          let elapsed = 0
          while (s.raid.phase !== 'resolved') {
            if (++elapsed > 3000) throw new Error('Encounter did not terminate')
            stepRaid(s)
            if (s.raid.phase === 'combat' && s.raid.remaining === RAID.roomSeconds && !breachSeconds)
              breachSeconds = elapsed
          }
          if (s.raid.outcome === 'repelled') wins++
          casualties += s.raid.deadIds.length
          totalDuration += elapsed - breachSeconds
        }
        console.log([index+1,count,weapon ?? 'unarmed',seeds.length,breachSeconds,
          (totalDuration/seeds.length).toFixed(1),wins,casualties].join(','))
      }
    }
  }
} finally {
  await server.close()
}

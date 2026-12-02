export const seeds = [731, 7331, 41819]
export const weapons = ['signalPistol', 'arcCarbine', 'beaconCaster']
export const rhythms = ['low', 'normal', 'high']
export function reward(mode, amount, output, pay) {
  if (amount <= 0) return 0
  const x = amount / output
  switch (mode) {
    case 'A':
      return pay
    case 'B':
      return Math.floor(pay * x)
    case 'C':
      return amount >= 1 ? pay : 0
    case 'D':
      return Math.floor(pay * Math.min(1, 2 * x, 0.25 + x))
    case 'E':
      return Math.floor(pay * Math.min(1, amount))
    default:
      throw Error(mode)
  }
}
export function scenarios() {
  const rows = []
  const base = {
    n: 18,
    rhythm: 'normal',
    level: 1,
    guards: 2,
    weapon: weapons[0],
    kits: 4,
    delay: 30,
    tier: false,
    mode: 'A',
  }
  function add(options) {
    const x = { ...base, ...options }
    if (!rows.some((r) => JSON.stringify(r) === JSON.stringify(x))) rows.push(x)
  }
  for (const n of [10, 18, 32, 60, 96])
    for (const rhythm of rhythms) add({ n, rhythm })
  for (const n of [10, 96]) {
    for (const [level, guards] of [
      [1, 0],
      [2, 2],
      [2, 4],
      [3, 2],
      [3, 4],
      [3, 6],
    ])
      add({ n, level, guards })
    for (const weapon of weapons.slice(1)) add({ n, weapon })
    for (const kits of [0, 1]) add({ n, kits })
    for (const delay of [0, 90]) add({ n, delay })
  }
  for (const n of [10, 32, 60, 96]) add({ n, tier: true })
  for (const rhythm of rhythms)
    for (const mode of 'ABCDE') add({ n: 6, rhythm, mode })
  for (const n of [10, 96]) {
    add({ n, peace: true })
    add({ n, guards: 0, delay: 10000 })
    add({ n, guards: 0, delay: 10000, peace: true })
  }
  return rows
}

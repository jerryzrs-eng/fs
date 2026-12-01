import { RULES, ROOM_TYPES, ITEM_TYPES } from '../../src/config/balance'

export const knobs = {
  consumption: '食水电消耗',
  cycle: '生产周期',
  cost: '建造与升级基础价',
  recruit: '招募冷却',
  pregnancy: '怀孕时长',
  child: '成年时长',
  training: '每阶训练时长',
  unlock: '人口解锁门槛',
  price: '装备订领价',
  fire: '火灾抽中概率',
  offline: '离线工作上限',
  drain: '离线扣费上限',
}
export type Factors = Partial<Record<keyof typeof knobs, number>>
export const candidate: Factors = { drain: 0.75, consumption: 0.9 }
export const goals = ['balanced', 'expansion', 'safety', 'training', 'equipment'] as const
export type Goal = (typeof goals)[number]
export const rhythms = ['low', 'normal', 'high'] as const
export type Config = {
  future?: boolean
  skipFull?: boolean
  noTrain?: boolean
  powerOnlyDays?: number
  clicks: number
  recoverDay?: number
  goal: Goal
  rhythm: (typeof rhythms)[number]
  logins: number
  minutes: number
  days: number
  seed: number
  factors: Factors
}
export const example: Config = {
  goal: 'balanced',
  rhythm: 'normal',
  logins: 0,
  clicks: 10,
  minutes: 2,
  days: 7,
  seed: 731,
  factors: {},
}
export function validate(c: Config) {
  if (!goals.includes(c.goal) || !rhythms.includes(c.rhythm)) throw Error('未知策略')
  for (const [v, min, max] of [
    [c.days, 1, 90],
    [c.seed, 0, 4294967295],
    [c.minutes, 1, 20],
    [c.logins, 0, 16],
    [c.clicks, 1, 64],
  ]) {
    if (!Number.isInteger(v) || v < min || v > max)
      throw Error('天数、种子、在线分钟或登录次数超出范围')
  }
  for (const [key, v] of Object.entries(c.factors))
    if (!Object.hasOwn(knobs, key) || !Number.isFinite(v) || v < 0.25 || v > 4)
      throw Error('倍率应在 0.25–4 之间')
}
// These objects belong only to the bundled research worker. Reset before every run.
const original = structuredClone({ rules: RULES, rooms: ROOM_TYPES, items: ITEM_TYPES })
function scale<T extends object, K extends keyof T>(
  target: T,
  base: T,
  key: K,
  factor = 1,
  integer = false,
) {
  const value = Number(base[key]) * factor
  Object.assign(target, { [key]: integer ? Math.round(value) : value })
}
export function configure(f: Factors) {
  const b = original.rules
  for (const k of ['foodPerPerson', 'waterPerPerson'] as const)
    scale(RULES.economy, b.economy, k, f.consumption)
  scale(RULES.people, b.people, 'recruitInterval', f.recruit)
  scale(RULES.population, b.population, 'pregnancyMs', f.pregnancy, true)
  scale(RULES.population, b.population, 'childMs', f.child, true)
  scale(RULES.growth, b.growth, 'secondsPerRank', f.training)
  scale(RULES.clock, b.clock, 'maxOfflineSeconds', f.offline, true)
  scale(RULES.clock, b.clock, 'offlineDrainSeconds', f.drain, true)
  for (const k of ['chance', 'extraRoomChance', 'maxChance'] as const)
    scale(RULES.fire, b.fire, k, f.fire)
  for (const [k, spec] of Object.entries(ROOM_TYPES)) {
    const base = original.rooms[k as keyof typeof ROOM_TYPES]
    scale(spec, base, 'draw', f.consumption)
    scale(spec, base, 'baseSeconds', f.cycle)
    scale(spec, base, 'cost', f.cost, true)
    scale(spec, base, 'unlockPopulation', f.unlock, true)
  }
  for (const [k, item] of Object.entries(ITEM_TYPES))
    scale(item, original.items[k as keyof typeof ITEM_TYPES], 'price', f.price, true)
}
export function visits(c: Config, day: number) {
  if (c.logins) return c.logins
  // An independent calendar, shared by paired runs irrespective of gameplay RNG.
  let x = Math.imul((c.seed ^ Math.imul(day + 1, 2654435761)) >>> 0, 2246822519) >>> 0
  x ^= x >>> 13
  const [min, span] = { low: [1, 2], normal: [3, 3], high: [8, 5] }[c.rhythm]
  return min + ((x >>> 0) % span)
}

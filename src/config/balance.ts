import type { Kind, Resource, Stat } from '../core/types'

interface RoomSpec {
  name: string
  resource: Resource | null
  stat: Stat | null
  maxLevel: number
  cost: number
  baseYield: number
  baseSeconds: number
  storage: number
  draw: number
}

export const ROOM_TYPES: Record<Kind, RoomSpec> = {
  entrance: { name: '前哨入口', resource: null, stat: null, maxLevel: 1, cost: 0, baseYield: 0, baseSeconds: 0, storage: 0, draw: 0 },
  lift: { name: '电梯', resource: null, stat: null, maxLevel: 1, cost: 35, baseYield: 0, baseSeconds: 0, storage: 0, draw: 0 },
  power: { name: '发电站', resource: 'power', stat: 'S', maxLevel: 3, cost: 95, baseYield: 22, baseSeconds: 80, storage: 65, draw: 0 },
  diner: { name: '餐厅', resource: 'food', stat: 'A', maxLevel: 3, cost: 85, baseYield: 18, baseSeconds: 72, storage: 55, draw: 0.034 },
  water: { name: '净水站', resource: 'water', stat: 'P', maxLevel: 3, cost: 85, baseYield: 18, baseSeconds: 72, storage: 55, draw: 0.038 },
  quarters: { name: '居住区', resource: null, stat: null, maxLevel: 3, cost: 75, baseYield: 0, baseSeconds: 0, storage: 0, draw: 0.018 }
}
export const STAT_NAMES: Record<Stat, string> = {
  S: '力量', P: '感知', E: '耐力', C: '魅力', I: '智力', A: '敏捷', L: '幸运'
}
export const RESOURCE_NAMES: Record<Resource, string> = {
  power: '电力', food: '食物', water: '净水', credits: '建设券'
}

export const RULES = {
  grid: { minX: -24, endX: 25, floors: 12, maxSize: 3, standardWidth: 2, staffPerUnit: 2 },
  economy: {
    initial: { power: 76, food: 70, water: 74, credits: 460 },
    baseStorage: { power: 55, food: 45, water: 45, credits: 999999 },
    buildGrowth: 0.20, upgradeFactor: 1.35, sharedUpgradeDiscount: 0.10, salvage: 0.25,
    storagePerLevel: 0.5, foodPerPerson: 0.017, waterPerPerson: 0.019,
    drawPerLevel: 0.25, powerReserveSeconds: 220, supplyReserveSeconds: 90
  },
  work: {
    baseSkill: 0.6, skillScale: 0.22, baseMorale: 0.85, moraleScale: 0.002,
    levelSpeed: 0.12, levelYield: 0.45, mergeYield: 0.10,
    pay: 8, luckPay: 0.45, xp: 12, xpPerLevel: 32, maxLevel: 50
  },
  people: {
    baseStatMin: 1, baseStatMax: 4, talentMin: 5, talentMax: 7, statLimit: 10,
    populationLimit: 96, entryBeds: 2, beds: 6, extraLevelBeds: 3, recruitInterval: 90,
    welcomePerCharisma: 0.025, carePerIntelligence: 0.025,
    minHP: 10, minHappiness: 20, initialHappiness: 78, moraleTarget: 85,
    hpRecovery: 0.05, moraleRecovery: 0.032, hungerLoss: 0.1, dehydrationLoss: 0.18,
    baseHP: 100, levelHP: 3, appearanceCount: 32
  },
  rush: {
    baseRisk: 0.48, skillWeight: 0.018, luckWeight: 0.018,
    minimum: 0.10, maximum: 0.90, heatPerRush: 0.14, maxHeat: 0.65,
    coolPerSecond: 0.0012, successMorale: 4, failureMorale: 7, bonusPay: 12
  },
  fire: {
    grace: 180, checkSeconds: 45, chance: 0.09, extraRoomChance: 0.002, maxChance: 0.24,
    baseStrength: 38, levelStrength: 0.30, sizeStrength: 0.40,
    fuelLoss: 0.55, crewStrength: 1.1, enduranceStrength: 0.12, damage: 0.72,
    spreadAge: 24, spreadChance: 0.65, simultaneousLimit: 4, xp: 8
  },
  clock: { offlineDrainSeconds: 180, maxOfflineSeconds: 4 * 3600, stalledSeconds: 180 },
  logLimit: 60
} as const

export const STARTING_ROOMS: { kind: Kind; x: number; y: number; progress?: number }[] = [
  { kind: 'entrance', x: -2, y: 0 }, { kind: 'lift', x: 0, y: 0 },
  { kind: 'lift', x: 0, y: 1 }, { kind: 'power', x: -4, y: 0, progress: 1 },
  { kind: 'diner', x: 1, y: 0, progress: 0.46 }, { kind: 'quarters', x: -2, y: 1 },
  { kind: 'water', x: 1, y: 1, progress: 0.75 }
]

export const STARTING_PEOPLE: { name: string; job: Kind; talent: Stat; look: number }[] = [
  { name: '林岑', job: 'power', talent: 'S', look: 0 },
  { name: '杜衡', job: 'power', talent: 'E', look: 7 },
  { name: '周芒', job: 'diner', talent: 'A', look: 14 },
  { name: '莫澄', job: 'water', talent: 'P', look: 21 },
  { name: '方禾', job: 'quarters', talent: 'C', look: 28 },
  { name: '陶青', job: 'entrance', talent: 'I', look: 5 }
]
export const FAMILY_NAMES = ['宁', '陆', '许', '苏', '叶', '方', '谢', '温', '乔', '陈', '沈', '魏']
export const GIVEN_NAMES = ['川', '松', '弦', '原', '舟', '穗', '澜', '星', '溪', '晓', '野', '羽', '桥', '汐', '岭', '乔']

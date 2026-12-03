import type { DamageRange, EnemyKind, ItemKind, Kind, Rarity, Resource, Stat } from '../core/types'

interface RoomSpec {
  unlockPopulation: number
  trainingStat?: Stat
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

function trainingRoom(name: string, trainingStat: Stat, unlockPopulation: number): RoomSpec {
  return { name, trainingStat, unlockPopulation, resource: null, stat: null, maxLevel: 1,
    cost: 150, baseYield: 0, baseSeconds: 0, storage: 0, draw: 0.04 }
}

export const ENTRANCE_LEVELS = [
  { capacity: 2, hp: 100, cost: 0 },
  { capacity: 4, hp: 200, cost: 300 },
  { capacity: 6, hp: 350, cost: 900 },
] as const

export const EXPLORATION = {
  durations: [3600, 7200, 14400, 28800], maxConcurrent: 3, minimumHomeAdults: 4,
  maxDepartures: 4, windowSeconds: 86400, cost: 4, maxKits: 4, maxCredits: 8,
  eventSeconds: 900, maxEvents: 32, offlineSeconds: 43200, recoverySeconds: 3600,
  baseSlots: 4, strengthPerSlot: 4, healThreshold: 0.45, retreatThreshold: 0.25,
  returnFraction: 0.5, encounterChance: 0.47, encounterGrowth: 0.035, encounterCap: 0.86,
  encounterSeconds: 2, advancedEnemyChance: 0.3, rareTimeCapHours: 6,
  searchCredits: 1, tradeCredits: 2,
  tradePerCharisma: 0.025, equipmentChance: 0.02, perceptionBonus: 0.045,
  rareBase: 0.045, rarePerHour: 0.015, rarePerLuck: 0.004,
  legendaryAfterHours: 3, legendaryBase: 0.003, legendaryPerLuck: 0.0006,
  // Relative weights after combat and barter have been ruled out.
  sites: [
    { kind: 'shed', weight: 5 }, { kind: 'relay', weight: 2 },
    { kind: 'slope', weight: 2 }, { kind: 'shelter', weight: 1 }, { kind: 'empty', weight: 1 },
  ],
  siteCheckBase: 0.25, siteCheckPerStat: 0.055, slopeDamage: 7, restHP: 4,
  relayCredits: 2, logLimit: 64,
} as const

export const RAID = {
  minPopulation: 10, checkSeconds: 60, chance: 0.12, cooldownSeconds: 600,
  warningSeconds: 30, gateDamage: 5, moveSeconds: 4, roomSeconds: 4,
  maxRooms: 12, maxMoves: 32, maxEnemies: 3, maxPendingRewards: 8,
  enemy: { name: '山隘掠夺者', maxHP: 16, damage: { min: 2, max: 4 } },
  credits: 35, itemChance: 0.3, itemKind: 'signalPistol',
} as const

export const ROOM_TYPES: Record<Kind, RoomSpec> = {
  entrance: {
    unlockPopulation: 0,
    name: '前哨入口',
    resource: null,
    stat: null,
    maxLevel: ENTRANCE_LEVELS.length,
    cost: 0,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0,
  },
  lift: {
    unlockPopulation: 0,
    name: '电梯',
    resource: null,
    stat: null,
    maxLevel: 1,
    cost: 35,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0,
  },
  power: {
    unlockPopulation: 0,
    name: '发电站',
    resource: 'power',
    stat: 'S',
    maxLevel: 3,
    cost: 95,
    baseYield: 22,
    baseSeconds: 80,
    storage: 65,
    draw: 0,
  },
  diner: {
    unlockPopulation: 4,
    name: '餐厅',
    resource: 'food',
    stat: 'A',
    maxLevel: 3,
    cost: 85,
    baseYield: 18,
    baseSeconds: 72,
    storage: 55,
    draw: 0.034,
  },
  water: {
    unlockPopulation: 5,
    name: '净水站',
    resource: 'water',
    stat: 'P',
    maxLevel: 3,
    cost: 85,
    baseYield: 18,
    baseSeconds: 72,
    storage: 55,
    draw: 0.038,
  },
  strengthRoom: trainingRoom('力量训练室', 'S', 6),
  perceptionRoom: trainingRoom('感知训练室', 'P', 8),
  agilityRoom: trainingRoom('敏捷训练室', 'A', 10),
  intelligenceRoom: trainingRoom('智力训练室', 'I', 12),
  enduranceRoom: trainingRoom('耐力训练室', 'E', 14),
  charismaRoom: trainingRoom('魅力训练室', 'C', 16),
  luckRoom: trainingRoom('幸运训练室', 'L', 18),
  medbay: {
    unlockPopulation: 10, name: '医疗室', resource: null, stat: 'I', maxLevel: 3,
    cost: 140, baseYield: 1, baseSeconds: 90, storage: 0, draw: 0.04,
  },
  storageRoom: {
    unlockPopulation: 8, name: '装备仓库', resource: null, stat: null, maxLevel: 3,
    cost: 95, baseYield: 0, baseSeconds: 0, storage: 0, draw: 0.014,
  },
  quarters: {
    unlockPopulation: 0,
    name: '居住区',
    resource: null,
    stat: null,
    maxLevel: 3,
    cost: 75,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0.018,
  },
}
export const STAT_NAMES: Record<Stat, string> = {
  S: '力量',
  P: '感知',
  E: '耐力',
  C: '魅力',
  I: '智力',
  A: '敏捷',
  L: '幸运',
}
export const RESOURCE_NAMES: Record<Resource, string> = {
  power: '电力',
  food: '食物',
  water: '净水',
  credits: '建设券',
}

export const GEAR_TYPES = {
  workGloves: { name: '工作手套', icon: 'workGloves', stat: 'S', bonus: 2 },
} as const

type ItemSpec = {
  name: string
  icon: ItemKind
  rarity: Rarity
  bonus: Partial<Record<Stat, number>>
  price: number
} & ({ slot: 'weapon'; damage: DamageRange } | { slot: 'outfit'; damage?: never })

export const ITEM_TYPES: Record<ItemKind, ItemSpec> = {
  workGloves: { name: GEAR_TYPES.workGloves.name, icon: 'workGloves', slot: 'outfit',
    rarity: 'common', bonus: { S: GEAR_TYPES.workGloves.bonus }, price: 25 },
  surveyCoat: { name: '勘探夹克', icon: 'surveyCoat', slot: 'outfit',
    rarity: 'rare', bonus: { P: 2, A: 1 }, price: 70 },
  valleyMantle: { name: '岚谷巡守披风', icon: 'valleyMantle', slot: 'outfit',
    rarity: 'legendary', bonus: { E: 3, C: 2, I: 1, L: 1 }, price: 160 },
  signalPistol: { name: '信标短铳', icon: 'signalPistol', slot: 'weapon',
    rarity: 'common', bonus: {}, damage: { min: 2, max: 4 }, price: 35 },
  arcCarbine: { name: '弧光巡守铳', icon: 'arcCarbine', slot: 'weapon',
    rarity: 'rare', bonus: {}, damage: { min: 4, max: 7 }, price: 85 },
  beaconCaster: { name: '长明辉光器', icon: 'beaconCaster', slot: 'weapon',
    rarity: 'legendary', bonus: {}, damage: { min: 7, max: 11 }, price: 180 },
}

export const ENEMY_TYPES: Record<EnemyKind, { name: string; maxHP: number; damage: DamageRange }> = {
  shaleMite: { name: '页岩螨', maxHP: 5, damage: { min: 1, max: 2 } },
  glowMoth: { name: '辉尘蛾', maxHP: 12, damage: { min: 2, max: 4 } },
}

export const RULES = {
  combat: {
    grace: 300, checkSeconds: 60, chance: 0.12, minPopulation: 6, advancedPopulation: 10,
    advancedChance: 0.35, simultaneousLimit: 2, roundSeconds: 2, maxEnemies: 4,
  },
  medical: {
    kitsPerLevel: 4, healHP: 40, reviveCost: 90, reviveFraction: 0.5,
    recoveryThreshold: 0.8, quartersRecoveryMultiplier: 2,
  },
  equipment: { baseCapacity: 1, slotsPerLevel: 4, unarmedDamage: { min: 0, max: 1 } },
  population: { pairSeconds: 60, pregnancyMs: 3 * 3600_000, childMs: 3 * 3600_000 },
  growth: { effectiveLimit: 12, trainingStat: 'S', secondsPerRank: 60 },
  grid: { minX: -24, endX: 25, floors: 12, maxSize: 3, standardWidth: 2, staffPerUnit: 2 },
  economy: {
    initial: { power: 76, food: 70, water: 74, credits: 460 },
    baseStorage: { power: 55, food: 45, water: 45, credits: 999999 },
    buildGrowth: 0.2,
    upgradeFactor: 1.35,
    sharedUpgradeDiscount: 0.1,
    salvage: 0.25,
    storagePerLevel: 0.5,
    foodPerPerson: 0.017,
    waterPerPerson: 0.019,
    drawPerLevel: 0.25,
    powerReserveSeconds: 220,
    supplyReserveSeconds: 90,
  },
  work: {
    baseSkill: 0.6,
    skillScale: 0.22,
    baseMorale: 0.85,
    moraleScale: 0.002,
    levelSpeed: 0.12,
    levelYield: 0.45,
    mergeYield: 0.1,
    pay: 8,
    luckPay: 0.45,
    xp: 12,
    xpPerLevel: 32,
    maxLevel: 50,
  },
  people: {
    baseStatMin: 1,
    baseStatMax: 4,
    talentMin: 5,
    talentMax: 7,
    statLimit: 10,
    populationLimit: 96,
    entryBeds: 2,
    beds: 6,
    extraLevelBeds: 3,
    recruitInterval: 90,
    welcomePerCharisma: 0.025,
    carePerIntelligence: 0.025,
    minHP: 10,
    minHappiness: 20,
    initialHappiness: 78,
    moraleTarget: 85,
    hpRecovery: 0.05,
    moraleRecovery: 0.032,
    hungerLoss: 0.1,
    dehydrationLoss: 0.18,
    baseHP: 100,
    levelHP: 3,
    appearanceCount: 32,
  },
  rush: {
    baseRisk: 0.48,
    skillWeight: 0.018,
    luckWeight: 0.018,
    minimum: 0.1,
    maximum: 0.9,
    heatPerRush: 0.14,
    maxHeat: 0.65,
    coolPerSecond: 0.0012,
    successMorale: 4,
    failureMorale: 7,
    bonusPay: 12,
  },
  fire: {
    grace: 180,
    checkSeconds: 45,
    chance: 0.09,
    extraRoomChance: 0.002,
    maxChance: 0.24,
    baseStrength: 38,
    levelStrength: 0.3,
    sizeStrength: 0.4,
    fuelLoss: 0.55,
    crewStrength: 1.1,
    enduranceStrength: 0.12,
    damage: 0.72,
    spreadAge: 24,
    spreadChance: 0.65,
    simultaneousLimit: 4,
    xp: 8,
  },
  clock: { offlineDrainSeconds: 180, maxOfflineSeconds: 4 * 3600, stalledSeconds: 180 },
  logLimit: 60,
} as const

export const STARTING_ROOMS: { kind: Kind; x: number; y: number; progress?: number }[] = [
  { kind: 'entrance', x: -2, y: 0 },
  { kind: 'lift', x: 0, y: 0 },
  { kind: 'lift', x: 0, y: 1 },
  { kind: 'power', x: -4, y: 0, progress: 1 },
  { kind: 'diner', x: 1, y: 0, progress: 0.46 },
  { kind: 'quarters', x: -2, y: 1 },
  { kind: 'water', x: 1, y: 1, progress: 0.75 },
]

export const STARTING_PEOPLE: { name: string; job: Kind; talent: Stat; look: number }[] = [
  { name: '林岑', job: 'power', talent: 'S', look: 0 },
  { name: '杜衡', job: 'power', talent: 'E', look: 7 },
  { name: '周芒', job: 'diner', talent: 'A', look: 14 },
  { name: '莫澄', job: 'water', talent: 'P', look: 21 },
  { name: '方禾', job: 'quarters', talent: 'C', look: 28 },
  { name: '陶青', job: 'entrance', talent: 'I', look: 5 },
]
export const FAMILY_NAMES = ['宁', '陆', '许', '苏', '叶', '方', '谢', '温', '乔', '陈', '沈', '魏']
export const GIVEN_NAMES = [
  '川',
  '松',
  '弦',
  '原',
  '舟',
  '穗',
  '澜',
  '星',
  '溪',
  '晓',
  '野',
  '羽',
  '桥',
  '汐',
  '岭',
  '乔',
]

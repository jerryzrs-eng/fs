var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// ../../src/config/balance.ts
function trainingRoom(name, trainingStat, unlockPopulation) {
  return {
    name,
    trainingStat,
    unlockPopulation,
    resource: null,
    stat: null,
    maxLevel: 1,
    cost: 150,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0.04
  };
}
var ROOM_TYPES = {
  entrance: {
    unlockPopulation: 0,
    name: "\u524D\u54E8\u5165\u53E3",
    resource: null,
    stat: null,
    maxLevel: 1,
    cost: 0,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0
  },
  lift: {
    unlockPopulation: 0,
    name: "\u7535\u68AF",
    resource: null,
    stat: null,
    maxLevel: 1,
    cost: 35,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0
  },
  power: {
    unlockPopulation: 0,
    name: "\u53D1\u7535\u7AD9",
    resource: "power",
    stat: "S",
    maxLevel: 3,
    cost: 95,
    baseYield: 22,
    baseSeconds: 80,
    storage: 65,
    draw: 0
  },
  diner: {
    unlockPopulation: 4,
    name: "\u9910\u5385",
    resource: "food",
    stat: "A",
    maxLevel: 3,
    cost: 85,
    baseYield: 18,
    baseSeconds: 72,
    storage: 55,
    draw: 0.034
  },
  water: {
    unlockPopulation: 5,
    name: "\u51C0\u6C34\u7AD9",
    resource: "water",
    stat: "P",
    maxLevel: 3,
    cost: 85,
    baseYield: 18,
    baseSeconds: 72,
    storage: 55,
    draw: 0.038
  },
  strengthRoom: trainingRoom("\u529B\u91CF\u8BAD\u7EC3\u5BA4", "S", 6),
  perceptionRoom: trainingRoom("\u611F\u77E5\u8BAD\u7EC3\u5BA4", "P", 8),
  agilityRoom: trainingRoom("\u654F\u6377\u8BAD\u7EC3\u5BA4", "A", 10),
  intelligenceRoom: trainingRoom("\u667A\u529B\u8BAD\u7EC3\u5BA4", "I", 12),
  enduranceRoom: trainingRoom("\u8010\u529B\u8BAD\u7EC3\u5BA4", "E", 14),
  charismaRoom: trainingRoom("\u9B45\u529B\u8BAD\u7EC3\u5BA4", "C", 16),
  luckRoom: trainingRoom("\u5E78\u8FD0\u8BAD\u7EC3\u5BA4", "L", 18),
  storageRoom: {
    unlockPopulation: 8,
    name: "\u88C5\u5907\u4ED3\u5E93",
    resource: null,
    stat: null,
    maxLevel: 3,
    cost: 95,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0.014
  },
  quarters: {
    unlockPopulation: 0,
    name: "\u5C45\u4F4F\u533A",
    resource: null,
    stat: null,
    maxLevel: 3,
    cost: 75,
    baseYield: 0,
    baseSeconds: 0,
    storage: 0,
    draw: 0.018
  }
};
var STAT_NAMES = {
  S: "\u529B\u91CF",
  P: "\u611F\u77E5",
  E: "\u8010\u529B",
  C: "\u9B45\u529B",
  I: "\u667A\u529B",
  A: "\u654F\u6377",
  L: "\u5E78\u8FD0"
};
var RESOURCE_NAMES = {
  power: "\u7535\u529B",
  food: "\u98DF\u7269",
  water: "\u51C0\u6C34",
  credits: "\u5EFA\u8BBE\u5238"
};
var GEAR_TYPES = {
  workGloves: { name: "\u5DE5\u4F5C\u624B\u5957", icon: "workGloves", stat: "S", bonus: 2 }
};
var ITEM_TYPES = {
  workGloves: {
    name: GEAR_TYPES.workGloves.name,
    icon: "workGloves",
    slot: "outfit",
    rarity: "common",
    bonus: { S: GEAR_TYPES.workGloves.bonus },
    price: 25
  },
  surveyCoat: {
    name: "\u52D8\u63A2\u5939\u514B",
    icon: "surveyCoat",
    slot: "outfit",
    rarity: "rare",
    bonus: { P: 2, A: 1 },
    price: 70
  },
  valleyMantle: {
    name: "\u5C9A\u8C37\u5DE1\u5B88\u62AB\u98CE",
    icon: "valleyMantle",
    slot: "outfit",
    rarity: "legendary",
    bonus: { E: 3, C: 2, I: 1, L: 1 },
    price: 160
  },
  signalPistol: {
    name: "\u4FE1\u6807\u77ED\u94F3",
    icon: "signalPistol",
    slot: "weapon",
    rarity: "common",
    bonus: {},
    damage: { min: 2, max: 4 },
    price: 35
  },
  arcCarbine: {
    name: "\u5F27\u5149\u5DE1\u5B88\u94F3",
    icon: "arcCarbine",
    slot: "weapon",
    rarity: "rare",
    bonus: {},
    damage: { min: 4, max: 7 },
    price: 85
  },
  beaconCaster: {
    name: "\u957F\u660E\u8F89\u5149\u5668",
    icon: "beaconCaster",
    slot: "weapon",
    rarity: "legendary",
    bonus: {},
    damage: { min: 7, max: 11 },
    price: 180
  }
};
var RULES = {
  equipment: { baseCapacity: 1, slotsPerLevel: 4, unarmedDamage: { min: 0, max: 1 } },
  population: { pairSeconds: 60, pregnancyMs: 3 * 36e5, childMs: 3 * 36e5 },
  growth: { effectiveLimit: 12, trainingStat: "S", secondsPerRank: 60 },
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
    supplyReserveSeconds: 90
  },
  work: {
    baseSkill: 0.6,
    skillScale: 0.22,
    baseMorale: 0.85,
    moraleScale: 2e-3,
    levelSpeed: 0.12,
    levelYield: 0.45,
    mergeYield: 0.1,
    pay: 8,
    luckPay: 0.45,
    xp: 12,
    xpPerLevel: 32,
    maxLevel: 50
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
    appearanceCount: 32
  },
  rush: {
    baseRisk: 0.48,
    skillWeight: 0.018,
    luckWeight: 0.018,
    minimum: 0.1,
    maximum: 0.9,
    heatPerRush: 0.14,
    maxHeat: 0.65,
    coolPerSecond: 12e-4,
    successMorale: 4,
    failureMorale: 7,
    bonusPay: 12
  },
  fire: {
    grace: 180,
    checkSeconds: 45,
    chance: 0.09,
    extraRoomChance: 2e-3,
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
    xp: 8
  },
  clock: { offlineDrainSeconds: 180, maxOfflineSeconds: 4 * 3600, stalledSeconds: 180 },
  logLimit: 60
};
var STARTING_ROOMS = [
  { kind: "entrance", x: -2, y: 0 },
  { kind: "lift", x: 0, y: 0 },
  { kind: "lift", x: 0, y: 1 },
  { kind: "power", x: -4, y: 0, progress: 1 },
  { kind: "diner", x: 1, y: 0, progress: 0.46 },
  { kind: "quarters", x: -2, y: 1 },
  { kind: "water", x: 1, y: 1, progress: 0.75 }
];
var STARTING_PEOPLE = [
  { name: "\u6797\u5C91", job: "power", talent: "S", look: 0 },
  { name: "\u675C\u8861", job: "power", talent: "E", look: 7 },
  { name: "\u5468\u8292", job: "diner", talent: "A", look: 14 },
  { name: "\u83AB\u6F84", job: "water", talent: "P", look: 21 },
  { name: "\u65B9\u79BE", job: "quarters", talent: "C", look: 28 },
  { name: "\u9676\u9752", job: "entrance", talent: "I", look: 5 }
];
var FAMILY_NAMES = ["\u5B81", "\u9646", "\u8BB8", "\u82CF", "\u53F6", "\u65B9", "\u8C22", "\u6E29", "\u4E54", "\u9648", "\u6C88", "\u9B4F"];
var GIVEN_NAMES = [
  "\u5DDD",
  "\u677E",
  "\u5F26",
  "\u539F",
  "\u821F",
  "\u7A57",
  "\u6F9C",
  "\u661F",
  "\u6EAA",
  "\u6653",
  "\u91CE",
  "\u7FBD",
  "\u6865",
  "\u6C50",
  "\u5CAD",
  "\u4E54"
];

// ../../src/systems/shared.ts
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function random(state) {
  state.seed = Math.imul(state.seed, 1664525) + 1013904223 >>> 0;
  return state.seed / 4294967296;
}
function note(state, text, time = state.lastTick) {
  state.log.unshift({ time, text });
  globalThis.ecoNote?.(time, text);
  if (state.log.length > RULES.logLimit) state.log.pop();
}
function allocateId(state, prefix) {
  const occupied = new Set([...state.rooms, ...state.residents, ...state.items].map((entry) => entry.id));
  let n = state.nextId;
  while (n < Number.MAX_SAFE_INTEGER && occupied.has(prefix + n)) n++;
  if (n === Number.MAX_SAFE_INTEGER) {
    state.nextId = n;
    n = 1;
    while (occupied.has(prefix + n)) n++;
  } else {
    state.nextId = n + 1;
  }
  return prefix + n;
}

// ../../src/systems/equipment.ts
function equipmentOf(state, residentId) {
  if (!state.residents.some((person) => person.id === residentId)) return null;
  const slots = { outfit: null, weapon: null };
  for (const item of state.items) {
    if (item.holderId === residentId) slots[ITEM_TYPES[item.kind].slot] = item;
  }
  return slots;
}
function storageContribution(room) {
  return room.kind === "storageRoom" ? room.size * room.level * RULES.equipment.slotsPerLevel : 0;
}
function itemStorage(state) {
  const capacity2 = state.rooms.reduce((sum, room) => sum + storageContribution(room), RULES.equipment.baseCapacity);
  return { used: state.items.filter((item) => item.holderId === null).length, capacity: capacity2 };
}
function intakeReason(state, kind) {
  if (!Object.hasOwn(ITEM_TYPES, kind)) return "\u672A\u77E5\u88C5\u5907";
  const { used, capacity: capacity2 } = itemStorage(state);
  return used >= capacity2 ? "\u88C5\u5907\u4ED3\u5E93\u5DF2\u6EE1" : null;
}
function orderItemReason(state, kind) {
  if (state.peakPopulation < ROOM_TYPES.storageRoom.unlockPopulation) return "\u5386\u53F2\u4EBA\u53E3\u8FBE\u5230 " + ROOM_TYPES.storageRoom.unlockPopulation + " \u4EBA\u540E\u5F00\u653E\u88C5\u5907\u4ED3\u5E93";
  if (!state.rooms.some((room) => room.kind === "storageRoom")) return "\u8BF7\u5148\u5EFA\u9020\u88C5\u5907\u4ED3\u5E93";
  const reason = intakeReason(state, kind);
  if (reason) return reason;
  return state.resources.credits < ITEM_TYPES[kind].price ? "\u8BA2\u8D2D\u6240\u9700\u5EFA\u8BBE\u5238\u4E0D\u8DB3" : null;
}
function placeReason(state, residentId, slot) {
  const person = state.residents.find((p) => p.id === residentId);
  if (!person) return "\u672A\u627E\u5230\u8BE5\u5C45\u6C11";
  if (person.adultAt !== null) return "\u513F\u7AE5\u6210\u5E74\u540E\u53EF\u7A7F\u6234\u88C5\u5907";
  const worn = state.items.find((item) => item.holderId === residentId && ITEM_TYPES[item.kind].slot === slot);
  return worn ? person.name + " \u5DF2\u7A7F\u6234" + ITEM_TYPES[worn.kind].name + "\uFF0C\u8BF7\u5148\u817E\u51FA\u6B64\u69FD\u4F4D" : null;
}
function equipItemReason(state, residentId, itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return "\u672A\u627E\u5230\u8BE5\u88C5\u5907";
  if (item.holderId !== null) return "\u6B64\u88C5\u5907\u5DF2\u7531\u5C45\u6C11\u7A7F\u6234\uFF0C\u8BF7\u4ECE\u6301\u6709\u4EBA\u5904\u79FB\u4EA4";
  return placeReason(state, residentId, ITEM_TYPES[item.kind].slot);
}
function transferItemReason(state, itemId, fromId, toId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item || item.holderId === null || item.holderId !== fromId) return "\u88C5\u5907\u6301\u6709\u4EBA\u5DF2\u6539\u53D8\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9";
  if (fromId === toId) return "\u8BF7\u9009\u62E9\u53E6\u4E00\u540D\u6210\u5E74\u5C45\u6C11";
  return placeReason(state, toId, ITEM_TYPES[item.kind].slot);
}
function unequipItemReason(state, residentId, slot, itemId) {
  const item = equipmentOf(state, residentId)?.[slot];
  if (!item || itemId !== void 0 && item.id !== itemId) return "\u8BE5\u69FD\u4F4D\u7684\u88C5\u5907\u5DF2\u6539\u53D8";
  return intakeReason(state, item.kind);
}
function addItem(state, kind) {
  state.items.push({ id: allocateId(state, "i"), kind, holderId: null });
}
function success(state, message) {
  note(state, message);
  return { ok: true, message };
}
function manageEquipment(state, action) {
  if (action.type === "orderItem") {
    const reason2 = orderItemReason(state, action.kind);
    if (reason2) return { ok: false, message: reason2 };
    addItem(state, action.kind);
    const spec = ITEM_TYPES[action.kind];
    state.resources.credits -= spec.price;
    return success(state, "\u5DF2\u8BA2\u8D2D" + spec.name + " \xB7 \u5EFA\u8BBE\u5238 \u2212" + spec.price);
  }
  if (action.type === "unequipItem") {
    const reason2 = unequipItemReason(state, action.residentId, action.slot, action.itemId);
    if (reason2) return { ok: false, message: reason2 };
    const item2 = equipmentOf(state, action.residentId)[action.slot];
    item2.holderId = null;
    const person = state.residents.find((p) => p.id === action.residentId);
    return success(state, person.name + " \u5DF2\u5378\u4E0B" + ITEM_TYPES[item2.kind].name);
  }
  const moving = action.type === "transferItem";
  const reason = moving ? transferItemReason(state, action.itemId, action.fromId, action.toId) : equipItemReason(state, action.residentId, action.itemId);
  if (reason) return { ok: false, message: reason };
  const item = state.items.find((i) => i.id === action.itemId);
  const target = state.residents.find((p) => p.id === (moving ? action.toId : action.residentId));
  const from = moving ? state.residents.find((p) => p.id === action.fromId) : null;
  item.holderId = target.id;
  const label = ITEM_TYPES[item.kind].name;
  return success(state, from ? from.name + " \u5DF2\u5C06" + label + "\u79FB\u4EA4\u7ED9" + target.name : target.name + " \u5DF2\u4F69\u6234" + label);
}

// ../../src/systems/attributes.ts
function gearBonus(state, person, stat) {
  let bonus = 0;
  for (const item of state.items) {
    if (item.holderId === person.id) bonus += ITEM_TYPES[item.kind].bonus[stat] ?? 0;
  }
  return bonus;
}
function effectiveStat(state, person, stat) {
  const memo = globalThis.ecoStats;
  if (memo) {
    let row = memo.get(person);
    if (!row) {
      row = {};
      memo.set(person, row);
    }
    if (row[stat] !== void 0) return row[stat];
    return row[stat] = Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat));
  }
  return Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat));
}
function trainingDuration(person, stat) {
  return RULES.growth.secondsPerRank * (person.stats[stat] + 1);
}

// ../../src/systems/layout.ts
function roomWidth(room) {
  return room.kind === "lift" ? 1 : RULES.grid.standardWidth * room.size;
}
function touchesSide(a, b) {
  return a.y === b.y && (a.x + roomWidth(a) === b.x || b.x + roomWidth(b) === a.x);
}
function touchesFloor(a, b) {
  return Math.abs(a.y - b.y) === 1 && a.x < b.x + roomWidth(b) && b.x < a.x + roomWidth(a);
}
function connected(a, b) {
  return touchesSide(a, b) || a.kind === "lift" && b.kind === "lift" && a.x === b.x && Math.abs(a.y - b.y) === 1;
}
function isConnected(rooms) {
  const door = rooms.find((r) => r.kind === "entrance");
  if (!door) return false;
  const visited = /* @__PURE__ */ new Set([door]);
  const pending = [door];
  while (pending.length) {
    const room = pending.pop();
    for (const n of rooms) {
      if (visited.has(n) || !connected(room, n)) continue;
      pending.push(n);
      visited.add(n);
    }
  }
  return visited.size === rooms.length;
}
function buildCost(state, kind) {
  const existing = state.rooms.filter((r) => r.kind === kind).reduce((n, r) => n + r.size, 0);
  return Math.ceil(ROOM_TYPES[kind].cost * (1 + existing * RULES.economy.buildGrowth));
}
function upgradeCost(room) {
  const { upgradeFactor, sharedUpgradeDiscount } = RULES.economy;
  return Math.ceil(
    ROOM_TYPES[room.kind].cost * room.level * upgradeFactor * room.size * (1 - (room.size - 1) * sharedUpgradeDiscount)
  );
}
function buildingUnlock(state, kind) {
  if (kind === "entrance") return null;
  const required = ROOM_TYPES[kind].unlockPopulation;
  return { required, peak: state.peakPopulation, unlocked: state.peakPopulation >= required };
}
function buildReason(state, kind, x, y) {
  if (!Object.hasOwn(ROOM_TYPES, kind) || kind === "entrance") return "\u524D\u54E8\u5DF2\u6709\u552F\u4E00\u5165\u53E3";
  const unlock = buildingUnlock(state, kind);
  if (unlock && !unlock.unlocked) return "\u9700\u8981\u4EBA\u53E3\u8FBE\u5230 " + unlock.required + " \u4EBA";
  const site = { id: "", kind, x, y, level: 1, size: 1, progress: 0, heat: 0 };
  const { minX, endX, floors } = RULES.grid;
  if (!Number.isInteger(x) || !Number.isInteger(y) || y < 0 || y >= floors || x < minX || x + roomWidth(site) > endX)
    return "\u8D85\u51FA\u5F00\u6316\u8303\u56F4";
  if (state.rooms.some((r) => y === r.y && x < r.x + roomWidth(r) && r.x < x + roomWidth(site)))
    return "\u8FD9\u5757\u5730\u5DF2\u88AB\u5360\u7528";
  if (!state.rooms.some((r) => connected(r, site))) return "\u987B\u7D27\u90BB\u540C\u5C42\u623F\u95F4\uFF0C\u8DE8\u5C42\u8BF7\u5148\u5EF6\u4F38\u7535\u68AF";
  if (state.incidents.some((i) => {
    const r = state.rooms.find((other) => other.id === i.roomId);
    return r && touchesSide(site, r);
  }))
    return "\u76F8\u90BB\u623F\u95F4\u6B63\u5728\u6551\u706B\uFF0C\u8BF7\u7A0D\u540E\u65BD\u5DE5";
  if (state.resources.credits < buildCost(state, kind)) return "\u5EFA\u8BBE\u5238\u4E0D\u8DB3";
  return null;
}
function merge(state, room, batch) {
  if (room.kind === "lift" || room.kind === "entrance") return room;
  let current = room;
  while (true) {
    const candidates = state.rooms.filter(
      (r) => r !== current && r.kind === current.kind && r.level === current.level && r.size + current.size <= RULES.grid.maxSize && touchesSide(r, current) && !state.incidents.some((i) => i.roomId === r.id)
    );
    const adjacent = candidates.sort((a, b) => a.x - b.x)[0];
    if (!adjacent) return current;
    const [left, right] = adjacent.x < current.x ? [adjacent, current] : [current, adjacent];
    const work = batch(left) * left.progress + batch(right) * right.progress;
    left.size += right.size;
    left.progress = Math.min(1, work / Math.max(1, batch(left)));
    left.heat = Math.max(left.heat, right.heat);
    for (const p of state.residents) if (p.roomId === right.id) p.roomId = left.id;
    state.rooms = state.rooms.filter((r) => r !== right);
    current = left;
  }
}

// ../../src/systems/metrics.ts
function capacity(state) {
  const caps = { ...RULES.economy.baseStorage };
  for (const room of state.rooms) {
    const spec = ROOM_TYPES[room.kind];
    if (spec.resource)
      caps[spec.resource] += Math.round(
        spec.storage * room.size * (1 + RULES.economy.storagePerLevel * (room.level - 1))
      );
  }
  return caps;
}
function populationCap(state) {
  const { entryBeds, beds, extraLevelBeds, populationLimit } = RULES.people;
  const housing = state.rooms.filter((r) => r.kind === "quarters");
  return Math.min(
    populationLimit,
    housing.reduce((n, r) => n + r.size * (beds + extraLevelBeds * (r.level - 1)), entryBeds)
  );
}
function consumption(state) {
  const { foodPerPerson, waterPerPerson, drawPerLevel } = RULES.economy;
  const power = state.rooms.reduce(
    (sum, r) => sum + ROOM_TYPES[r.kind].draw * r.size * (1 + drawPerLevel * (r.level - 1)),
    0
  );
  return {
    power,
    food: state.residents.length * foodPerPerson,
    water: state.residents.length * waterPerPerson,
    credits: 0
  };
}
function reserves(state, demand = consumption(state)) {
  return {
    power: demand.power * RULES.economy.powerReserveSeconds,
    food: demand.food * RULES.economy.supplyReserveSeconds,
    water: demand.water * RULES.economy.supplyReserveSeconds,
    credits: 0
  };
}
function workerCap(room) {
  return room.kind === "lift" ? 0 : RULES.grid.staffPerUnit * room.size;
}
function staff(state, room) {
  return state.residents.filter((p) => p.roomId === room.id);
}
function roomSeconds(state, room) {
  const spec = ROOM_TYPES[room.kind];
  if (!spec.stat) return Infinity;
  const stat = spec.stat;
  const rules = RULES.work;
  const performance = staff(state, room).reduce(
    (sum, p) => sum + (rules.baseSkill + effectiveStat(state, p, stat) * rules.skillScale) * (rules.baseMorale + p.happiness * rules.moraleScale),
    0
  );
  if (!performance) return Infinity;
  return spec.baseSeconds * room.size / (performance * (1 + rules.levelSpeed * (room.level - 1)));
}
function output(room) {
  const { levelYield, mergeYield } = RULES.work;
  return Math.round(
    ROOM_TYPES[room.kind].baseYield * room.size * (1 + levelYield * (room.level - 1)) * (1 + mergeYield * (room.size - 1))
  );
}
function nearestGenerator(room, generators) {
  const center = room.x + roomWidth(room) / 2;
  return generators.reduce(
    (distance, g) => Math.min(
      distance,
      Math.abs(center - g.x - roomWidth(g) / 2) + Math.abs(room.y - g.y) * RULES.grid.standardWidth
    ),
    Infinity
  );
}
function unpoweredRooms(state, use = consumption(state)) {
  const reserve = reserves(state, use).power;
  if (!reserve || state.resources.power >= reserve) return /* @__PURE__ */ new Set();
  const generators = state.rooms.filter((r) => r.kind === "power");
  const loads = state.rooms.filter((r) => ROOM_TYPES[r.kind].draw > 0).map((room) => ({ room, distance: nearestGenerator(room, generators) }));
  loads.sort((a, b) => b.distance - a.distance || a.room.id.localeCompare(b.room.id));
  const cut = Math.ceil(loads.length * (1 - state.resources.power / reserve));
  return new Set(loads.slice(0, cut).map((item) => item.room.id));
}
function isPowered(state, room) {
  return !unpoweredRooms(state).has(room.id);
}
function rushRisk(state, room) {
  const { baseRisk, skillWeight, luckWeight, minimum, maximum } = RULES.rush;
  const people = staff(state, room);
  const stat = ROOM_TYPES[room.kind].stat;
  if (!people.length || !stat) return 1;
  const reduction = people.reduce(
    (sum, p) => sum + effectiveStat(state, p, stat) * skillWeight + effectiveStat(state, p, "L") * luckWeight,
    0
  ) / people.length;
  return clamp(baseRisk - reduction + room.heat, minimum, maximum);
}
function maxHP(p) {
  return RULES.people.baseHP + (p.level - 1) * (RULES.people.levelHP + p.stats.E);
}
function xpNeeded(p) {
  return RULES.work.xpPerLevel * p.level;
}
function recruitWait(state) {
  if (state.recruitedAt === 0) return 0;
  const entry = state.rooms.find((r) => r.kind === "entrance");
  const charisma = entry ? staff(state, entry).reduce((sum, p) => sum + effectiveStat(state, p, "C"), 0) : 0;
  const interval = RULES.people.recruitInterval / (1 + charisma * RULES.people.welcomePerCharisma);
  return Math.max(0, Math.ceil((state.recruitedAt - state.lastTick) / 1e3 + interval));
}
function trainingStatus(state, residentId) {
  const person = state.residents.find((p) => p.id === residentId);
  if (!person) return null;
  const room = state.rooms.find((r) => r.id === person.roomId);
  const stat = room && ROOM_TYPES[room.kind].trainingStat;
  if (!room || !stat) return { stat: null, status: "unassigned", elapsedSeconds: 0, requiredSeconds: 0 };
  if (person.stats[stat] >= RULES.people.statLimit)
    return { stat, status: "max", elapsedSeconds: 0, requiredSeconds: 0 };
  const elapsedSeconds = person.trainingSeconds;
  const requiredSeconds = trainingDuration(person, stat);
  let status = "active";
  if (state.incidents.some((i) => i.roomId === room.id)) status = "fire";
  else if (elapsedSeconds >= requiredSeconds) status = "ready";
  else if (!isPowered(state, room)) status = "noPower";
  return { stat, status, elapsedSeconds, requiredSeconds };
}

// ../../src/systems/population.ts
function involves(pair, id) {
  return pair.motherId === id || pair.fatherId === id;
}
function canRescue(person) {
  return person.adultAt === null && person.pregnancy === null;
}
function lifeStatus(state, residentId) {
  const person = state.residents.find((p) => p.id === residentId);
  if (!person) return null;
  const view = {
    phase: "adult",
    partnerId: null,
    remainingSeconds: 0,
    canAssign: person.adultAt === null,
    canRescue: canRescue(person),
    birthBlock: null
  };
  if (person.adultAt !== null) {
    view.phase = "child";
    view.remainingSeconds = Math.max(0, Math.ceil((person.adultAt - state.lastTick) / 1e3));
  } else if (person.pregnancy) {
    view.partnerId = person.pregnancy.fatherId;
    view.remainingSeconds = Math.max(0, Math.ceil((person.pregnancy.dueAt - state.lastTick) / 1e3));
    view.phase = view.remainingSeconds ? "pregnant" : "birthReady";
    if (view.phase === "birthReady") {
      if (state.incidents.some((i) => i.roomId === person.roomId)) view.birthBlock = "fire";
      else if (state.residents.length >= populationCap(state)) view.birthBlock = "full";
    }
  } else {
    const pair = state.pairs.find((pair2) => involves(pair2, residentId));
    if (pair) {
      view.phase = "pairing";
      view.partnerId = pair.motherId === residentId ? pair.fatherId : pair.motherId;
      view.remainingSeconds = RULES.population.pairSeconds - pair.elapsedSeconds;
    }
  }
  return view;
}
function isCloseKin(state, a, b) {
  if (a.parents?.some((id) => b.parents?.includes(id))) return true;
  const byId = new Map(state.residents.map((p) => [p.id, p]));
  function descendsFrom(child, ancestor) {
    const pending = [...child.parents ?? []];
    const seen = /* @__PURE__ */ new Set();
    while (pending.length) {
      const id = pending.pop();
      if (id === ancestor.id) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      pending.push(...byId.get(id)?.parents ?? []);
    }
    return false;
  }
  return descendsFrom(a, b) || descendsFrom(b, a);
}
function pairReason(state, motherId, fatherId) {
  const mother = state.residents.find((p) => p.id === motherId);
  const father = state.residents.find((p) => p.id === fatherId);
  if (!mother || !father) return "missing";
  if (mother === father) return "sameResident";
  if (mother.adultAt !== null || father.adultAt !== null) return "child";
  if (mother.sex !== "female" || father.sex !== "male") return "sex";
  if (mother.pregnancy || state.pairs.some((p) => involves(p, motherId) || involves(p, fatherId))) return "busy";
  if (isCloseKin(state, mother, father)) return "kin";
  const room = state.rooms.find((r) => r.id === mother.roomId);
  if (room?.kind !== "quarters" || room.id !== father.roomId) return "quarters";
  if (state.incidents.some((i) => i.roomId === room.id)) return "fire";
  return isPowered(state, room) ? null : "noPower";
}
function cancelPair(state, residentId) {
  const index = state.pairs.findIndex((pair2) => involves(pair2, residentId));
  if (index < 0) return false;
  const [pair] = state.pairs.splice(index, 1);
  note(state, pair.motherId + " \u4E0E " + pair.fatherId + " \u5DF2\u53D6\u6D88\u914D\u5BF9");
  return true;
}
function updatePopulationPeak(state) {
  const count = state.residents.length;
  if (count <= state.peakPopulation) return;
  for (const room of Object.values(ROOM_TYPES)) {
    if (room.unlockPopulation > state.peakPopulation && room.unlockPopulation <= count)
      note(state, room.name + " \u5DF2\u89E3\u9501");
  }
  state.peakPopulation = count;
}
function progressPairs(state, cut) {
  state.pairs = state.pairs.filter((pair) => {
    const mother = state.residents.find((p) => p.id === pair.motherId);
    const roomId = mother.roomId;
    if (cut.has(roomId) || state.incidents.some((i) => i.roomId === roomId)) return true;
    pair.elapsedSeconds++;
    if (pair.elapsedSeconds < RULES.population.pairSeconds) return true;
    mother.pregnancy = { fatherId: pair.fatherId, dueAt: state.lastTick + RULES.population.pregnancyMs };
    note(state, mother.name + " \u5DF2\u6000\u5B55");
    return false;
  });
}
function settleLifeDeadlines(state, from, end) {
  const deadlines = [];
  for (const person of state.residents) {
    const time = person.adultAt ?? person.pregnancy?.dueAt;
    if (time !== void 0 && from < time && time <= end) deadlines.push({ person, time });
  }
  deadlines.sort((a, b) => a.time - b.time || (a.person.id < b.person.id ? -1 : 1));
  for (const { person, time } of deadlines) {
    if (person.adultAt !== null) {
      person.adultAt = null;
      note(state, person.name + " \u5DF2\u6210\u5E74\uFF0C\u53EF\u5206\u914D\u5C97\u4F4D", time);
    } else note(state, person.name + " \u5DF2\u5F85\u4EA7", time);
  }
}

// ../../src/systems/people.ts
function pick(state, items) {
  return items[Math.floor(random(state) * items.length)];
}
function makeResident(state, sex) {
  const attributes = {};
  const { baseStatMin, baseStatMax, talentMin, talentMax } = RULES.people;
  for (const key of Object.keys(STAT_NAMES)) {
    attributes[key] = baseStatMin + Math.floor(random(state) * (baseStatMax - baseStatMin + 1));
  }
  const talent = pick(state, Object.keys(STAT_NAMES));
  attributes[talent] = talentMin + Math.floor(random(state) * (talentMax - talentMin + 1));
  return {
    id: allocateId(state, "p"),
    name: pick(state, FAMILY_NAMES) + pick(state, GIVEN_NAMES),
    stats: attributes,
    trainingSeconds: 0,
    look: Math.floor(random(state) * RULES.people.appearanceCount),
    level: 1,
    xp: 0,
    hp: RULES.people.baseHP,
    happiness: RULES.people.initialHappiness,
    roomId: null,
    sex: sex ?? (random(state) < 0.5 ? "female" : "male"),
    pregnancy: null,
    adultAt: null,
    parents: null
  };
}
function earnXP(state, p, amount) {
  if (p.level >= RULES.work.maxLevel) return;
  p.xp += amount;
  while (p.xp >= xpNeeded(p) && p.level < RULES.work.maxLevel) {
    const oldMax = maxHP(p);
    p.xp -= xpNeeded(p);
    p.level++;
    p.hp += maxHP(p) - oldMax;
    note(state, p.name + " \u5347\u5230\u4E86 " + p.level + " \u7EA7");
  }
  if (p.level >= RULES.work.maxLevel) p.xp = 0;
}

// ../../src/systems/incidents.ts
function susceptible(state, room) {
  return room.kind !== "lift" && room.kind !== "entrance" && !state.incidents.some((i) => i.roomId === room.id);
}
function ignite(state, room) {
  if (!susceptible(state, room)) return;
  const { baseStrength, levelStrength, sizeStrength } = RULES.fire;
  const strength = baseStrength * (1 + levelStrength * (room.level - 1) + sizeStrength * (room.size - 1));
  state.incidents.push({ type: "fire", roomId: room.id, strength, age: 0, spread: false });
  note(state, ROOM_TYPES[room.kind].name + " \u51FA\u73B0\u706B\u60C5");
}
function fightFire(state, fire, offline) {
  const room = state.rooms.find((r) => r.id === fire.roomId);
  if (!room) return;
  const rules = RULES.fire;
  const team = staff(state, room).filter(canRescue);
  fire.age++;
  fire.strength -= rules.fuelLoss;
  for (const person of team) {
    person.hp = Math.max(RULES.people.minHP, person.hp - rules.damage);
    fire.strength -= rules.crewStrength + effectiveStat(state, person, "E") * rules.enduranceStrength;
  }
  if (fire.strength <= 0) {
    state.incidents = state.incidents.filter((i) => i !== fire);
    for (const person of team) earnXP(state, person, rules.xp);
    note(state, ROOM_TYPES[room.kind].name + " \u706B\u60C5\u89E3\u9664");
    return;
  }
  if (team.length || offline || fire.spread || fire.age < rules.spreadAge || state.incidents.length >= rules.simultaneousLimit)
    return;
  fire.spread = true;
  const targets = state.rooms.filter(
    (other) => susceptible(state, other) && (touchesSide(room, other) || touchesFloor(room, other))
  );
  if (targets.length && random(state) < rules.spreadChance)
    ignite(state, targets[Math.floor(random(state) * targets.length)]);
}
var handlers = {
  fire: fightFire
};
function stepIncidents(state, offline) {
  for (const event of [...state.incidents]) handlers[event.type](state, event, offline);
  const { grace, checkSeconds, chance, maxChance, extraRoomChance } = RULES.fire;
  const age = Math.floor((state.lastTick - state.started) / 1e3);
  if (offline || state.incidents.length || age < grace || age % checkSeconds !== 0) return;
  if (random(state) >= Math.min(maxChance, chance + state.rooms.length * extraRoomChance)) return;
  const rooms = state.rooms.filter((r) => susceptible(state, r));
  if (rooms.length) ignite(state, rooms[Math.floor(random(state) * rooms.length)]);
}

// ../../src/systems/clock.ts
function progressWork(state, seconds, cut) {
  const burning = new Set(state.incidents.map((fire) => fire.roomId));
  for (const room of state.rooms) {
    room.heat = Math.max(0, room.heat - RULES.rush.coolPerSecond * seconds);
    if (cut.has(room.id) || burning.has(room.id)) continue;
    const stat = ROOM_TYPES[room.kind].trainingStat;
    if (stat) {
      for (const person of staff(state, room)) {
        if (person.stats[stat] < RULES.people.statLimit)
          person.trainingSeconds = Math.min(trainingDuration(person, stat), person.trainingSeconds + seconds);
      }
    } else if (ROOM_TYPES[room.kind].resource && room.progress < 1) {
      room.progress = Math.min(1, room.progress + seconds / roomSeconds(state, room));
    }
  }
}
function step(state, offline) {
  const use = consumption(state);
  const reserve = reserves(state, use);
  for (const resource of ["power", "food", "water"])
    state.resources[resource] = Math.max(0, state.resources[resource] - use[resource]);
  const cut = unpoweredRooms(state, use);
  progressWork(state, 1, cut);
  if (!offline) progressPairs(state, cut);
  const { minHP, minHappiness, dehydrationLoss, hungerLoss, moraleRecovery, hpRecovery, moraleTarget } = RULES.people;
  const burning = new Set(state.incidents.map((event) => event.roomId));
  for (const p of state.residents) {
    if (state.resources.food < reserve.food) p.happiness = Math.max(minHappiness, p.happiness - hungerLoss);
    else if (p.happiness < moraleTarget) p.happiness = Math.min(moraleTarget, p.happiness + moraleRecovery);
    if (state.resources.water < reserve.water) p.hp = Math.max(minHP, p.hp - dehydrationLoss);
    else if (!p.roomId || !burning.has(p.roomId)) {
      const recovery = hpRecovery * (1 + effectiveStat(state, p, "I") * RULES.people.carePerIntelligence);
      p.hp = Math.min(maxHP(p), p.hp + recovery);
    }
  }
  stepIncidents(state, offline);
  globalThis.ecoStep?.(state, reserve, offline);
}
function advance(state, now, offline = false) {
  if (!Number.isFinite(now) || now <= state.lastTick) return;
  const seconds = Math.floor((now - state.lastTick) / 1e3);
  if (seconds === 0) return;
  const end = state.lastTick + seconds * 1e3;
  const away = offline || seconds > RULES.clock.stalledSeconds;
  const charged = away ? Math.min(seconds, RULES.clock.offlineDrainSeconds) : seconds;
  for (let i = 0; i < charged; i++) {
    state.lastTick += 1e3;
    step(state, away);
    settleLifeDeadlines(state, state.lastTick - 1e3, state.lastTick);
  }
  if (away && seconds > charged) {
    const rested = Math.min(seconds, RULES.clock.maxOfflineSeconds) - charged;
    if (rested > 0) progressWork(state, rested, unpoweredRooms(state));
    settleLifeDeadlines(state, state.lastTick, end);
  }
  state.lastTick = end;
}

// ../../src/systems/game.ts
var fail = (message) => ({ ok: false, message });
function success2(state, message, roomId) {
  note(state, message);
  return { ok: true, message, roomId };
}
function newRoom(state, kind, x, y) {
  return { id: allocateId(state, "r"), kind, x, y, size: 1, level: 1, progress: 0, heat: 0 };
}
function createGame(now = Date.now()) {
  const state = {
    version: 4,
    peakPopulation: STARTING_PEOPLE.length,
    pairs: [],
    items: [],
    name: "\u5C9A\u8C37\u524D\u54E8",
    started: now,
    lastTick: now,
    seed: Math.floor(now) >>> 0,
    nextId: 1,
    rooms: [],
    residents: [],
    resources: { ...RULES.economy.initial },
    incidents: [],
    log: [],
    tutorial: 0,
    recruitedAt: 0
  };
  for (const { kind, x, y, progress } of STARTING_ROOMS) {
    const room = newRoom(state, kind, x, y);
    room.progress = progress ?? 0;
    state.rooms.push(room);
  }
  for (const { name, job, talent, look } of STARTING_PEOPLE) {
    const person = makeResident(state, state.residents.length % 2 === 0 ? "female" : "male");
    person.name = name;
    person.stats[talent] = RULES.people.talentMax;
    person.look = look;
    person.roomId = state.rooms.find((r) => r.kind === job).id;
    state.residents.push(person);
  }
  state.items.push({ id: allocateId(state, "i"), kind: "workGloves", holderId: null });
  note(state, "\u524D\u54E8\u542F\u7528\u3002\u9996\u6279\u7535\u529B\u5DF2\u5C31\u7EEA\uFF0C\u8BF7\u6536\u53D6\u3002");
  return state;
}
function build(state, action) {
  const { kind, x, y } = action;
  const reason = buildReason(state, kind, x, y);
  if (reason) return fail(reason);
  state.resources.credits -= buildCost(state, kind);
  const room = newRoom(state, kind, x, y);
  state.rooms.push(room);
  const built = merge(state, room, output);
  const label = ROOM_TYPES[kind].name;
  return success2(
    state,
    built.size > 1 ? label + " \u5DF2\u5408\u5E76\u4E3A " + built.size + " \u8054\u623F" : label + " \u5DF2\u5EFA\u6210",
    built.id
  );
}
function upgrade(state, room) {
  const spec = ROOM_TYPES[room.kind];
  if (room.level >= spec.maxLevel) return fail("\u8BE5\u8BBE\u65BD\u5DF2\u8FBE\u6700\u9AD8\u7B49\u7EA7");
  if (state.rooms.some(
    (r) => r.kind === room.kind && r.level === room.level + 1 && touchesSide(r, room) && state.incidents.some((i) => i.roomId === r.id)
  ))
    return fail("\u8BF7\u5148\u5904\u7406\u76F8\u90BB\u623F\u95F4\u7684\u706B\u60C5");
  const price = upgradeCost(room);
  if (state.resources.credits < price) return fail("\u5347\u7EA7\u6240\u9700\u5EFA\u8BBE\u5238\u4E0D\u8DB3");
  state.resources.credits -= price;
  const work = room.progress * output(room);
  room.level++;
  room.progress = work / Math.max(1, output(room));
  const oldSize = room.size;
  const joined = merge(state, room, output);
  return success2(
    state,
    spec.name + " \u5DF2\u5347\u7EA7\u81F3 " + joined.level + " \u7EA7" + (joined.size > oldSize ? "\u5E76\u5B8C\u6210\u5408\u5E76" : ""),
    joined.id
  );
}
function demolish(state, room) {
  if (room.kind === "entrance") return fail("\u5165\u53E3\u662F\u524D\u54E8\u7684\u552F\u4E00\u901A\u9053");
  const remaining = state.rooms.filter((r) => r !== room);
  if (ROOM_TYPES[room.kind].resource && !remaining.some((r) => r.kind === room.kind))
    return fail("\u8BF7\u4FDD\u7559\u81F3\u5C11\u4E00\u95F4\u57FA\u7840\u751F\u4EA7\u8BBE\u65BD");
  if (!isConnected(remaining)) return fail("\u62C6\u9664\u4F1A\u5207\u65AD\u5176\u4ED6\u623F\u95F4\u7684\u901A\u9053");
  if (populationCap({ ...state, rooms: remaining }) < state.residents.length) return fail("\u62C6\u9664\u540E\u5E8A\u4F4D\u4E0D\u8DB3");
  if (room.kind === "storageRoom") {
    const { used, capacity: capacity2 } = itemStorage(state);
    if (used > capacity2 - storageContribution(room)) return fail("\u62C6\u9664\u540E\u88C5\u5907\u5E93\u5BB9\u4E0D\u8DB3\uFF0C\u8BF7\u5148\u7A7F\u6234\u5E93\u5B58\u88C5\u5907");
  }
  state.rooms = remaining;
  for (const p of state.residents) {
    if (p.roomId !== room.id) continue;
    cancelPair(state, p.id);
    p.roomId = null;
    p.trainingSeconds = 0;
  }
  const caps = capacity(state);
  const returned = Math.floor(ROOM_TYPES[room.kind].cost * room.size * RULES.economy.salvage);
  state.resources.credits = Math.min(caps.credits, state.resources.credits + returned);
  for (const r of ["power", "water", "food"])
    state.resources[r] = Math.min(caps[r], state.resources[r]);
  return success2(state, "\u5DF2\u62C6\u9664" + ROOM_TYPES[room.kind].name + "\uFF0C\u56DE\u6536 " + returned + " \u5EFA\u8BBE\u5238");
}
function payBatch(state, room, rushed) {
  const resource = ROOM_TYPES[room.kind].resource;
  const team = staff(state, room);
  const caps = capacity(state);
  const amount = Math.min(output(room), caps[resource] - state.resources[resource]);
  state.resources[resource] += amount;
  const luck = team.reduce((v, p) => v + effectiveStat(state, p, "L"), 0) / Math.max(1, team.length);
  const pay = Math.floor(
    room.size * (RULES.work.pay + RULES.work.luckPay * luck) + (rushed ? RULES.rush.bonusPay : 0)
  );
  const earned = Math.min(caps.credits - state.resources.credits, pay);
  state.resources.credits += earned;
  globalThis.ecoPay?.(pay - earned);
  room.progress = 0;
  for (const p of team) {
    earnXP(state, p, RULES.work.xp * room.level);
    if (rushed) p.happiness = Math.min(100, p.happiness + RULES.rush.successMorale);
  }
  const yieldText = amount < 1 ? RESOURCE_NAMES[resource] + "\u4ED3\u5E93\u5DF2\u6EE1" : RESOURCE_NAMES[resource] + " +" + Math.floor(amount);
  return success2(
    state,
    (rushed ? "\u52A0\u901F\u6210\u529F \xB7 " : "") + yieldText + " \xB7 \u5EFA\u8BBE\u5238 +" + Math.floor(earned),
    room.id
  );
}
function grow(state, action) {
  const person = state.residents.find((p) => p.id === action.residentId);
  if (!person) return fail("\u672A\u627E\u5230\u8BE5\u5C45\u6C11");
  if (person.adultAt !== null) return fail("\u513F\u7AE5\u6210\u5E74\u540E\u53EF\u4F7F\u7528\u88C5\u5907\u6216\u8BAD\u7EC3");
  if (action.type === "equip" || action.type === "unequip") {
    const holder = action.type === "equip" ? null : person.id;
    const glove = state.items.find((item) => item.kind === "workGloves" && item.holderId === holder);
    if (!glove) return fail(action.type === "equip" ? "\u5DE5\u4F5C\u624B\u5957\u6B63\u7531\u5176\u4ED6\u5C45\u6C11\u4F69\u6234" : "\u8BE5\u5C45\u6C11\u6CA1\u6709\u4F69\u6234\u5DE5\u4F5C\u624B\u5957");
    return manageEquipment(state, action.type === "equip" ? { type: "equipItem", itemId: glove.id, residentId: person.id } : { type: "unequipItem", slot: "outfit", itemId: glove.id, residentId: person.id });
  }
  const training = trainingStatus(state, person.id);
  if (training?.status === "fire") return fail("\u8BF7\u5148\u5904\u7406\u8BAD\u7EC3\u5BA4\u7684\u706B\u60C5");
  if (training?.status === "max") return fail("\u57FA\u7840\u5C5E\u6027\u5DF2\u8FBE\u4E0A\u9650");
  if (training?.status !== "ready" || !training.stat) return fail("\u8BE5\u5C45\u6C11\u6CA1\u6709\u53EF\u9886\u53D6\u7684\u8BAD\u7EC3\u6210\u679C");
  person.stats[training.stat]++;
  person.trainingSeconds = 0;
  return success2(state, person.name + " \u57FA\u7840" + STAT_NAMES[training.stat] + " +1", person.roomId ?? void 0);
}
var pairMessages = {
  missing: "\u672A\u627E\u5230\u8BE5\u5C45\u6C11",
  sameResident: "\u8BF7\u9009\u62E9\u4E24\u540D\u4E0D\u540C\u5C45\u6C11",
  child: "\u6210\u5E74\u540E\u624D\u53EF\u914D\u5BF9",
  sex: "\u8BF7\u9009\u62E9\u4E00\u540D\u6210\u5E74\u5973\u6027\u548C\u4E00\u540D\u6210\u5E74\u7537\u6027",
  busy: "\u5C45\u6C11\u6B63\u5728\u914D\u5BF9\u6216\u5DF2\u6000\u5B55",
  kin: "\u8FD1\u4EB2\u65E0\u6CD5\u914D\u5BF9",
  quarters: "\u8BF7\u5148\u628A\u53CC\u65B9\u8C03\u5165\u540C\u4E00\u5C45\u4F4F\u533A",
  fire: "\u8BF7\u5148\u5904\u7406\u706B\u60C5",
  noPower: "\u8BF7\u5148\u6062\u590D\u4F9B\u7535"
};
function perform(state, action) {
  if (action.type === "equip" || action.type === "unequip" || action.type === "claimTraining")
    return grow(state, action);
  if (action.type === "equipItem" || action.type === "unequipItem" || action.type === "transferItem" || action.type === "orderItem")
    return manageEquipment(state, action);
  if (action.type === "startPair") {
    const reason = pairReason(state, action.motherId, action.fatherId);
    if (reason) return fail(pairMessages[reason]);
    state.pairs.push({ motherId: action.motherId, fatherId: action.fatherId, elapsedSeconds: 0 });
    return success2(state, "\u5C45\u6C11\u5DF2\u5F00\u59CB\u914D\u5BF9");
  }
  if (action.type === "cancelPair") {
    if (!cancelPair(state, action.residentId)) return fail("\u8BE5\u5C45\u6C11\u5F53\u524D\u6CA1\u6709\u914D\u5BF9");
    return { ok: true, message: "\u5DF2\u53D6\u6D88\u914D\u5BF9" };
  }
  if (action.type === "giveBirth") {
    const mother = state.residents.find((p) => p.id === action.motherId);
    const view = lifeStatus(state, action.motherId);
    if (!mother?.pregnancy || view?.phase !== "birthReady") return fail("\u8BE5\u5C45\u6C11\u5C1A\u672A\u5F85\u4EA7");
    if (view.birthBlock === "fire") return fail("\u8BF7\u5148\u5904\u7406\u706B\u60C5");
    if (view.birthBlock === "full") return fail("\u5E8A\u4F4D\u4E0D\u8DB3\uFF0C\u8BF7\u6269\u5EFA\u5C45\u4F4F\u533A");
    const child = makeResident(state);
    child.parents = [mother.id, mother.pregnancy.fatherId];
    child.adultAt = state.lastTick + RULES.population.childMs;
    mother.pregnancy = null;
    state.residents.push(child);
    updatePopulationPeak(state);
    return success2(state, child.name + " \u51FA\u751F\u4E86");
  }
  if (action.type === "build") return build(state, action);
  if (action.type === "guide") {
    if (!Number.isInteger(action.step) || action.step < 0 || action.step > 99) return fail("\u65E0\u6548\u7684\u5F15\u5BFC\u6B65\u9AA4");
    state.tutorial = action.step;
    return { ok: true, message: "" };
  }
  if (action.type === "recruit") {
    if (state.residents.length >= populationCap(state)) return fail("\u5E8A\u4F4D\u4E0D\u8DB3\uFF0C\u8BF7\u6269\u5EFA\u5C45\u4F4F\u533A");
    const wait = recruitWait(state);
    if (wait) return fail("\u4E0B\u4E00\u4F4D\u5C45\u6C11\u5C06\u5728 " + wait + " \u79D2\u540E\u62B5\u8FBE");
    const person = makeResident(state);
    state.residents.push(person);
    updatePopulationPeak(state);
    state.recruitedAt = Math.max(1, state.lastTick);
    return success2(state, person.name + " \u5DF2\u52A0\u5165\u524D\u54E8");
  }
  if (action.type === "assign") {
    const p = state.residents.find((person) => person.id === action.residentId);
    if (!p) return fail("\u672A\u627E\u5230\u8BE5\u5C45\u6C11");
    if (p.adultAt !== null) return fail("\u513F\u7AE5\u6210\u5E74\u540E\u624D\u53EF\u6D3E\u5C97");
    const dest = state.rooms.find((room2) => room2.id === action.roomId);
    if (action.roomId !== null && !dest) return fail("\u76EE\u6807\u623F\u95F4\u5DF2\u4E0D\u5B58\u5728");
    if (dest && p.roomId !== dest.id && staff(state, dest).length >= workerCap(dest))
      return fail("\u76EE\u6807\u623F\u95F4\u6CA1\u6709\u7A7A\u4F4D");
    if (dest && p.pregnancy && state.incidents.some((i) => i.roomId === dest.id))
      return fail("\u5B55\u5987\u4E0D\u80FD\u524D\u5F80\u706B\u573A");
    if (p.roomId !== action.roomId) {
      p.trainingSeconds = 0;
      cancelPair(state, p.id);
    }
    p.roomId = action.roomId;
    return success2(
      state,
      dest ? p.name + " \u5DF2\u524D\u5F80" + ROOM_TYPES[dest.kind].name : p.name + " \u6B63\u5728\u5F85\u547D",
      dest?.id
    );
  }
  const room = state.rooms.find((item) => item.id === action.roomId);
  if (!room) return fail("\u623F\u95F4\u5DF2\u4E0D\u5B58\u5728");
  if (state.incidents.some((i) => i.roomId === room.id)) return fail("\u623F\u95F4\u6B63\u5728\u706D\u706B");
  if (action.type === "upgrade") return upgrade(state, room);
  if (action.type === "demolish") return demolish(state, room);
  if (!ROOM_TYPES[room.kind].resource) return fail("\u8FD9\u91CC\u6CA1\u6709\u751F\u4EA7\u8BBE\u5907");
  if (action.type === "collect")
    return room.progress >= 1 ? payBatch(state, room, false) : fail("\u8FD9\u6279\u8D44\u6E90\u5C1A\u672A\u5B8C\u6210");
  if (state.incidents.length) return fail("\u524D\u54E8\u6B63\u5728\u6551\u706B\uFF0C\u8BF7\u7A0D\u540E\u52A0\u901F");
  if (room.progress >= 1) return fail("\u8BF7\u5148\u6536\u53D6\u5DF2\u5B8C\u6210\u7684\u8D44\u6E90");
  if (!isPowered(state, room)) return fail("\u623F\u95F4\u5C1A\u672A\u6062\u590D\u4F9B\u7535");
  if (!staff(state, room).length) return fail("\u8BF7\u5148\u5206\u914D\u5DE5\u4F5C\u4EBA\u5458");
  const risk = rushRisk(state, room);
  room.heat = Math.min(RULES.rush.maxHeat, room.heat + RULES.rush.heatPerRush);
  if (random(state) >= risk) return payBatch(state, room, true);
  room.progress = 0;
  for (const p of staff(state, room))
    p.happiness = clamp(p.happiness - RULES.rush.failureMorale, RULES.people.minHappiness, 100);
  ignite(state, room);
  return success2(state, "\u52A0\u901F\u5931\u8D25\uFF01" + ROOM_TYPES[room.kind].name + "\u53D1\u751F\u706B\u707E", room.id);
}

// config.ts
var knobs = {
  consumption: "\u98DF\u6C34\u7535\u6D88\u8017",
  cycle: "\u751F\u4EA7\u5468\u671F",
  cost: "\u5EFA\u9020\u4E0E\u5347\u7EA7\u57FA\u7840\u4EF7",
  recruit: "\u62DB\u52DF\u51B7\u5374",
  pregnancy: "\u6000\u5B55\u65F6\u957F",
  child: "\u6210\u5E74\u65F6\u957F",
  training: "\u6BCF\u9636\u8BAD\u7EC3\u65F6\u957F",
  unlock: "\u4EBA\u53E3\u89E3\u9501\u95E8\u69DB",
  price: "\u88C5\u5907\u8BA2\u9886\u4EF7",
  fire: "\u706B\u707E\u62BD\u4E2D\u6982\u7387",
  offline: "\u79BB\u7EBF\u5DE5\u4F5C\u4E0A\u9650",
  drain: "\u79BB\u7EBF\u6263\u8D39\u4E0A\u9650"
};
var candidate = { drain: 0.75, consumption: 0.9 };
var goals = ["balanced", "expansion", "safety", "training", "equipment"];
var rhythms = ["low", "normal", "high"];
var example = {
  goal: "balanced",
  rhythm: "normal",
  logins: 0,
  clicks: 10,
  minutes: 2,
  days: 7,
  seed: 731,
  factors: {}
};
function validate(c) {
  if (!goals.includes(c.goal) || !rhythms.includes(c.rhythm)) throw Error("\u672A\u77E5\u7B56\u7565");
  for (const [v, min, max] of [
    [c.days, 1, 90],
    [c.seed, 0, 4294967295],
    [c.minutes, 1, 20],
    [c.logins, 0, 16],
    [c.clicks, 1, 64]
  ]) {
    if (!Number.isInteger(v) || v < min || v > max)
      throw Error("\u5929\u6570\u3001\u79CD\u5B50\u3001\u5728\u7EBF\u5206\u949F\u6216\u767B\u5F55\u6B21\u6570\u8D85\u51FA\u8303\u56F4");
  }
  for (const [key, v] of Object.entries(c.factors))
    if (!Object.hasOwn(knobs, key) || !Number.isFinite(v) || v < 0.25 || v > 4)
      throw Error("\u500D\u7387\u5E94\u5728 0.25\u20134 \u4E4B\u95F4");
}
var original = structuredClone({ rules: RULES, rooms: ROOM_TYPES, items: ITEM_TYPES });
function scale(target, base, key, factor = 1, integer = false) {
  const value = Number(base[key]) * factor;
  Object.assign(target, { [key]: integer ? Math.round(value) : value });
}
function configure(f) {
  const b = original.rules;
  for (const k of ["foodPerPerson", "waterPerPerson"])
    scale(RULES.economy, b.economy, k, f.consumption);
  scale(RULES.people, b.people, "recruitInterval", f.recruit);
  scale(RULES.population, b.population, "pregnancyMs", f.pregnancy, true);
  scale(RULES.population, b.population, "childMs", f.child, true);
  scale(RULES.growth, b.growth, "secondsPerRank", f.training);
  scale(RULES.clock, b.clock, "maxOfflineSeconds", f.offline, true);
  scale(RULES.clock, b.clock, "offlineDrainSeconds", f.drain, true);
  for (const k of ["chance", "extraRoomChance", "maxChance"])
    scale(RULES.fire, b.fire, k, f.fire);
  for (const [k, spec] of Object.entries(ROOM_TYPES)) {
    const base = original.rooms[k];
    scale(spec, base, "draw", f.consumption);
    scale(spec, base, "baseSeconds", f.cycle);
    scale(spec, base, "cost", f.cost, true);
    scale(spec, base, "unlockPopulation", f.unlock, true);
  }
  for (const [k, item] of Object.entries(ITEM_TYPES))
    scale(item, original.items[k], "price", f.price, true);
}
function visits(c, day) {
  if (c.logins) return c.logins;
  let x = Math.imul((c.seed ^ Math.imul(day + 1, 2654435761)) >>> 0, 2246822519) >>> 0;
  x ^= x >>> 13;
  const [min, span] = { low: [1, 2], normal: [3, 3], high: [8, 5] }[c.rhythm];
  return min + (x >>> 0) % span;
}

// policy.ts
var producers = ["power", "diner", "water"];
function decide(s, c, act, major, blocked, held) {
  const rooms = (kind) => s.rooms.filter((r) => r.kind === kind);
  const hasFire = (r) => s.incidents.some((f) => f.roomId === r.id);
  const caps = capacity(s);
  const fullness = (r) => {
    const resource = ROOM_TYPES[r.kind].resource;
    return s.resources[resource] / caps[resource];
  };
  const ready = s.rooms.filter((r) => ROOM_TYPES[r.kind].resource && r.progress >= 1).sort((a, b) => fullness(a) - fullness(b));
  for (const r of ready.filter(
    (r2) => (!c.skipFull || s.resources.credits < 150 || fullness(r2) < 0.9) && (!c.powerOnlyDays || s.lastTick - s.started >= c.powerOnlyDays * 864e5 || r2.kind === "power")
  ))
    act({ type: "collect", roomId: r.id }, "\u6536\u53D6\u5DF2\u6EE1\u6279\u6B21");
  for (const p of s.residents) {
    if (p.trainingSeconds && trainingStatus(s, p.id)?.status === "ready")
      act({ type: "claimTraining", residentId: p.id }, "\u9886\u53D6\u8BAD\u7EC3");
    if (p.pregnancy) {
      const life = lifeStatus(s, p.id);
      if (life.phase === "birthReady") {
        if (life.birthBlock) {
          if (major) blocked("\u5F85\u4EA7\u53D7\u963B " + life.birthBlock);
        } else act({ type: "giveBirth", motherId: p.id }, "\u63A5\u751F");
      }
    }
  }
  const n = s.residents.length, beds = populationCap(s), reserve = c.goal === "equipment" ? 40 : 85;
  const build2 = (kind) => {
    if (!buildingUnlock(s, kind)?.unlocked) {
      blocked("\u4EBA\u53E3\u5C1A\u672A\u89E3\u9501 " + kind);
      return false;
    }
    if (s.resources.credits < buildCost(s, kind)) {
      blocked("\u9884\u7B97\u4E0D\u8DB3 " + kind);
      return false;
    }
    const anchors = [...s.rooms].sort(
      (a, b) => Number(b.kind === kind) - Number(a.kind === kind) || a.y - b.y
    );
    for (const r of anchors)
      for (const x of [r.x + roomWidth(r), r.x - 2]) {
        if (!buildReason(s, kind, x, r.y))
          return act({ type: "build", kind, x, y: r.y }, "\u6269\u5C55 " + kind);
      }
    for (const r of rooms("lift"))
      if (!buildReason(s, "lift", r.x, r.y + 1))
        return act({ type: "build", kind: "lift", x: r.x, y: r.y + 1 }, "\u5EF6\u4F38\u5782\u76F4\u901A\u8DEF");
    blocked("\u65E0\u53EF\u7528\u8FDE\u901A\u5730\u5757");
    return false;
  };
  const needs = consumption(s);
  const buffer = c.goal === "safety" ? 1.35 : c.goal === "expansion" ? 0.75 : 1.05;
  const gaps = producers.map((kind) => {
    const resource = ROOM_TYPES[kind].resource;
    const supply = rooms(kind).reduce((a, r) => a + output(r), 0);
    return {
      kind,
      ratio: needs[resource] * (RULES.clock.offlineDrainSeconds + 30) * buffer / supply
    };
  }).sort((a, b) => b.ratio - a.ratio);
  const trainKinds = Object.keys(ROOM_TYPES).filter(
    (k) => ROOM_TYPES[k].trainingStat && buildingUnlock(s, k)?.unlocked
  );
  const trainingGoal = c.goal === "training" ? 7 : c.goal === "balanced" ? 3 : 1;
  const newTrain = trainKinds.find((k) => !rooms(k).length);
  const facility = (kind) => {
    const r = rooms(kind).filter((r2) => r2.level < 3 && !hasFire(r2)).sort((a, b) => a.level - b.level)[0];
    if (r && r.level === 1 && rooms(kind).reduce((a, r2) => a + r2.size, 0) >= 2)
      return act({ type: "upgrade", roomId: r.id }, "\u589E\u52A0\u5355\u6279\u4EA7\u91CF\u53CA\u5E93\u5BB9");
    return build2(kind);
  };
  if (major) {
    if (c.goal === "training" && newTrain && s.resources.credits > 200 && rooms("strengthRoom").length === 0)
      build2(newTrain);
    else if (n >= beds - 1 && beds < 96 && (gaps[0].ratio < 1.5 || c.goal === "expansion"))
      build2("quarters");
    else if (gaps[0].ratio > 1) facility(gaps[0].kind);
    else if (c.goal !== "expansion" && n >= 8 && !rooms("storageRoom").length) build2("storageRoom");
    else if (newTrain && s.rooms.filter((r) => ROOM_TYPES[r.kind].trainingStat).length < trainingGoal && s.resources.credits > 150 + reserve)
      build2(newTrain);
  }
  const allowGrowth = c.goal !== "safety" || gaps[0].ratio < 1.05;
  const reserved = s.residents.filter((p) => p.pregnancy).length + s.pairs.length;
  if (n + reserved < populationCap(s) && allowGrowth && !recruitWait(s))
    act({ type: "recruit" }, "\u63A5\u5F85\u8BBF\u5BA2");
  else if (n < 96 && major)
    blocked(!allowGrowth ? "\u5B89\u5168\u7B56\u7565\u6682\u7F13\u62DB\u52DF" : n >= beds ? "\u5E8A\u4F4D\u5DF2\u6EE1" : "\u62DB\u52DF\u51B7\u5374");
  const free = () => s.residents.filter(
    (p) => !held?.has(p.id) && p.adultAt === null && (!p.roomId || s.rooms.some(
      (r) => r.id === p.roomId && ["quarters", "entrance", "storageRoom"].includes(r.kind)
    )) && !s.pairs.some((v) => v.motherId === p.id || v.fatherId === p.id)
  );
  const move = (p, r, why) => act({ type: "assign", residentId: p.id, roomId: r.id }, why);
  for (const r of s.rooms.filter((r2) => hasFire(r2) && !staff(s, r2).some((p) => !p.pregnancy))) {
    const p = free().find((p2) => !p2.pregnancy);
    if (p) move(p, r, "\u652F\u63F4\u706B\u573A");
  }
  for (const r of s.rooms.filter((r2) => ROOM_TYPES[r2.kind].trainingStat))
    for (const p of staff(s, r)) {
      if (p.stats[ROOM_TYPES[r.kind].trainingStat] >= RULES.people.statLimit)
        act({ type: "assign", residentId: p.id, roomId: null }, "\u8BAD\u7EC3\u6EE1\u7EA7\u8F6E\u6362");
    }
  function train() {
    if (c.noTrain) return;
    for (const r of s.rooms.filter((r2) => ROOM_TYPES[r2.kind].trainingStat && !hasFire(r2))) {
      const stat = ROOM_TYPES[r.kind].trainingStat;
      if (staff(s, r).length >= (c.goal === "training" ? 2 : 1)) continue;
      const p = free().filter((p2) => p2.stats[stat] < 10).sort((a, b) => a.stats[stat] - b.stats[stat])[0];
      if (p) move(p, r, "\u57F9\u8BAD " + stat);
    }
  }
  if (c.goal === "training") train();
  for (const fraction of [0.5, 1])
    for (const { kind } of gaps)
      for (const r of rooms(kind)) {
        const stat = ROOM_TYPES[kind].stat;
        while (staff(s, r).length < Math.ceil(workerCap(r) * fraction)) {
          const p = free().sort((a, b) => effectiveStat(s, b, stat) - effectiveStat(s, a, stat))[0];
          if (!p || !move(p, r, "\u6309\u6709\u6548\u5C97\u4F4D\u5C5E\u6027\u6D3E\u5DE5")) break;
        }
      }
  if (c.goal !== "training") train();
  if (major && n + reserved < populationCap(s) && allowGrowth && !s.pairs.length) {
    const home = rooms("quarters").find(
      (r) => !hasFire(r) && isPowered(s, r) && staff(s, r).length <= workerCap(r) - 2
    );
    const idle = free().filter((p) => !p.pregnancy), mom = idle.find((p) => p.sex === "female");
    const dad = mom && idle.find((p) => p.sex === "male" && !isCloseKin(s, mom, p));
    if (home && mom && dad) {
      move(mom, home, "\u914D\u5BF9\u51C6\u5907");
      move(dad, home, "\u914D\u5BF9\u51C6\u5907");
      if (!pairReason(s, mom.id, dad.id))
        act({ type: "startPair", motherId: mom.id, fatherId: dad.id }, "\u914D\u5BF9");
    }
  }
  if (!major) return;
  const adults = s.residents.filter((p) => !held?.has(p.id) && p.adultAt === null);
  if (c.goal === "equipment" && itemStorage(s).used < itemStorage(s).capacity) {
    const coat = s.items.find((i) => i.kind === "surveyCoat" && !i.holderId);
    const worker = coat && adults.find(
      (p) => s.rooms.some((r) => r.id === p.roomId && r.kind === "water") && equipmentOf(s, p.id)?.outfit?.kind === "workGloves"
    );
    if (worker && coat && act({ type: "unequipItem", residentId: worker.id, slot: "outfit" }, "\u51C0\u6C34\u5C97\u6362\u88C5"))
      act({ type: "equipItem", residentId: worker.id, itemId: coat.id }, "\u63D0\u9AD8\u51C0\u6C34\u5C97\u4F4D\u611F\u77E5");
  }
  for (const item of s.items.filter((i) => !i.holderId)) {
    const spec = ITEM_TYPES[item.kind], p = adults.filter((p2) => !equipmentOf(s, p2.id)?.[spec.slot]).sort((a, b) => {
      const benefit = (p2) => {
        const stat = ROOM_TYPES[s.rooms.find((r) => r.id === p2.roomId)?.kind ?? "lift"].stat;
        return stat ? spec.bonus[stat] ?? 0 : 0;
      };
      return benefit(b) - benefit(a);
    })[0];
    if (p) act({ type: "equipItem", itemId: item.id, residentId: p.id }, "\u5E93\u5B58\u88C5\u5907\u6D3E\u53D1");
  }
  if (!rooms("storageRoom").length || s.resources.credits < reserve + 85) return;
  const catalog = c.goal === "equipment" ? ["workGloves", "surveyCoat", "signalPistol", "arcCarbine", "valleyMantle", "beaconCaster"] : ["workGloves", "surveyCoat"];
  const target = c.goal === "equipment" ? 2 * adults.length : Math.min(8, adults.length);
  if (s.items.length < target && itemStorage(s).used < itemStorage(s).capacity) {
    const kind = catalog[(s.items.length - 1) % catalog.length];
    act({ type: "orderItem", kind }, "\u6309\u88C5\u5907\u9884\u7B97\u8BA2\u9886");
  }
}

// future/pr25.ts
var Frontier;
((Frontier2) => {
  Frontier2.names = ["\u666E\u901A", "\u7A00\u6709", "\u4F20\u5947"];
  Frontier2.stats = "SPECIAL";
  Frontier2.weapons = [
    [0, 1],
    [2, 4],
    [4, 7],
    [7, 11]
  ];
  const outfits = [
    [0, 0, 0, 0, 0, 0, 0],
    [2, 0, 0, 0, 0, 0, 0],
    [0, 2, 0, 0, 0, 1, 0],
    [0, 0, 3, 2, 1, 0, 1]
  ];
  Frontier2.defaults = { danger: 0.47, find: 0.02, bag: 4, healAt: 45 };
  Frontier2.recruit = () => ({
    attributes: [2, 2, 2, 2, 2, 2, 2],
    weapon: 1,
    outfit: 0,
    maxHP: 100,
    hp: 100,
    meds: 2,
    limit: 120
  });
  function stream(seed, id) {
    let x = (seed ^ Math.imul(id + 1, 2654435761)) >>> 0;
    const next = () => {
      x = x + 1831565813 >>> 0;
      let y = Math.imul(x ^ x >>> 15, 1 | x);
      y ^= y + Math.imul(y ^ y >>> 7, 61 | y);
      return ((y ^ y >>> 14) >>> 0) / 4294967296;
    };
    return Object.assign(next, {
      cursor: () => x,
      restore: (v) => {
        x = v >>> 0;
      }
    });
  }
  Frontier2.stream = stream;
  Frontier2.value = (i) => (i.weapon ? [35, 85, 180] : [25, 70, 160])[i.tier];
  class Trip {
    constructor(p, rules, seed, id, verbose = true) {
      this.p = p;
      this.rules = rules;
      this.id = id;
      this.verbose = verbose;
      __publicField(this, "phase", "out");
      __publicField(this, "elapsed", 0);
      __publicField(this, "outward", 0);
      __publicField(this, "eta", 0);
      __publicField(this, "hp");
      __publicField(this, "meds");
      __publicField(this, "used", 0);
      __publicField(this, "credits", 0);
      __publicField(this, "kills", 0);
      __publicField(this, "rescued", false);
      __publicField(this, "items", []);
      __publicField(this, "log", []);
      __publicField(this, "effective");
      __publicField(this, "roll");
      this.roll = stream(seed, id);
      this.hp = p.hp;
      this.meds = p.meds;
      this.effective = p.attributes.map((a, i) => Math.min(12, a + outfits[p.outfit][i]));
      this.note("\u79BB\u5F00\u524D\u54E8");
    }
    note(s) {
      if (this.verbose) this.log.push(this.elapsed + " \u5206 \xB7 " + s);
    }
    recall() {
      if (this.phase !== "out") return;
      this.eta = Math.ceil(this.outward / 2);
      this.phase = this.eta ? "back" : "gate";
      this.note("\u53EC\u56DE\uFF0C\u5269\u4F59 " + this.eta + " \u5206");
    }
    rescue() {
      if (this.phase !== "dead") return;
      this.items = [];
      this.credits = 0;
      this.hp = 1;
      this.eta = 60;
      this.rescued = true;
      this.phase = "back";
      this.note("\u6551\u63F4\u961F\u63A5\u56DE\uFF0C\u653E\u5F03\u6218\u5229\u54C1");
    }
    claim() {
      if (this.phase !== "gate") return false;
      this.phase = "claimed";
      this.note("\u7269\u8D44\u4EA4\u63A5\u5B8C\u6210");
      return true;
    }
    advance(minutes) {
      for (let m = 0; m < minutes; m++) {
        if (this.phase === "back") {
          this.elapsed++;
          if (--this.eta === 0) {
            this.phase = "gate";
            this.note("\u5230\u8FBE\u5165\u53E3\uFF0C\u7B49\u5F85\u9886\u53D6");
          }
        } else if (this.phase === "out") {
          this.elapsed++;
          this.outward++;
          if (this.outward % 15 === 0) this.event();
          if (this.phase === "out" && (this.outward >= this.p.limit || this.items.length >= this.capacity))
            this.recall();
        } else break;
      }
    }
    get capacity() {
      return this.rules.bag + Math.floor(this.effective[0] / 4);
    }
    event() {
      const [s, p, e, c, i, a, l] = this.effective;
      const depth = this.outward / 60;
      if (this.roll() < Math.min(0.86, this.rules.danger + 0.035 * depth)) {
        const [lo, hi] = Frontier2.weapons[this.p.weapon];
        const power = lo + Math.floor(this.roll() * (hi - lo + 1)) + 0.32 * s + 0.28 * a;
        const foe = 4 + 2 * depth + 8 * this.roll();
        const hit = Math.max(
          1,
          Math.round(6 + depth * 2 + Math.max(0, foe - power) * 1.25 - e * 0.65)
        );
        this.hp = Math.max(0, this.hp - hit);
        this.note("\u906D\u9047\u5DE1\u6E38\u517D\uFF0C\u635F\u5931 " + hit + " HP");
        if (!this.hp) {
          this.phase = "dead";
          this.note("\u5931\u8054\uFF0C\u53EF\u547C\u53EB\u6551\u63F4");
          return;
        }
        if (this.hp <= this.p.maxHP * this.rules.healAt / 100 && this.meds) {
          const heal = Math.min(
            this.p.maxHP - this.hp,
            Math.round(this.p.maxHP * (0.4 + 0.015 * i))
          );
          this.hp += heal;
          this.meds--;
          this.used++;
          this.note("\u81EA\u52A8\u7528\u836F\uFF0C\u6062\u590D " + heal + " HP");
        }
        if (power < foe) {
          this.note("\u8131\u79BB\u63A5\u89E6");
          return;
        }
        this.kills++;
        this.note("\u51FB\u9000\u5DE1\u6E38\u517D");
      } else if (this.roll() < c * 0.025) {
        this.credits = Math.min(8, this.credits + 2);
        this.note("\u4E0E\u9A7F\u7AD9\u4EA4\u6362\uFF0C\u83B7\u5F97\u8865\u8D34\uFF08\u6BCF\u8D9F\u4E0A\u9650 8 \u5238\uFF09");
        return;
      } else this.note("\u641C\u7D22\u5E9F\u5F03\u5DE5\u68DA");
      this.credits = Math.min(8, this.credits + 1);
      if (this.roll() < this.rules.find * (1 + p * 0.045)) {
        const q = this.roll(), legendary = depth >= 3 ? 3e-3 + l * 6e-4 : 0;
        const rare = 0.045 + Math.min(depth, 6) * 0.015 + l * 4e-3;
        const tier = q < legendary ? 2 : q < legendary + rare ? 1 : 0;
        const weapon = this.roll() < 0.5;
        this.items.push({ tier, weapon });
        this.note("\u627E\u5230" + Frontier2.names[tier] + (weapon ? "\u6B66\u5668" : "\u670D\u88C5"));
      }
    }
  }
  Frontier2.Trip = Trip;
})(Frontier || (Frontier = {}));
((Frontier2) => {
  Frontier2.rationCost = 4;
  function dispatchBlock(now, departures, phases, wallet = Infinity) {
    if (wallet < Frontier2.rationCost) return "\u6574\u5907\u9700\u8981 4 \u5F20\u5EFA\u8BBE\u5238";
    if (phases.filter((s) => s !== "claimed").length >= 3) return "\u5916\u52E4\u540D\u989D\u5DF2\u6EE1\uFF0C\u8BF7\u5148\u56DE\u6536\u961F\u5458";
    if (departures.filter((t) => t > now - 1440).length >= 4) return "\u6EDA\u52A8 24 \u5C0F\u65F6\u7684 4 \u6B21\u6D3E\u9063\u5DF2\u7528\u5B8C";
    return "";
  }
  Frontier2.dispatchBlock = dispatchBlock;
})(Frontier || (Frontier = {}));
var Raids;
((Raids2) => {
  Raids2.labels = ["\u5165\u53E3", "\u5DE5\u574A", "\u4E0A\u5C42\u7535\u68AF", "\u51C0\u6C34\u95F4", "\u4E0B\u5C42\u7535\u68AF", "\u533B\u52A1\u5BA4", "\u5BBF\u820D"];
  function graph(bridge) {
    const edges = [[1], [0, 2], [1, 3, 4], [2], [2, 5], [4, 6], [5]];
    if (bridge) {
      edges[3].push(7);
      edges[6].push(8);
      edges.push([3, 8], [7, 6]);
    }
    return edges;
  }
  Raids2.graph = graph;
  function path(edges, start, goal) {
    const queue = [[start]], seen = /* @__PURE__ */ new Set([start]);
    for (const trail of queue) {
      const at = trail[trail.length - 1];
      if (at === goal) return trail;
      for (const n of edges[at])
        if (!seen.has(n)) {
          seen.add(n);
          queue.push([...trail, n]);
        }
    }
    return [];
  }
  Raids2.path = path;
  class Raid {
    constructor(pop, growth, guards, bridge, seed, verbose = true, firstTrial = false) {
      this.verbose = verbose;
      this.firstTrial = firstTrial;
      __publicField(this, "edges");
      __publicField(this, "enemy");
      __publicField(this, "at", 0);
      __publicField(this, "seconds", 0);
      __publicField(this, "stay", 0);
      __publicField(this, "done", "");
      __publicField(this, "visited", /* @__PURE__ */ new Set());
      __publicField(this, "guard");
      __publicField(this, "reserve", 6);
      __publicField(this, "route", []);
      __publicField(this, "withdrew", false);
      __publicField(this, "log", []);
      __publicField(this, "roll");
      __publicField(this, "moveClock", 0);
      __publicField(this, "aidClock", 0);
      __publicField(this, "travel", []);
      __publicField(this, "fights", 0);
      __publicField(this, "wounded", 0);
      __publicField(this, "reward", 0);
      __publicField(this, "drop", false);
      this.edges = graph(bridge);
      this.guard = [guards, 1, 0, 1, 0, 0, 1, 0, 0];
      this.roll = Frontier.stream(seed, 310);
      this.enemy = Math.round(
        Math.min(
          firstTrial ? Infinity : 61,
          22 + Math.min(60, pop) * 0.65 + Math.min(10, growth) * 2
        ) * (0.85 + 0.3 * this.roll())
      );
      this.note("\u53D1\u73B0\u5916\u654C\uFF0C\u8DDD\u7834\u95E8 30 \u79D2");
    }
    note(s) {
      if (this.verbose) this.log.push(this.seconds + " \u79D2 \xB7 " + s);
    }
    support(to) {
      if (this.done || this.withdrew || this.guard[to] === void 0 || [2, 4, 7, 8].includes(to))
        return;
      this.aidClock = 0;
      this.route = path(this.edges, this.reserve, to).slice(1);
      this.note("\u9884\u5907\u5458\u524D\u5F80" + Raids2.labels[to]);
    }
    tick() {
      if (this.done) return;
      this.seconds++;
      if (this.route.length && (this.firstTrial ? this.seconds : ++this.aidClock) % 3 === 0) {
        this.reserve = this.route.shift();
        this.note("\u589E\u63F4\u7ECF\u8FC7" + (Raids2.labels[this.reserve] ?? "\u4FA7\u68AF"));
      }
      if (this.seconds < 30) return;
      if (this.travel.length) {
        if ((this.firstTrial ? this.seconds : ++this.moveClock) % 3 === 0) {
          this.at = this.travel.shift();
          this.note("\u5916\u654C\u8FDB\u5165" + (Raids2.labels[this.at] ?? "\u4FA7\u68AF"));
        }
        return;
      }
      if (!this.visited.has(this.at)) {
        this.stay++;
        const force = this.guard[this.at] + Number(this.reserve === this.at && !this.withdrew);
        if (force) {
          const dmg = force * (1 + Math.floor(this.roll() * 3));
          this.enemy = Math.max(0, this.enemy - dmg);
          this.note("\u623F\u5185 " + force + " \u4EBA\u62B5\u6297\uFF0C\u654C\u5269 " + this.enemy);
          if (!this.enemy) {
            this.done = "\u51FB\u9000";
            this.reward = 2;
            this.drop = this.roll() < 0.04;
            this.note(this.drop ? "\u7F34\u83B7\u666E\u901A\u670D\u88C5\u4E0E 2 \u5238" : "\u7F34\u83B7 2 \u5238");
            return;
          }
          if (this.stay === 5 && this.guard[this.at]) {
            this.guard[this.at]--;
            this.wounded++;
            this.note("\u4E00\u540D\u5B88\u536B\u8D1F\u4F24\u64A4\u79BB");
          }
        }
        if (this.stay < (force ? 7 : 2)) return;
        this.visited.add(this.at);
        this.fights += Number(this.stay >= 5);
        this.stay = 0;
      }
      const options = [0, 1, 3, 5, 6].filter((n) => !this.visited.has(n)).map((n) => path(this.edges, this.at, n)).filter((p) => p.length);
      options.sort((a, b) => a.length - b.length || a[a.length - 1] - b[b.length - 1]);
      if (!options.length) {
        this.done = "\u64A4\u8D70";
        this.note("\u5916\u654C\u64A4\u8D70\uFF0C\u7ED3\u675F\u8B66\u62A5");
        return;
      }
      this.travel = options[0].slice(1);
    }
    retreat() {
      if (!this.withdrew && !this.done) {
        this.withdrew = true;
        this.route = [];
        this.note("\u9884\u5907\u5458\u64A4\u81F3\u5B89\u5168\u533A");
      }
    }
  }
  Raids2.Raid = Raid;
})(Raids || (Raids = {}));
((Raids2) => {
  function cooldown(seed, lost) {
    return (lost ? 90 : 45) * 60 + Math.floor(Frontier.stream(seed, 902)() * 901);
  }
  Raids2.cooldown = cooldown;
  function eligible(pop, fitAdults, supplied, online, active) {
    return online && !active && supplied && pop >= 12 && fitAdults >= 4;
  }
  Raids2.eligible = eligible;
})(Raids || (Raids = {}));

// future/adapter.ts
var kinds = [
  ["workGloves", "surveyCoat", "valleyMantle"],
  ["signalPistol", "arcCarbine", "beaconCaster"]
];
var FieldTeam = class {
  constructor(seed) {
    this.seed = seed;
    __publicField(this, "held", /* @__PURE__ */ new Set());
    __publicField(this, "until", /* @__PURE__ */ new Map());
    __publicField(this, "trip");
    __publicField(this, "departures", []);
    __publicField(this, "stock", {});
    __publicField(this, "cooldown");
    __publicField(this, "clinic", 0);
    __publicField(this, "stats", {
      trips: 0,
      deaths: 0,
      kits: 4,
      used: 0,
      missedKits: 0,
      cash: 0,
      dropValue: 0,
      drops: 0,
      replaced: 0,
      avoidedCost: 0,
      awayHours: 0,
      raids: 0,
      escapes: 0,
      wounds: 0
    });
    this.cooldown = Raids.cooldown(seed, false);
  }
  ordered(kind) {
    if ((this.stock[kind] ?? 0) > 0) {
      this.stock[kind]--;
      this.stats.replaced++;
      this.stats.avoidedCost += ITEM_TYPES[kind].price;
    }
  }
  drop(kind) {
    this.stock[kind] = (this.stock[kind] ?? 0) + 1;
    this.stats.drops++;
    this.stats.dropValue += ITEM_TYPES[kind].price;
  }
  release(s) {
    const now = (s.lastTick - s.started) / 1e3;
    for (const [id, end] of this.until)
      if (now >= end) {
        this.until.delete(id);
        this.held.delete(id);
      }
    const hours = Math.floor(now / 21600);
    this.stats.kits = Math.min(12, this.stats.kits + (hours - this.clinic) * 2);
    this.clinic = hours;
    if (this.trip && now >= this.trip.at) {
      const { t, id } = this.trip;
      this.stats.cash += t.credits;
      this.stats.kits = Math.min(12, this.stats.kits + t.meds);
      for (const item of t.items) this.drop(kinds[Number(item.weapon)][item.tier]);
      this.held.delete(id);
      this.trip = void 0;
    }
  }
  visit(s, act, login, activeSeconds) {
    this.release(s);
    const now = (s.lastTick - s.started) / 1e3;
    const fit = s.residents.filter(
      (p2) => p2.adultAt === null && !p2.pregnancy && !this.held.has(p2.id) && !s.pairs.some((v) => v.motherId === p2.id || v.fatherId === p2.id)
    );
    const working = fit.filter(
      (p2) => s.rooms.some((r) => r.id === p2.roomId && ROOM_TYPES[r.kind].resource)
    );
    const reserve = reserves(s);
    if (Raids.eligible(
      s.residents.length,
      fit.length,
      s.resources.water >= reserve.water && s.resources.food >= reserve.food,
      true,
      !!s.incidents.length
    ))
      this.cooldown -= activeSeconds;
    if (this.cooldown <= 0 && fit.length >= 4) {
      const raid = new Raids.Raid(
        s.residents.length,
        Math.ceil(fit.reduce((sum, p2) => sum + p2.level, 0) / fit.length),
        2,
        true,
        this.seed + 1009 * this.stats.raids,
        false
      );
      raid.support(0);
      while (!raid.done) raid.tick();
      this.stats.raids++;
      this.stats.cash += raid.reward;
      if (raid.drop) this.drop("workGloves");
      if (raid.done === "\u64A4\u8D70") this.stats.escapes++;
      for (const p2 of working.slice(0, Math.min(raid.wounded, fit.length - 4))) {
        if (act({ type: "assign", residentId: p2.id, roomId: null }, "\u672A\u6765\u63D2\u4EF6\uFF1A\u4F24\u5458\u4F11\u517B")) {
          this.held.add(p2.id);
          this.until.set(p2.id, now + 1800);
          this.stats.wounds++;
        }
      }
      this.cooldown = Raids.cooldown(this.seed + 1009 * this.stats.raids, raid.done === "\u64A4\u8D70");
    }
    if (!login || this.trip || s.residents.length < 12 || fit.length - this.until.size <= 4) return;
    if (this.stats.kits < 2) {
      this.stats.missedKits++;
      return;
    }
    const minute = Math.floor(now / 60), p = working.find((p2) => !this.held.has(p2.id));
    if (!p || Frontier.dispatchBlock(minute, this.departures, [], s.resources.credits + this.stats.cash))
      return;
    const gear = equipmentOf(s, p.id);
    const tier = (k) => k ? ["common", "rare", "legendary"].indexOf(ITEM_TYPES[k].rarity) + 1 : 0;
    const t = new Frontier.Trip(
      {
        attributes: [..."SPECIAL"].map((k) => p.stats[k]),
        weapon: tier(gear.weapon?.kind),
        outfit: tier(gear.outfit?.kind),
        maxHP: maxHP(p),
        hp: p.hp,
        meds: 2,
        limit: 120
      },
      Frontier.defaults,
      this.seed,
      this.stats.trips,
      false
    );
    if (!act({ type: "assign", residentId: p.id, roomId: null }, "\u672A\u6765\u63D2\u4EF6\uFF1A\u6D3E\u51FA\u4E00\u540D\u751F\u4EA7\u8005")) return;
    t.advance(1440);
    if (t.phase === "dead") {
      this.stats.deaths++;
      t.rescue();
      t.advance(60);
    }
    t.claim();
    this.stats.trips++;
    this.stats.used += t.used;
    this.stats.kits -= 2;
    this.stats.awayHours += t.elapsed / 60;
    this.stats.cash -= Frontier.rationCost;
    this.departures.push(minute);
    this.held.add(p.id);
    this.trip = { id: p.id, at: now + t.elapsed * 60, t };
  }
};

// engine.ts
var supplies = ["power", "food", "water"];
var zeros = () => ({ power: 0, food: 0, water: 0, credits: 0 });
var tally = (obj, key, amt = 1) => {
  obj[key] = (obj[key] ?? 0) + amt;
};
function simulate(c, onDay, memo = true, onFinish) {
  validate(c);
  configure(c.factors);
  const field = c.future ? new FieldTeam(c.seed) : null;
  const s = createGame(2 ** 40 + c.seed), start = s.started;
  const elapsed = () => (s.lastTick - start) / 1e3;
  const cashIn = zeros(), spend = zeros(), drained = zeros(), overflow = zeros(), shortSeconds = zeros(), episodes = zeros();
  const wasShort = { power: false, food: false, water: false, credits: false };
  const ledger = {
    cashIn,
    spend,
    drained,
    overflow,
    shortSeconds,
    episodes,
    online: 0,
    chargedAway: 0,
    offlineWall: 0,
    visits: 0,
    fires: 0,
    fireRoomSeconds: 0,
    fireCleared: 0,
    fireDuration: 0,
    recoveredBatches: 0,
    recoverySeconds: 0,
    stagnantDays: 0
  };
  const fireStarts = /* @__PURE__ */ new Map(), recoveries = /* @__PURE__ */ new Map();
  const events = [], actions = [];
  const failures = {}, decisions = {}, counts = {};
  const costs = {}, milestones = {}, unlocks = {};
  const seedTrace = () => s.seed;
  function marks() {
    for (const n of [6, 10, 18, 32, 60, 96])
      if (s.peakPopulation >= n && milestones[n] === void 0) milestones[n] = elapsed();
    for (const k of Object.keys(ROOM_TYPES))
      if (k !== "entrance" && unlocks[k] === void 0 && buildingUnlock(s, k)?.unlocked)
        unlocks[k] = elapsed();
  }
  marks();
  let clicks = 0;
  const act = (a, why) => {
    if (clicks <= 0) {
      tally(failures, "\u64CD\u4F5C\u7A97\u53E3\u9884\u7B97\u5DF2\u7528\u5B8C");
      return false;
    }
    clicks--;
    const before = { ...s.resources };
    const batch = a.type === "collect" ? s.rooms.find((r) => r.id === a.roomId) : null;
    const result = perform(s, a);
    actions.push([elapsed(), a, result.ok, result.ok ? why : result.message]);
    tally(decisions, why);
    if (!result.ok) {
      tally(failures, result.message);
      return false;
    }
    tally(counts, a.type);
    if (a.type === "orderItem") field?.ordered(a.kind);
    for (const key of [...supplies, "credits"]) {
      const diff = s.resources[key] - before[key];
      if (diff >= 0) cashIn[key] += diff;
      else {
        spend[key] -= diff;
        if (key === "credits") tally(costs, a.type, -diff);
      }
    }
    if (batch) {
      const res = ROOM_TYPES[batch.kind].resource;
      overflow[res] += Math.max(0, output(batch) - (s.resources[res] - before[res]));
      if (recoveries.has(batch.id)) {
        ledger.recoveredBatches++;
        ledger.recoverySeconds += elapsed() - recoveries.get(batch.id);
        recoveries.delete(batch.id);
      }
      if (s.resources[res] >= reserves(s)[res]) wasShort[res] = false;
    }
    if (a.type === "giveBirth" || a.type === "recruit") marks();
    return true;
  };
  function observed(state, reserve, offline) {
    if (offline) ledger.chargedAway++;
    else ledger.online++;
    for (const res of supplies) {
      const short = state.resources[res] < reserve[res];
      if (short) {
        shortSeconds[res]++;
        if (!wasShort[res]) episodes[res]++;
      }
      wasShort[res] = short;
    }
    ledger.fireRoomSeconds += state.incidents.length;
    for (const f of state.incidents)
      if (!fireStarts.has(f.roomId)) {
        fireStarts.set(f.roomId, elapsed());
        ledger.fires++;
      }
    for (const [id, t] of fireStarts)
      if (!state.incidents.some((f) => f.roomId === id)) {
        ledger.fireCleared++;
        ledger.fireDuration += elapsed() - t;
        fireStarts.delete(id);
        if (ROOM_TYPES[state.rooms.find((r) => r.id === id).kind].resource)
          recoveries.set(id, elapsed());
      }
  }
  const hooks = globalThis;
  hooks.ecoPay = (loss) => {
    overflow.credits += loss;
  };
  hooks.ecoStep = observed;
  hooks.ecoNote = (time, msg) => {
    if (/火情|出生|已怀孕|已成年|解锁/.test(msg))
      events.push({ t: (time - start) / 1e3, text: msg });
  };
  const clock = (at, offline) => {
    const before = { ...s.resources };
    if (offline) ledger.offlineWall += (at - s.lastTick) / 1e3;
    if (memo) hooks.ecoStats = /* @__PURE__ */ new WeakMap();
    try {
      advance(s, at, offline);
    } finally {
      delete hooks.ecoStats;
    }
    for (const res of supplies) drained[res] += before[res] - s.resources[res];
  };
  const summary = () => {
    var _a;
    const rooms = /* @__PURE__ */ Object.create(null);
    for (const r of s.rooms) {
      const d = rooms[_a = r.kind] ?? (rooms[_a] = { rooms: 0, units: 0, staff: 0, levels: [0, 0, 0] });
      d.rooms++;
      d.units += r.size;
      d.staff += staff(s, r).length;
      d.levels[r.level - 1] += r.size;
    }
    const jobs = { work: 0, standby: 0, training: 0, pairing: 0, child: 0 }, attrs = {};
    for (const stat of Object.keys(STAT_NAMES)) {
      const base = Array(13).fill(0), effective = Array(13).fill(0);
      for (const p of s.residents) {
        base[p.stats[stat]]++;
        effective[effectiveStat(s, p, stat)]++;
      }
      attrs[stat] = { base, effective };
    }
    for (const p of s.residents) {
      const spec = ROOM_TYPES[s.rooms.find((r) => r.id === p.roomId)?.kind ?? "lift"];
      const job = p.adultAt !== null ? "child" : s.pairs.some((v) => v.motherId === p.id || v.fatherId === p.id) ? "pairing" : spec.trainingStat ? "training" : spec.resource ? "work" : "standby";
      jobs[job]++;
    }
    const gear = { common: 0, rare: 0, legendary: 0 };
    for (const i of s.items) tally(gear, ITEM_TYPES[i.kind].rarity);
    return {
      rooms,
      attrs,
      jobs,
      pregnant: s.residents.filter((p) => p.pregnancy).length,
      gear,
      store: itemStorage(s),
      holders: new Set(s.items.flatMap((i) => i.holderId ? [i.holderId] : [])).size,
      owned: s.items.length,
      burns: s.incidents.length,
      minHP: Math.min(...s.residents.map((p) => p.hp)),
      capacity: capacity(s),
      perSecond: consumption(s)
    };
  };
  const daily = [], checkpoints = [];
  try {
    for (let day = 1; day <= c.days; day++) {
      const begin = start + (day - 1) * 864e5, loginCount = visits(c, day), priorCash = cashIn.credits, priorPop = s.residents.length, priorBuild = (counts.build ?? 0) + (counts.upgrade ?? 0);
      for (let v = 0; v < loginCount; v++) {
        const at = begin + (loginCount === 1 ? 0 : Math.floor(v * 14 * 3600 / (loginCount - 1)) * 1e3);
        if (at > s.lastTick) clock(at, true);
        ledger.visits++;
        for (let second = 0; second <= c.minutes * 60; second += 30) {
          if (second) clock(at + second * 1e3, false);
          clicks = c.recoverDay && day >= c.recoverDay ? 10 : c.clicks;
          field?.visit(s, act, second === 0, second ? 30 : 0);
          decide(s, c, act, second % 60 === 0, (reason) => tally(failures, reason), field?.held);
        }
      }
      clock(begin + 864e5, true);
      if (priorCash === cashIn.credits && priorPop === s.residents.length && priorBuild === (counts.build ?? 0) + (counts.upgrade ?? 0))
        ledger.stagnantDays++;
      const point = {
        day,
        pop: s.residents.length,
        peak: s.peakPopulation,
        beds: populationCap(s),
        stock: { ...s.resources },
        ledger: structuredClone(ledger),
        items: s.items.length,
        rooms: s.rooms.length,
        seed: seedTrace()
      };
      daily.push(point);
      if ([1, 7, 14, 30, 90, c.days].includes(day))
        checkpoints.push({
          ...point,
          ...summary(),
          ...field ? { future: { ...field.stats } } : {},
          counts: { ...counts },
          costs: { ...costs },
          failures: { ...failures }
        });
      onDay?.(day);
    }
    onFinish?.(s);
    return {
      c,
      daily,
      checkpoints,
      milestones,
      unlocks,
      events,
      actions,
      failures,
      counts,
      costs,
      decisions
    };
  } finally {
    delete hooks.ecoStep;
    delete hooks.ecoNote;
    delete hooks.ecoPay;
  }
}
export {
  candidate,
  configure,
  example,
  goals,
  knobs,
  rhythms,
  simulate,
  validate,
  visits
};

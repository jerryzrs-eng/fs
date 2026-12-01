"use strict";
(() => {
  // ../../src/config/balance.ts
  function trainingRoom(name2, trainingStat, unlockPopulation) {
    return {
      name: name2,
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
  var original = structuredClone({ rules: RULES, rooms: ROOM_TYPES, items: ITEM_TYPES });

  // ui-source.ts
  var get = (id) => document.getElementById(id);
  var control = (id) => get(id);
  var select = (id) => get(id);
  var button = (id) => get(id);
  var value = (id) => Number(control(id).value);
  var goals = {
    balanced: "\u5747\u8861\u53D1\u5C55",
    expansion: "\u4EBA\u53E3\u6269\u5F20",
    safety: "\u8D44\u6E90\u5B89\u5168",
    training: "\u5C45\u6C11\u8BAD\u7EC3",
    equipment: "\u88C5\u5907\u6210\u957F"
  };
  var rhythms = { low: "\u4F4E\u6D3B\u8DC3 \xB7 1\u20132 \u6B21", normal: "\u666E\u901A \xB7 3\u20135 \u6B21", high: "\u9AD8\u6D3B\u8DC3 \xB7 8\u201312 \u6B21" };
  var metrics = {
    pop: "\u4EBA\u53E3",
    food: "\u98DF\u7269\u5E93\u5B58",
    water: "\u996E\u6C34\u5E93\u5B58",
    power: "\u7535\u529B\u5E93\u5B58",
    credits: "\u5EFA\u8BBE\u5238\u5E93\u5B58",
    earned: "\u5EFA\u8BBE\u5238\u7D2F\u8BA1\u6536\u5165",
    spent: "\u5EFA\u8BBE\u5238\u7D2F\u8BA1\u652F\u51FA",
    short: "\u98DF\u6C34\u7535\u77ED\u7F3A\u5408\u8BA1\uFF08\u8D44\u6E90\u5C0F\u65F6\uFF09",
    items: "\u88C5\u5907\u4EF6\u6570"
  };
  var cn = (options, id) => {
    for (const [key, label] of Object.entries(options)) select(id).add(new Option(label, key));
  };
  cn(goals, "goal");
  cn(rhythms, "rhythm");
  select("rhythm").value = "normal";
  cn(metrics, "metric");
  for (const [key, label] of Object.entries(knobs)) {
    const wrap = document.createElement("label");
    wrap.textContent = label + " \xD7";
    const input = document.createElement("input");
    Object.assign(input, {
      type: "number",
      min: 0.25,
      max: 4,
      step: 0.05,
      value: 1,
      id: key,
      required: true
    });
    input.oninput = () => {
      select("scheme").value = "custom";
    };
    wrap.append(input);
    get("knobs").append(wrap);
  }
  select("scheme").onchange = () => {
    const v = select("scheme").value;
    if (v === "custom") get("advanced").open = true;
    else
      for (const key of Object.keys(knobs))
        control(key).value = String(v === "candidate" ? candidate[key] ?? 1 : 1);
  };
  var runs = [];
  var colors = [
    "#a34422",
    "#247563",
    "#344d84",
    "#996d0b",
    "#764882",
    "#226986",
    "#455630",
    "#974f6b"
  ];
  var units = (v) => Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(void 0, { maximumFractionDigits: 2 });
  var name = (r) => [
    goals[r.c.goal],
    r.c.logins ? r.c.logins + " \u6B21/\u65E5" : rhythms[r.c.rhythm].split(" \xB7")[0],
    r.c.future ? "\u672A\u6765\u63D2\u4EF6" : Object.values(r.c.factors).some((v) => v !== 1) ? "\u5B9E\u9A8C\u500D\u7387" : "\u539F\u7248",
    "\u79CD\u5B50 " + r.c.seed
  ].join(" / ");
  function config() {
    const factors = {};
    if (select("scheme").value === "custom")
      for (const key of Object.keys(knobs)) factors[key] = value(key);
    if (select("scheme").value === "candidate") Object.assign(factors, candidate);
    return {
      ...example,
      skipFull: select("fullPolicy").value === "skip",
      goal: select("goal").value,
      rhythm: select("rhythm").value,
      seed: value("seed"),
      days: value("days"),
      minutes: value("minutes"),
      logins: value("logins"),
      clicks: value("clicks"),
      factors,
      future: select("scheme").value === "future"
    };
  }
  var active = null;
  function stop() {
    active?.terminate();
    active = null;
    button("cancel").disabled = true;
    button("batch").disabled = false;
    button("run").disabled = false;
  }
  function runBatch(batch, replay) {
    if (!get("setup").reportValidity() || active) return;
    const c = replay ?? config();
    const variants = batch ? [
      c,
      { ...c, goal: c.goal === "expansion" ? "training" : "expansion" },
      { ...c, factors: Object.keys(c.factors).length ? {} : candidate, future: false }
    ] : [c];
    const extra = control("moreSeeds").value.trim();
    const seeds = [
      c.seed,
      ...batch && extra ? extra.split(/[,，]/).map((x) => Number(x.trim())) : []
    ];
    if (seeds.length > 3 || seeds.some((s) => !Number.isInteger(s) || s < 0 || s > 4294967295)) {
      get("status").textContent = "\u989D\u5916\u79CD\u5B50\u987B\u4E3A\u6700\u591A\u4E24\u4E2A 32 \u4F4D\u975E\u8D1F\u6574\u6570";
      return;
    }
    const plan = [...new Set(seeds)].flatMap((seed) => variants.map((v) => ({ ...v, seed })));
    const blob = new Blob([globalThis.economyWorkerSource], {
      type: "application/javascript"
    });
    const url = URL.createObjectURL(blob);
    active = new Worker(url);
    URL.revokeObjectURL(url);
    button("cancel").disabled = false;
    button("run").disabled = true;
    button("batch").disabled = true;
    get("status").textContent = "\u8FD0\u884C\u4E2D";
    get("progress").value = 0;
    active.onmessage = (e) => {
      if (e.data.progress) {
        ;
        get("progress").value = (e.data.i + e.data.day / c.days) / plan.length;
        get("status").textContent = "\u5B9E\u9A8C " + (e.data.i + 1) + " / " + plan.length + " \xB7 \u7B2C " + e.data.day + " \u5929";
      }
      if (e.data.result) {
        runs.push(e.data.result);
        select("selected").add(
          new Option(runs.length + " \xB7 " + name(e.data.result), String(runs.length - 1))
        );
        select("selected").value = String(runs.length - 1);
        refresh();
      }
      if (e.data.done || e.data.error) {
        get("status").textContent = e.data.error || "\u5B8C\u6210 " + plan.length + " \u7EC4\u5B9E\u9A8C";
        stop();
      }
    };
    active.onerror = (e) => {
      get("status").textContent = e.message;
      stop();
    };
    active.postMessage(plan);
  }
  get("setup").onsubmit = (e) => {
    e.preventDefault();
    runBatch(false);
  };
  control("restoreConfig").onchange = async () => {
    const file = control("restoreConfig").files?.[0];
    if (!file) return;
    try {
      const text = file.name.endsWith(".gz") ? await new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text() : await file.text();
      const data = JSON.parse(text);
      const c = (Array.isArray(data) ? data[0] : data)?.c;
      if (!c) throw Error("\u6587\u4EF6\u7F3A\u5C11\u5B9E\u9A8C\u914D\u7F6E");
      runBatch(false, c);
    } catch (error) {
      get("status").textContent = String(error);
    }
    control("restoreConfig").value = "";
  };
  button("batch").onclick = () => runBatch(true);
  button("cancel").onclick = () => {
    stop();
    get("status").textContent = "\u5DF2\u53D6\u6D88\uFF0C\u5DF2\u5B8C\u6210\u7684\u5B9E\u9A8C\u53EF\u7EE7\u7EED\u67E5\u770B";
  };
  function table(headers, rows) {
    const t = document.createElement("table"), head = t.createTHead().insertRow();
    for (const h of headers) {
      const th = document.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    const body = t.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const v of row) tr.insertCell().textContent = typeof v === "number" ? units(v) : v;
    }
    return t;
  }
  var dval = (p, k) => k === "earned" ? p.ledger.cashIn.credits : k === "spent" ? p.ledger.spend.credits : k === "short" ? Object.values(p.ledger.shortSeconds).reduce((a, b) => a + b, 0) / 3600 : k in p.stock ? p.stock[k] : k === "items" ? p.items : p.pop;
  function plot() {
    const canvas = get("chart"), ctx = canvas.getContext("2d"), w = canvas.clientWidth, h = canvas.clientHeight, px = devicePixelRatio || 1;
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(h * px);
    ctx.scale(px, px);
    if (!w) return;
    const key = select("metric").value, max = Math.max(1, ...runs.flatMap((r) => r.daily.map((d) => dval(d, key)))), days = Math.max(1, ...runs.map((r) => r.c.days));
    const x = (d) => 60 + (d - 1) / Math.max(1, days - 1) * (w - 82), y = (v) => h - 30 - v / max * (h - 50);
    ctx.font = "12px system-ui";
    ctx.strokeStyle = "#d5dace";
    ctx.fillStyle = "#415448";
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4;
      ctx.beginPath();
      ctx.moveTo(58, y(v));
      ctx.lineTo(w - 12, y(v));
      ctx.stroke();
      ctx.fillText(units(Math.round(v * 10) / 10), 2, y(v) + 4);
    }
    ctx.fillText("\u7B2C 1 \u5929", 52, h - 5);
    if (days > 1) ctx.fillText("\u7B2C " + days + " \u5929", w - 58, h - 5);
    const legend = get("legend");
    legend.replaceChildren();
    runs.forEach((r, i) => {
      ctx.strokeStyle = ctx.fillStyle = colors[i % colors.length];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      r.daily.forEach(
        (p, k) => k ? ctx.lineTo(x(p.day), y(dval(p, key))) : ctx.moveTo(x(p.day), y(dval(p, key)))
      );
      ctx.stroke();
      const last = r.daily.at(-1);
      ctx.beginPath();
      ctx.arc(x(last.day), y(dval(last, key)), 3, 0, Math.PI * 2);
      ctx.fill();
      const span = document.createElement("span"), swatch = document.createElement("i");
      swatch.className = "swatch";
      swatch.style.background = colors[i % colors.length];
      span.append(swatch, String(i + 1) + " \xB7 " + name(r));
      legend.append(span);
    });
  }
  function refresh() {
    const r = runs[value("selected")];
    select("checkpoint").replaceChildren();
    if (r)
      for (const p of r.checkpoints)
        select("checkpoint").add(new Option("\u7B2C " + p.day + " \u5929", String(p.day)));
    if (r) select("checkpoint").value = String(r.c.days);
    get("compare").replaceWith(
      Object.assign(
        table(
          ["\u5B9E\u9A8C", "\u5929\u6570", "\u4EBA\u53E3 / \u5E8A\u4F4D", "\u98DF\u7269", "\u6C34", "\u7535", "\u5EFA\u8BBE\u5238", "\u706B\u60C5"],
          runs.map((r2, i) => {
            const p = r2.daily.at(-1);
            return [
              i + 1,
              p.day,
              p.pop + " / " + p.beds,
              p.stock.food,
              p.stock.water,
              p.stock.power,
              p.stock.credits,
              p.ledger.fires
            ];
          })
        ),
        { id: "compare" }
      )
    );
    plot();
    detail();
  }
  var roomNames = {
    entrance: "\u5165\u53E3",
    lift: "\u7535\u68AF",
    power: "\u53D1\u7535\u7AD9",
    water: "\u51C0\u6C34\u7AD9",
    quarters: "\u5C45\u4F4F\u533A",
    storageRoom: "\u88C5\u5907\u4ED3\u5E93",
    diner: "\u9910\u5385",
    strengthRoom: "\u529B\u91CF\u8BAD\u7EC3\u5BA4",
    perceptionRoom: "\u611F\u77E5\u8BAD\u7EC3\u5BA4",
    agilityRoom: "\u654F\u6377\u8BAD\u7EC3\u5BA4",
    intelligenceRoom: "\u667A\u529B\u8BAD\u7EC3\u5BA4",
    enduranceRoom: "\u8010\u529B\u8BAD\u7EC3\u5BA4",
    charismaRoom: "\u9B45\u529B\u8BAD\u7EC3\u5BA4",
    luckRoom: "\u5E78\u8FD0\u8BAD\u7EC3\u5BA4"
  };
  function detail() {
    for (const id of ["detail", "stats", "buildings", "economy", "events"]) get(id).replaceChildren();
    const r = runs[value("selected")];
    if (!r) return;
    const p = r.checkpoints.find((p2) => p2.day === value("checkpoint")), l = p.ledger;
    get("detail").textContent = "\u5386\u53F2\u4EBA\u53E3\u5CF0\u503C " + p.peak + " \xB7 \u5E8A\u4F4D\u5229\u7528\u7387 " + units(100 * p.pop / p.beds) + "% \xB7 \u7D2F\u8BA1\u5728\u7EBF " + units(l.online / 3600) + " \u5C0F\u65F6 \xB7 \u505C\u6EDE " + l.stagnantDays + " \u5929";
    const parameters = document.createElement("p");
    parameters.textContent = "\u79CD\u5B50 " + r.c.seed + " \xB7 " + r.c.minutes + " \u5206\u949F/\u6B21 \xB7 \u6BCF\u534A\u5206\u949F " + r.c.clicks + " \u6B21\u64CD\u4F5C \xB7 " + (r.c.skipFull ? "\u5E93\u6EE1\u4E5D\u6210\u6682\u7F13" : "\u6536\u53D6\u5168\u90E8\u6279\u6B21") + " \xB7 \u500D\u7387 " + (Object.entries(r.c.factors).filter(([, v]) => v !== 1).map(([k, v]) => knobs[k] + " \xD7" + v).join("\u3001") || "\u5168\u90E8 \xD71");
    get("detail").append(parameters);
    get("buildings").append(
      table(
        ["\u8BBE\u65BD", "\u89E3\u9501 / \u5929", "\u623F\u95F4", "\u4E00\u7EA7 / \u4E8C\u7EA7 / \u4E09\u7EA7\u5355\u5143", "\u5728\u5C97"],
        Object.keys(roomNames).map((k) => [
          roomNames[k],
          k === "entrance" ? "\u521D\u59CB" : r.unlocks[k] < p.day * 86400 ? units(r.unlocks[k] / 86400) : "\u5C1A\u672A\u89E3\u9501",
          p.rooms[k]?.rooms ?? 0,
          p.rooms[k]?.levels.join(" / ") ?? "\u2014",
          p.rooms[k]?.staff ?? 0
        ])
      )
    );
    get("stats").append(
      table(
        ["\u751F\u4EA7", "\u5F85\u547D", "\u8BAD\u7EC3", "\u914D\u5BF9", "\u513F\u7AE5", "\u5B55\u5987\uFF08\u53EF\u91CD\u53E0\uFF09"],
        [[p.jobs.work, p.jobs.standby, p.jobs.training, p.jobs.pairing, p.jobs.child, p.pregnant]]
      ),
      table(
        ["\u5C5E\u6027", "\u70B9\u6570", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
        Object.entries(p.attrs).flatMap(([k, v]) => [
          [k, "\u57FA\u7840", ...v.base.slice(1)],
          [k, "\u6709\u6548", ...v.effective.slice(1)]
        ])
      )
    );
    get("economy").append(
      table(
        ["\u8D44\u6E90", "\u5165\u8D26", "\u884C\u52A8\u652F\u51FA", "\u65F6\u95F4\u6D88\u8017", "\u6EE1\u5E93\u6EA2\u51FA", "\u77ED\u7F3A\u6B21\u6570", "\u77ED\u7F3A\u5C0F\u65F6"],
        ["power", "food", "water", "credits"].map((k, i) => [
          ["\u7535\u529B", "\u98DF\u7269", "\u996E\u6C34", "\u5EFA\u8BBE\u5238"][i],
          l.cashIn[k],
          l.spend[k],
          l.drained[k],
          l.overflow[k],
          l.episodes[k],
          l.shortSeconds[k] / 3600
        ])
      )
    );
    get("economy").append(
      "\u88C5\u5907 " + p.owned + " \u4EF6 \xB7 \u5E93\u4E2D " + p.store.used + " / " + p.store.capacity + " \xB7 \u7A7F\u6234\u5C45\u6C11 " + p.holders + " \xB7 \u666E / \u7A00 / \u4F20 " + [p.gear.common, p.gear.rare, p.gear.legendary].join(" / ") + " \xB7 \u8BA2\u9886\u652F\u51FA " + (p.costs.orderItem ?? 0) + " \u5238\u3002"
    );
    if (p.future)
      get("economy").append(
        table(
          [
            "\u672A\u6765\u63D2\u4EF6 \xB7 \u5916\u52E4\u6B21\u6570",
            "\u79BB\u5C97\u4EBA\u65F6",
            "\u8017\u836F",
            "\u5916\u52E4\u4E0E\u5165\u4FB5\u51C0\u5238",
            "\u7B49\u4EF7\u66FF\u4EE3\u652F\u51FA",
            "\u5916\u88AD / \u64A4\u8D70"
          ],
          [
            [
              p.future.trips,
              p.future.awayHours,
              p.future.used,
              p.future.cash,
              p.future.avoidedCost,
              p.future.raids + " / " + p.future.escapes
            ]
          ]
        )
      );
    const until = p.day * 86400, pre = document.createElement("pre");
    pre.textContent = [
      ...r.events.filter((v) => v.t < until).slice(-20).map((v) => v.t + " \u79D2 \xB7 " + v.text),
      ...r.actions.filter((v) => v[0] < until).slice(-10).map((v) => v[0] + " \u79D2 \xB7 " + v[1].type + " \xB7 " + v[3])
    ].join("\n");
    get("events").append(
      table(
        ["\u53D7\u963B\u539F\u56E0\uFF08\u542B\u7B56\u7565\u8DF3\u8FC7\uFF09", "\u7D2F\u8BA1\u6B21\u6570"],
        Object.entries(p.failures).sort((a, b) => b[1] - a[1])
      ),
      pre
    );
  }
  select("selected").onchange = refresh;
  select("checkpoint").onchange = detail;
  select("metric").onchange = plot;
  window.addEventListener("resize", plot);
  button("replay").onclick = () => {
    const r = runs[value("selected")];
    if (r) runBatch(false, r.c);
  };
  button("clear").onclick = () => {
    runs.length = 0;
    select("selected").replaceChildren();
    refresh();
  };
  function download(kind) {
    if (!runs.length) return;
    let data = "", mime = "text/plain";
    if (kind === "json") {
      data = JSON.stringify(runs);
      mime = "application/json";
    }
    if (kind === "csv") {
      data = "run,goal,rhythm,seed,day,onlineSec,pop,beds,food,water,power,credits,earned,spent,foodShortSec,waterShortSec,powerShortSec,items,fires\n";
      for (const [i, r] of runs.entries())
        for (const p of r.daily)
          data += [
            i + 1,
            r.c.goal,
            r.c.rhythm,
            r.c.seed,
            p.day,
            p.ledger.online,
            p.pop,
            p.beds,
            p.stock.food,
            p.stock.water,
            p.stock.power,
            p.stock.credits,
            p.ledger.cashIn.credits,
            p.ledger.spend.credits,
            p.ledger.shortSeconds.food,
            p.ledger.shortSeconds.water,
            p.ledger.shortSeconds.power,
            p.items,
            p.ledger.fires
          ].join(",") + "\n";
      mime = "text/csv";
    }
    if (kind === "md") {
      data = "# \u5C9A\u8C37\u524D\u54E8\u7ECF\u8425\u5BF9\u7167\u62A5\u544A\n\n\u57FA\u7EBF 4a5f20f\u3002\u68C0\u67E5\u70B9\u4E3A\u4E0B\u4E00\u65E5\u767B\u5F55\u524D\uFF0C\u77ED\u7F3A\u53EA\u8BA1\u6B63\u5F0F\u6263\u8D39\u79D2\u3002\n";
      for (const r of runs) {
        const p = r.checkpoints.at(-1);
        data += "\n## " + name(r) + "\n\n\u53C2\u6570 " + JSON.stringify(r.c) + "\n\n\u7B2C " + p.day + " \u5929\u4EBA\u53E3 " + p.pop + "\uFF0C\u5EFA\u8BBE\u5238 " + p.stock.credits + "\uFF0C\u6536\u5165 " + p.ledger.cashIn.credits + "\uFF0C\u652F\u51FA " + p.ledger.spend.credits + "\uFF0C\u7D2F\u8BA1\u706B\u60C5 " + p.ledger.fires + "\u3002\n\n\u4EBA\u53E3\u8282\u70B9\uFF08\u79D2\uFF09 " + JSON.stringify(r.milestones) + "\n\n\u88C5\u5907\u54C1\u8D28 " + JSON.stringify(p.gear) + "\n\n\u64CD\u4F5C\u53D7\u963B " + JSON.stringify(p.failures) + "\n";
        if (p.future) data += "\n\u672A\u6765\u63D2\u4EF6\u72EC\u7ACB\u53F0\u8D26 " + JSON.stringify(p.future) + "\n";
      }
    }
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([data], { type: mime + ";charset=utf-8" }));
    a.href = url;
    a.download = "ridgepost-economy." + kind;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  for (const [id, kind] of [
    ["json", "json"],
    ["csv", "csv"],
    ["report", "md"]
  ])
    button(id).onclick = () => download(kind);
  runBatch(false);
})();

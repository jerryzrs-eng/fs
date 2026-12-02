"""Build a disposable, pinned schema-6 research bundle; source files stay outside git."""

from pathlib import Path
import subprocess, io, tarfile, os

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
CACHE = Path(".cache")
RAID = "9182d7eba3eee76d3717deb805e812dcfc2d5173"
ECON = "c73fc6df148d1cf83972395ce46f4fd41259ee49"
LAB = "8e58b99cc8f5adb77045995afd5aa03ae9c5fde9"
AUDIT = "4b71a0a28dd8fad088a348afbed76cbd792c7230"
FRONTIER = "07fa0f2e74d9586942de81ca32fce2ff26070f74"


def get(sha, path):
    return subprocess.check_output(["git", "show", sha + ":" + path], text=True)


def copy(sha, path, out=None):
    p = CACHE / (out or path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(get(sha, path))


def edit(path, old, new):
    p = CACHE / path
    s = p.read_text()
    assert s.count(old) == 1, (path, old)
    p.write_text(s.replace(old, new))


def extract(sha, *paths):
    with tarfile.open(
        fileobj=io.BytesIO(
            subprocess.check_output(
                ["git", "-C", str(ROOT.parents[1]), "archive", sha, *paths]
            )
        )
    ) as t:
        t.extractall(CACHE, filter="data")


extract(RAID, "src/systems", "src/storage", "src/core", "src/config")
extract(
    LAB, *["research/economy/" + f for f in ("engine.ts", "policy.ts", "config.ts")]
)
for f in ["medical", "emergency", "production"]:
    copy(ECON, "src/systems/" + f + ".ts")
copy(AUDIT, "research/survival-balance/audit.mjs", "audit.mjs")
# Reuse only the fixture factory and equipment helper; no proxy combat driver.
fixture = get(AUDIT, "research/survival-balance/stress.mjs")
(CACHE / "fixture.mjs").write_text(
    "import * as g from './model.mjs';import assert from 'node:assert/strict';\n"
    + fixture[fixture.index("const templates") : fixture.index("function trial")]
)
copy(FRONTIER, "research/frontier/results/trip-summary.csv", "trip-summary.csv")
game = "src/systems/game.ts"
text = (CACHE / game).read_text()
text = text[: text.index("function payBatch")] + text[text.index("function grow") :]
source = get(ECON, game)
a = source.index("export function emergencyRescueStatus")
b = source.index("  if (action.type === 'heal'", a)
text = text.replace(
    "export function perform(state: State, action: Action): Result {", source[a:b]
)
text = (
    "import {collectProduction,collectBatch} from './production';export {previewBatch} from './production';import {rescueQuote} from './emergency';import {restoreResident,careStatus} from './medical';\n"
    + text.replace("payBatch(state", "collectProduction(state")
)
(CACHE / game).write_text(text)
# Only in this composition: feed the native raid conflict and reward paths into #35.
prod = "src/systems/production.ts"
edit(
    prod,
    "const incidents = new Set(s.incidents.map(i => i.roomId))",
    "const incidents = new Set(s.incidents.map(i => i.roomId)); if(s.raid?.phase==='combat') incidents.add(s.raid.roomId)",
)
edit(
    "src/systems/emergency.ts",
    "reason = normalRoute(afterFire, execute, new Map())",
    """const probe = structuredClone(afterFire)
    for(const reward of [...probe.raidRewards]) execute(probe,{type:'claimRaidReward',raidId:reward.raidId})
    reason = normalRoute(probe, execute, new Map())""",
)
edit(
    prod,
    "Math.min(caps.credits - s.resources.credits, pay)",
    "Math.min(caps.credits - s.resources.credits, globalThis.payRule?.(amount,output(room),pay) ?? pay)",
)
edit(
    "src/systems/raids.ts",
    "hp: RAID.enemy.maxHP",
    "hp: RAID.enemy.maxHP + (globalThis.tier ? (state.peakPopulation >= 60 ? 4 : state.peakPopulation >= 32 ? 2 : 0) : 0)",
)
clock = "src/systems/clock.ts"
edit(
    clock,
    "if (!offline) stepRaid(state)",
    "if (!offline) stepRaid(state); globalThis.ecoStep?.(state,reserve,offline);globalThis.raidTick?.(state,offline)",
)
engine = "research/economy/engine.ts"
policy = "research/economy/policy.ts"
edit(engine, "import { FieldTeam } from './future/adapter'", "")
edit(
    engine, "const field = c.future ? new FieldTeam(c.seed) : null", "const field=null"
)
edit(engine, "createGame(2 ** 40 + c.seed)", "globalThis.study.fresh(c)")
edit(
    engine,
    "if (clicks <= 0)",
    "if (!globalThis.study.allow(a,s)) return false; if (clicks <= 0)",
)
edit(
    engine,
    "const result = perform(s, a)",
    "const items=s.items.length,kits=s.medical.kits;const result = perform(s,a); globalThis.study.action(s,a,result,before,items,kits)",
)
edit(
    engine,
    "field?.visit(s, act, second === 0, second ? 30 : 0)",
    "globalThis.study.window(s,act,second)",
)
edit(engine, "field?.held)", "globalThis.study.held(s))")
edit(
    engine, "daily.push(point)", "globalThis.study.day(s,day,ledger); daily.push(point)"
)
edit(engine, "if (batch) {", "if (batch && ROOM_TYPES[batch.kind].resource) {")
s = (CACHE / policy).read_text()
s = (
    s[: s.index("  const ready =")]
    + """  if(globalThis.study.ready(s)) act({type:'collectBatch'},'智能领取')
"""
    + s[s.index("  for (const p of s.residents)") :]
)
(CACHE / policy).write_text(
    s.replace("p.adultAt === null", "p.hp>0 && p.adultAt === null").replace(
        "if (p.stats[ROOM_TYPES[r.kind].trainingStat!] >=",
        "if (!held?.has(p.id) && p.stats[ROOM_TYPES[r.kind].trainingStat!] >=",
    )
)
# Use the previously validated #29 per-advance effective-stat cache, only while enabled.
attrs = "src/systems/attributes.ts"
formula = "return Math.min(RULES.growth.effectiveLimit, person.stats[stat] + gearBonus(state, person, stat))"
edit(
    attrs,
    formula,
    "const memo=globalThis.ecoStats;if(memo){let row=memo.get(person);if(!row){row={};memo.set(person,row)}return row[stat]??=( "
    + formula[7:]
    + " )}"
    + formula,
)
entry = CACHE / "entry.ts"
entry.write_text(
    ";".join(
        "export * from './" + p + "'"
        for p in [
            "src/systems/game",
            "src/systems/raids",
            "src/systems/combat",
            "src/storage/codec",
            "src/storage/save",
            "src/config/balance",
            "src/systems/people",
            "research/economy/engine",
        ]
    )
)
subprocess.run(
    [
        str(ROOT.parents[1] / "node_modules/.bin/esbuild"),
        str(entry),
        "--bundle",
        "--format=esm",
        "--platform=node",
        "--outfile=.cache/model.mjs",
    ],
    check=True,
)
# A second, uninstrumented #34 bundle for differential clock and combat checks.
clean = CACHE / "reference"
with tarfile.open(
    fileobj=io.BytesIO(
        subprocess.check_output(
            ["git", "-C", str(ROOT.parents[1]), "archive", RAID, "src"]
        )
    )
) as t:
    t.extractall(clean, filter="data")
(clean / "entry.ts").write_text(
    "export * from './src/systems/game';export * from './src/systems/raids';export * from './src/storage/codec';"
)
subprocess.run(
    [
        str(ROOT.parents[1] / "node_modules/.bin/esbuild"),
        "entry.ts",
        "--bundle",
        "--format=esm",
        "--platform=node",
        "--outfile=model.mjs",
    ],
    cwd=clean,
    check=True,
)

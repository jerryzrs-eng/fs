"""Materialize only pinned inputs below .cache. Never edit a checkout of the game."""

import json, os, subprocess, tarfile, io
from pathlib import Path

root = Path(__file__).resolve().parent
os.chdir(root)
pins = json.loads(Path("pins.json").read_text())
cache = Path(".cache")
cache.mkdir(exist_ok=True)


def extract(sha, dest, paths):
    data = subprocess.check_output(
        ["git", "-C", str(root.parents[1]), "archive", sha, *paths]
    )
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(dest, filter="data")


def edit(file, old, new):
    s = file.read_text()
    if s.count(old) != 1:
        raise ValueError(f"Adapter drift in {file}: {old}")
    file.write_text(s.replace(old, new))


extract(
    pins["lab"],
    cache / "archive",
    [
        "research/economy/results/runs",
        "research/economy/REPORT.md",
        "research/economy/TABLES.md",
    ],
)
for v, key in [("31", "accepted"), ("32", "candidate")]:
    path = cache / v
    extract(pins[key], path, ["src/core", "src/config", "src/systems", "src/storage"])
    lab = path / "research/economy"
    extract(
        pins["lab"],
        path,
        [
            "research/economy/" + f
            for f in ["policy.ts", "engine.ts", "config.ts", "build.mjs"]
        ],
    )
    # The archived lab supplies its schedule, decision loop, clock probes and memoization.
    en = lab / "engine.ts"
    po = lab / "policy.ts"
    edit(
        en,
        "import { FieldTeam } from './future/adapter'",
        "// Frozen PR25 combat intentionally absent from this adapter.",
    )
    edit(
        en,
        "const field = c.future ? new FieldTeam(c.seed) : null",
        "if(c.future)throw Error('Unsupported future model'); const field=null",
    )
    edit(
        en,
        "if (clicks <= 0) {",
        "if(a.type==='collect' && globalThis.audit?.skipCurrent(s,a))return false; const charge=globalThis.audit?.click(a)??1; if (clicks < charge) {\n globalThis.audit?.blocked(s,a)",
    )
    edit(en, "clicks--", "clicks-=charge; globalThis.audit?.gesture(a,charge)")
    edit(
        en,
        "const result = perform(s, a)",
        "const result = a.type==='course' ? globalThis.audit.course(s,a) : perform(s,a)\n globalThis.audit?.action(s,a,result)",
    )
    edit(en, "if (batch) {", "if (batch && ROOM_TYPES[batch.kind].resource) {")
    edit(
        en,
        "field?.visit(s, act, second === 0, second ? 30 : 0)",
        "globalThis.audit?.window(s,act,second)",
    )
    edit(en, "daily.push(point)", "globalThis.audit?.day(s,day); daily.push(point)")
    edit(
        en,
        "hooks.ecoStep = observed",
        "hooks.ecoStep = (s,r,o)=>{observed(s,r,o);globalThis.audit?.step(s,o)}",
    )
    if v == "32":
        edit(en, "field?.held)", "globalThis.audit?.held?.(s)??field?.held)")
        edit(
            en,
            "advance(s, at, offline)",
            "const gap=(at-s.lastTick)/1000;advance(s, at, offline);if(offline)globalThis.audit?.away(s,gap)",
        )
        edit(
            en,
            "burns: s.incidents.length",
            'burns: s.incidents.filter(i=>i.type==="fire").length',
        )
        edit(
            en,
            "const job =",
            "if(p.hp===0){tally(jobs,'dead');continue} if(spec===ROOM_TYPES.medbay){tally(jobs,'medical');continue} const job =",
        )
        edit(
            en,
            "ledger.fireRoomSeconds += state.incidents.length",
            'const fires=state.incidents.filter(i=>i.type==="fire");ledger.fireRoomSeconds += fires.length',
        )
        edit(en, "for (const f of state.incidents)", "for (const f of fires)")
        edit(
            en,
            "!state.incidents.some((f) => f.roomId === id)",
            "!fires.some((f) => f.roomId === id)",
        )
        edit(
            po,
            "const hasFire = (r: Room) => s.incidents.some((f) => f.roomId === r.id)",
            "const hasFire = (r: Room) => s.incidents.some((f) => f.type==='fire' && f.roomId === r.id)",
        )
        edit(
            po,
            "if (p.stats[ROOM_TYPES[r.kind].trainingStat!] >= RULES.people.statLimit)",
            "if (!held?.has(p.id) && p.stats[ROOM_TYPES[r.kind].trainingStat!] >= RULES.people.statLimit)",
        )
        po.write_text(
            po.read_text().replace(
                "p.adultAt === null", "p.hp > 0 && p.adultAt === null"
            )
        )
    edit(
        po,
        ".sort((a, b) => fullness(a) - fullness(b))",
        ".sort((a,b)=>globalThis.audit?.ux==='layout'?0:fullness(a)-fullness(b))",
    )
    edit(
        po,
        "(!c.skipFull ||",
        "globalThis.audit?.show(s,r,fullness(r))!==false && (!c.skipFull ||",
    )
    game = path / "src/systems/game.ts"
    edit(
        game,
        "const earned = Math.min(caps.credits - state.resources.credits, pay)",
        "const award=globalThis.audit?.payout(state,room,resource,amount,output(room),pay,rushed)??pay\n  const earned = Math.min(caps.credits - state.resources.credits, award)",
    )
    # The #29 observation plugin inserts ecoPay after this line. Use actual adjusted award for lost credits.
    build = lab / "build.mjs"
    text = build.read_text().split("const worker = await build")[0]
    build.write_text(
        text.replace("['engine.ts']", "['entry.ts']").replace(
            "ecoPay?.(pay-earned)", "ecoPay?.(award-earned)"
        )
    )
    extra = ""
    if v == "32":
        combat = path / "src/systems/combat.ts"
        edit(
            combat,
            "if (damage >= target.hp)",
            "globalThis.audit?.hit('resident',Math.min(target.hp,damage),damage,enemy.kind);\n    if (damage >= target.hp)",
        )
        edit(
            combat,
            "enemy.hp = Math.max(0, enemy.hp - rollDamage(state, weapon))",
            "const damage=rollDamage(state, weapon);globalThis.audit?.hit('enemy',Math.min(damage,enemy.hp),damage,enemy.kind);enemy.hp=Math.max(0,enemy.hp-damage)",
        )
        edit(combat, "person.hp = 0", "globalThis.audit?.death(person);person.hp = 0")
        extra = "export * from '../../src/systems/combat';export * from '../../src/systems/medical';"
    (lab / "entry.ts").write_text(
        "export * from './engine';export * from '../../src/systems/game';export * from '../../src/config/balance';export * from '../../src/storage/codec';export {ignite} from '../../src/systems/incidents';export {makeResident} from '../../src/systems/people';export {allocateId} from '../../src/systems/shared';"
        + extra
    )
    subprocess.run(["node", str(build.resolve())], cwd=lab, check=True)

"""Build the pinned #29 decision engine around each actual game revision."""

import io, json, os, subprocess, tarfile
from pathlib import Path

root = Path(__file__).resolve().parent
os.chdir(root)
lab = "8e58b99cc8f5adb77045995afd5aa03ae9c5fde9"
audit = "4b71a0a28dd8fad088a348afbed76cbd792c7230"
base = "cd093c6b48e720bcaaee424a11986732387b10c8"
candidate = "60ed82edb45bb600bcc0ef98036732adc8019e34"


def extract(ref, dest, files):
    data = subprocess.check_output(
        ["git", "-C", str(root.parents[1]), "archive", ref, *files]
    )
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(dest, filter="data")


def replace(p, a, b):
    text = p.read_text()
    assert text.count(a) == 1, (p, a)
    p.write_text(text.replace(a, b))


cache = Path(".cache")
extract(audit, cache, ["research/survival-balance/audit.mjs"])
for mode, ref in [
    ("A", base),
    ("B", "6ac3440e19a55b108477aa126a66e7656f06a4eb"),
    ("C", candidate),
    ("D", candidate),
]:
    dest = cache / mode
    extract(ref, dest, ["src/core", "src/config", "src/systems", "src/storage"])
    extract(
        lab,
        dest,
        [
            "research/economy/" + f
            for f in ("config.ts", "policy.ts", "engine.ts", "build.mjs")
        ],
    )
    labdir = dest / "research/economy"
    en = labdir / "engine.ts"
    po = labdir / "policy.ts"
    if mode == "C":
        replace(
            dest / "src/systems/production.ts",
            "amount > 0 ? Math.min(caps.credits - s.resources.credits, pay) : 0",
            "Math.min(caps.credits - s.resources.credits, pay)",
        )
    replace(
        en, "import { FieldTeam } from './future/adapter'", "// No prototype combat."
    )
    replace(
        en,
        "const field = c.future ? new FieldTeam(c.seed) : null",
        "const field = null",
    )
    replace(
        en,
        "field?.visit(s, act, second === 0, second ? 30 : 0)",
        "globalThis.observer.window(s,act,second)",
    )
    replace(en, "field?.held)", "globalThis.observer.held(s))")
    replace(
        en,
        "const result = perform(s, a)",
        "const beforeKits=s.medical.kits;const result = perform(s,a);globalThis.observer.action(s,a,result,before,beforeKits)",
    )
    replace(
        en, "daily.push(point)", "globalThis.observer.day(s,day); daily.push(point)"
    )
    replace(en, "if (batch) {", "if(batch && ROOM_TYPES[batch.kind].resource){")
    replace(
        po,
        "const hasFire = (r: Room) => s.incidents.some((f) => f.roomId === r.id)",
        "const hasFire=(r:Room)=>s.incidents.some(f=>f.type==='fire'&&f.roomId===r.id)",
    )
    po.write_text(
        po.read_text().replace("p.adultAt === null", "p.hp>0 && p.adultAt === null")
    )
    replace(
        po,
        "if (p.stats[ROOM_TYPES[r.kind].trainingStat!] >= RULES.people.statLimit)",
        "if (!held?.has(p.id) && p.stats[ROOM_TYPES[r.kind].trainingStat!] >= RULES.people.statLimit)",
    )
    if mode in "CD":
        text = po.read_text()
        po.write_text(
            text[: text.index("  const ready =")]
            + """  if(globalThis.observer.batchReady(s))act({type:'collectBatch'},'智能领取')
"""
            + text[text.index("  for (const p of s.residents)") :]
        )
    build = labdir / "build.mjs"
    text = build.read_text().split("const worker = await build")[0]
    start = text.index("      else if (path.endsWith('game.ts'))")
    end = text.index("      else if (path.endsWith('attributes.ts'))")
    build.write_text(
        (text[:start] + text[end:])
        .replace("attributes|game", "attributes")
        .replace("['engine.ts']", "['entry.ts']")
    )
    (labdir / "entry.ts").write_text(
        "export * from './policy';export * from './engine';export * from '../../src/systems/game';export * from '../../src/systems/combat';export * from '../../src/config/balance';export * from '../../src/storage/codec';export {makeResident} from '../../src/systems/people';"
    )
    subprocess.run(["node", "build.mjs"], cwd=labdir, check=True)

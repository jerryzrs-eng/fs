"""Run from the audit directory. Aggregate matched seeds before summarizing differences."""

import csv, gzip, json, statistics
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

out = Path("results")


def read(path):
    with gzip.open(path, "rt") as f:
        return json.load(f)


def compressed(path, data):
    path.write_bytes(gzip.compress(data.encode(), mtime=0))


def csvout(name, rows):
    with (out / name).open("w") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def med(vals):
    return statistics.median(vals) if vals else None


def num(i):
    return "—" if i is None else f"{i:,.1f}".rstrip("0").rstrip(".")


def md(headers, rows):
    return "\n".join(
        [
            "|" + "|".join(headers) + "|",
            "|" + "|".join(["---"] * len(headers)) + "|",
            *[
                "|"
                + "|".join(
                    num(v) if v is None or isinstance(v, (float, int)) else str(v) for v in row
                )
                + "|"
                for row in rows
            ],
        ]
    )


raw = out / "campaign.jsonl.gz"
files = sorted((out / "campaign").glob("*.gz"))
if files:
    assert len(files) == 378, "Incomplete campaign"
    campaigns = [read(f) for f in files]
    compressed(
        raw,
        "\n".join(
            json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in campaigns
        )
        + "\n",
    )
else:
    with gzip.open(raw, "rt") as f:
        campaigns = [json.loads(line) for line in f]
series = []
for x in campaigns:
    assert x["codec"] is True
    for p in x["checkpoints"]:
        d = x["days"][str(p["day"])]
        b = d["batches"]
        ledger = p["ledger"]
        rec = dict(
            v=x["v"],
            mode=x["mode"],
            ux=x["ux"],
            care=x["care"],
            rhythm=x["rhythm"],
            seed=x["seed"],
            day=p["day"],
        )
        rev = ledger["cashIn"]["credits"]
        sp = ledger["spend"]["credits"]
        assert abs(p["stock"]["credits"] - (460 + rev - sp)) < 1e-6
        assert abs(sum(d["receipts"].values()) - rev) < 1e-6
        assert d["starts"] == d["wins"] + d["pending"]
        batches = sum(b.get(k, 0) for k in ["zero", "partial", "whole"])
        rec.update(
            pop=p["pop"],
            living=d["alive"],
            cash=p["stock"]["credits"],
            income=rev,
            spent=sp,
            day1cash=x["daily"][0][2],
            zero=b.get("zero", 0),
            partial=b.get("partial", 0),
            whole=b.get("whole", 0),
            zeroPct=100 * b.get("zero", 0) / max(1, batches),
            highPct=100 * b.get("high", 0) / max(1, batches),
            zeroPay=b.get("zeroPay", 0),
            partialPay=b.get("partialPay", 0),
            wholePay=b.get("wholePay", 0),
            intakeValue=b["intakeValue"],
            zeroShare=100 * b.get("zeroPay", 0) / max(1, rev),
            course=p["costs"].get("course", 0),
            gestures=d["gestures"],
            commands=sum(d["byAction"].values()),
            train=p["counts"].get("claimTraining", 0),
            recruits=p["counts"].get("recruit", 0),
            waterShort=ledger["shortSeconds"]["water"],
            foodShort=ledger["shortSeconds"]["food"],
            powerShort=ledger["shortSeconds"]["power"],
            deaths=d["deaths"],
            revive=p["costs"].get("revive", 0),
            kits=d["kitUse"],
            starts=d["starts"],
            wins=d["wins"],
            open=d["pending"],
            damaged=d.get("residentDamage", 0),
            combat=d["combatSeconds"],
            interrupted=d["productionSeconds"],
            frozenWork=d.get("offlineBlockedWork", 0),
            frozen=d.get("frozenRoomSeconds", 0),
            bayStaffHours=d["clinicWork"] / 3600,
            bayPower=d["clinicPower"],
            bankedKits=d["kits"],
            recoverBatch=d.get("postCombatBatches", 0),
            firstBatchWall=d.get("postCombatBatchSeconds", 0)
            / max(1, d.get("postCombatBatches", 0)),
            gear=p["costs"].get("orderItem", 0),
            clinicIncome=d["receipts"].get("kits", 0),
        )
        series.append(rec)
csvout("campaign.csv", series)


def group(v=31, mode="A", ux="manual", care="none", rhythm="normal", day=90):
    key = (v, mode, ux, care, rhythm, day)
    return sorted(
        (
            r
            for r in series
            if (r["v"], r["mode"], r["ux"], r["care"], r["rhythm"], r["day"]) == key
        ),
        key=lambda r: r["seed"],
    )


def mids(rows, cols):
    return [med([r[k] for r in rows]) for k in cols]


tables = [
    "# 配对实验结果",
    "经营表每行用 6 个共同种子，报告中位数。Δ 为同一登录日历逐种子相减后的中位数。人口含占床的阵亡者，存活数另列。短缺为低于储备线的结算秒。驻防截面每行用 32 个战斗种子，时长与伤害报告均值。",
]
paired = []
for v, m, u, c in sorted({(x["v"], x["mode"], x["ux"], x["care"]) for x in series}):
    for rhythm in ["low", "normal", "high"]:
        for day in [7, 30, 90]:
            vs = group(v, m, u, c, rhythm, day)
            comparisons = {"31/A/manual/none": group(31, rhythm=rhythm, day=day)}
            if v == 32:
                comparisons["32/A/manual/" + c] = group(
                    32, "A", "manual", c, rhythm, day
                )
                if u != "manual":
                    comparisons["32/A/" + u + "/" + c] = group(
                        32, "A", u, c, rhythm, day
                    )
            for label, ref in comparisons.items():
                for a, b in zip(ref, vs, strict=True):
                    assert a["seed"] == b["seed"]
                    row = {
                        k: b[k]
                        for k in ["v", "mode", "ux", "care", "rhythm", "seed", "day"]
                    }
                    row["comparator"] = label
                    for col in [
                        "cash",
                        "income",
                        "living",
                        "gestures",
                        "train",
                        "waterShort",
                        "foodShort",
                        "powerShort",
                        "spent",
                    ]:
                        row["delta_" + col] = b[col] - a[col]
                    paired.append(row)
csvout("paired.csv", paired)
for rhythm in ["low", "normal", "high"]:
    rows = []
    for mode in "ABCDEF":
        r = group(mode=mode, rhythm=rhythm)
        a = group(rhythm=rhythm)
        rows.append(
            [
                mode,
                *mids(r, ["day1cash"]),
                *mids(group(mode=mode, rhythm=rhythm, day=7), ["living"]),
                *mids(
                    r, ["living", "cash", "income", "zeroPay", "course", "powerShort"]
                ),
                med([b["cash"] - x["cash"] for b, x in zip(r, a)]),
            ]
        )
    tables += [
        "## 发券与支出 · " + rhythm,
        md(
            [
                "方案",
                "首日余额",
                "7天存活",
                "90天存活",
                "90天余额",
                "总收入",
                "零入库券",
                "进修支出",
                "缺电秒",
                "Δ余额",
            ],
            rows,
        ),
    ]
rows = []
for rhythm in ["low", "normal", "high"]:
    for u in ["layout", "manual", "all", "hint", "select", "train", "manage"]:
        r = group(ux=u, rhythm=rhythm)
        rows.append(
            [
                rhythm,
                u,
                *mids(
                    r,
                    [
                        "gestures",
                        "commands",
                        "living",
                        "train",
                        "cash",
                        "zeroPct",
                        "waterShort",
                        "powerShort",
                    ],
                ),
            ]
        )
tables += [
    "## 收取与批量管理",
    md(
        [
            "活跃",
            "界面策略",
            "手势",
            "模型命令",
            "存活",
            "训练领取",
            "余额",
            "零入库%",
            "缺水秒",
            "缺电秒",
        ],
        rows,
    ),
]
rows = []
for rhythm in ["low", "normal", "high"]:
    for v, c, m, u in [
        (31, "none", "A", "manual"),
        (32, "none", "A", "manual"),
        (32, "care", "A", "manual"),
        (32, "armed", "A", "manual"),
        (32, "armed", "B", "manual"),
        (32, "armed", "C", "manual"),
        (32, "armed", "A", "all"),
        (32, "armed", "C", "all"),
        (32, "armed", "A", "select"),
        (32, "armed", "C", "select"),
    ]:
        r = group(v, m, u, c, rhythm)
        trend = [
            num(med([b["living"] for b in group(v, m, u, c, rhythm, day)]))
            for day in [7, 30, 90]
        ]
        rows.append(
            [
                rhythm,
                f"{v}/{c}/{m}/{u}",
                " / ".join(trend),
                *mids(
                    r,
                    [
                        "starts",
                        "open",
                        "deaths",
                        "revive",
                        "kits",
                        "bayStaffHours",
                        "bayPower",
                        "interrupted",
                        "frozenWork",
                        "income",
                        "cash",
                    ],
                ),
            ]
        )
tables += [
    "## 战斗与经营",
    md(
        [
            "节奏",
            "分组",
            "7 / 30 / 90天存活",
            "入侵",
            "未清",
            "阵亡",
            "复活券",
            "用药",
            "医疗人时",
            "医室耗电",
            "生产房交战秒",
            "离线额外受阻工作秒",
            "总收入",
            "余额",
        ],
        rows,
    ),
]
# Actual archived command timestamps are quantized. Provide two explicit time proxies.
hist = defaultdict(Counter)
for f in sorted(Path(".cache/archive/research/economy/results/runs").glob("*.json.gz")):
    if not f.name.startswith(("base_", "replicate_normal_")):
        continue
    x = read(f)
    for elapsed, action, ok, reason in x["actions"]:
        hist[(x["name"], action["type"])]["count"] += 1
        hist[(x["name"], action["type"])]["failed"] += int(not ok)
weights = {
    "assign": 3,
    "build": 4,
    "upgrade": 3,
    "orderItem": 3,
    "equipItem": 3,
    "startPair": 3,
    "giveBirth": 2,
    "unequipItem": 2,
}
hx = []
for (name, key), cnt in sorted(hist.items()):
    count = cnt["count"]
    tot = sum(c["count"] for (n, k), c in hist.items() if n == name)
    weighted = sum(
        c["count"] * weights.get(k, 1) for (n, k), c in hist.items() if n == name
    )
    hx.append(
        dict(
            group=name,
            action=key,
            count=count,
            failed=cnt["failed"],
            pct=100 * count / tot,
            weightedTimePct=100 * count * weights.get(key, 1) / weighted,
        )
    )
csvout("historical-actions.csv", hx)
bands = []
delays = []
for x in campaigns:
    d = x["days"]["90"]
    for k, value in d["bands"].items():
        bands.append(
            dict(
                v=x["v"],
                mode=x["mode"],
                ux=x["ux"],
                care=x["care"],
                rhythm=x["rhythm"],
                seed=x["seed"],
                metric=k,
                value=value,
            )
        )
    for k in ["build", "upgrade", "recruit", "claimTraining"]:
        delays.append(
            dict(
                v=x["v"],
                mode=x["mode"],
                ux=x["ux"],
                care=x["care"],
                rhythm=x["rhythm"],
                seed=x["seed"],
                action=k,
                denied=d["blocked"].get(k, 0),
                completedAfterWait=d["delays"].get(k + "/completed", 0),
                totalWaitSeconds=d["delays"].get(k + "/seconds", 0),
                unresolved=d["pendingDelays"].get(k, 0),
            )
        )
csvout("delays.csv", delays)
compressed(
    out / "population-bands.jsonl.gz",
    "\n".join(json.dumps(r, ensure_ascii=False) for r in bands) + "\n",
)
stress = read(out / "stress.json.gz")


def summarize(rows):
    wins = [x for x in rows if x["complete"]]
    return dict(
        n=len(rows),
        winPct=100 * len(wins) / len(rows),
        winMeanFight=statistics.mean(x["fight"] for x in wins) if wins else None,
        restrictedMeanBlocked=statistics.mean(x["blocked"] for x in rows),
        meanDealt=statistics.mean(x["enemyDamage"] for x in rows),
        meanTaken=statistics.mean(x["residentDamage"] for x in rows),
        deaths=sum(x["deaths"] for x in rows) / len(rows),
        kits=sum(x["kits"] for x in rows) / len(rows),
        reviveCost=sum(x["reviveCost"] for x in rows) / len(rows),
        recovery80Pct=100 * sum(x["recovery"] is not None for x in rows) / len(rows),
        recoverySec=med([x["recovery"] for x in rows if x["recovery"] is not None]),
    )


strata = defaultdict(list)
axes = [
    "suite",
    "n",
    "weapon",
    "support",
    "strong",
    "statsOnly",
    "outfit",
    "clinic",
    "stock",
    "count",
    "kind",
    "waves",
]
for x in stress:
    strata[tuple(x.get(k, False) for k in axes)].append(x)
stressrows = [
    {
        **dict(zip(axes, key)),
        **{"samples": len(rows)},
        **{k: v for k, v in summarize(rows).items() if k != "n"},
    }
    for key, rows in strata.items()
]
csvout("stress.csv", stressrows)
rows = []
for x in stressrows:
    if x["n"] in [6, 96] and x["support"] in [-1, 30] and x["suite"] == "guard":
        rows.append(
            [
                x[k]
                for k in [
                    "n",
                    "weapon",
                    "support",
                    "winPct",
                    "winMeanFight",
                    "restrictedMeanBlocked",
                    "meanTaken",
                    "deaths",
                    "recovery80Pct",
                ]
            ]
        )
tables += [
    "## 驻防截面",
    md(
        [
            "人口",
            "武器",
            "增援秒（−1 无）",
            "120秒胜率%",
            "胜场均秒",
            "全部受阻均秒",
            "实受伤害",
            "均阵亡",
            "恢复至80%比例",
        ],
        rows,
    ),
]
(out.parent / "TABLES.md").write_text("\n\n".join(tables) + "\n")
fig, ax = plt.subplots(1, 3, figsize=(12, 4), layout="constrained")
for m in "ABCDEF":
    subset = [
        x
        for x in campaigns
        if x["rhythm"] == "normal"
        and x["v"] == 31
        and x["ux"] == "manual"
        and x["mode"] == m
    ]
    ax[0].plot(
        range(1, 91),
        [med([x["daily"][i][2] for x in subset]) / 1000 for i in range(90)],
        label=m,
    )
ax[0].set(xlabel="Day", ylabel="Credits (thousands)", title="Six paired economy rules")
ax[0].legend(ncol=2, fontsize=8)
for care in ["none", "care", "armed"]:
    subset = [group(32, care=care, day=d) for d in [7, 30, 90]]
    ax[1].plot(
        [7, 30, 90],
        [med([x["living"] for x in sub]) for sub in subset],
        marker="o",
        label=care,
    )
ax[1].set(xlabel="Day", ylabel="Living residents", title="Candidate survival policies")
ax[1].legend()
for weapon in ["none", "signalPistol", "arcCarbine", "beaconCaster"]:
    points = [
        r
        for r in stressrows
        if r["suite"] == "guard" and r["weapon"] == weapon and r["support"] == -1
    ]
    ax[2].plot(
        [r["n"] for r in points],
        [r["meanTaken"] for r in points],
        marker=".",
        label=weapon,
    )
ax[2].set(
    xlabel="Peak population",
    ylabel="HP lost per encounter",
    title="One guard, no reinforcement",
)
ax[2].legend(fontsize=8)
fig.savefig(out / "comparisons.png", dpi=155)
plt.close(fig)

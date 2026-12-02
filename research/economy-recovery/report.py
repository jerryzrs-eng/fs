"""Tabulate matched campaigns. All amounts are cumulative actual ledger values."""

import csv, gzip, json, statistics as st
from pathlib import Path

out = Path("results")
rows = json.load(gzip.open(out / "paired.json.gz"))
index = {(r["mode"], r["rhythm"], r["seed"], r["day"]): r for r in rows}
assert len(index) == 360


def write(name, values):
    with (out / name).open("w") as f:
        w = csv.DictWriter(f, fieldnames=values[0], lineterminator="\n")
        w.writeheader()
        w.writerows(values)


def fmt(n):
    return f"{n:,.1f}".rstrip("0").rstrip(".")


table = [
    "# 正式 Action 经营回归",
    "每行 6 个匹配种子的中位数。人数为存活数；收支与操作为开局以来累计，短缺按低于储备线的真实结算秒。",
    "|节奏|方案|存活人口 1 / 7 / 30 / 90 天|期末券|总收入|总支出|零入库批次 %|操作|训练领取|装备数|期末药|阵亡 / 复活 / 救援|",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
]
pairs = []
for r in rows:
    a = index["A", r["rhythm"], r["seed"], r["day"]]
    if r["mode"] in "CE":
        d = index["D", r["rhythm"], r["seed"], r["day"]]
        if not r["strandedWindows"]:
            assert all(v == d[k] for k, v in r.items() if k != "mode")
    p = {k: r[k] for k in ["mode", "rhythm", "seed", "day"]}
    for k in [
        "pop",
        "living",
        "credits",
        "income",
        "spent",
        "productivePay",
        "zero",
        "tinyPay",
        "actions",
        "training",
        "owned",
        "kits",
        "deaths",
        "revives",
        "rescues",
    ]:
        p[k] = r[k]
        p["delta_" + k] = r[k] - a[k]
    for k in ["power", "food", "water"]:
        p["short_" + k] = r["short"][k]
    pairs.append(p)
for rhythm in ["low", "normal", "high"]:
    for m in "ABCDE":
        group = [r for r in rows if r["mode"] == m and r["rhythm"] == rhythm]
        last = [r for r in group if r["day"] == 90]
        median = lambda k: fmt(st.median(r[k] for r in last))
        growth = " / ".join(
            fmt(st.median(r["living"] for r in group if r["day"] == d))
            for d in [1, 7, 30, 90]
        )
        vals = [
            rhythm,
            m,
            growth,
            *map(median, ["credits", "income", "spent"]),
            fmt(st.median(100 * r["zero"] / r["batches"] for r in last)),
            *map(median, ["actions", "training", "owned", "kits"]),
            " / ".join(map(median, ["deaths", "revives", "rescues"])),
        ]
        table.append("|" + "|".join(vals) + "|")
Path("TABLES.md").write_text(
    "\n\n".join(table[:2]) + "\n\n" + "\n".join(table[2:]) + "\n"
)
write("pairs.csv", pairs)

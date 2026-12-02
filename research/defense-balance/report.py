"""Regenerate the tables from event streams, including unfinished raids in denominators."""

import json, gzip, csv, statistics as st
from pathlib import Path
from collections import Counter
from itertools import groupby

out = Path("results")


def read(name):
    return json.loads(
        (
            gzip.open(out / name).read()
            if name.endswith(".gz")
            else (out / name).read_bytes()
        )
    )


A = read("campaigns.json.gz")
S = read("stress.json.gz")


def select(**changes):
    c = dict(
        n=18,
        rhythm="normal",
        level=1,
        guards=2,
        weapon="signalPistol",
        kits=4,
        delay=30,
        tier=False,
        mode="A",
    )
    c.update(changes)
    r = [x for x in A if x["c"] == c]
    assert len(r) == 3, c
    return sorted(r, key=lambda v: v["seed"])


def pts(xs, day=90):
    return [next(p for p in r["points"] if p["day"] == day) for r in xs]


def mean(rows, key):
    return sum(r[key] for r in rows) / len(rows)


def f(x):
    return f"{x:,.2f}".rstrip("0").rstrip(".")


def fmt(*values):
    return [f(v) for v in values]


lines = ["# 自然经营与独立压力实验"]


def head(title):
    lines.extend(["", "## " + title, ""])


def table(headers, rows):
    lines.append("| " + " | ".join(headers.split("/")) + " |")
    lines.append("|" + "---|" * len(headers.split("/")))
    lines.extend("| " + " | ".join(str(v) for v in r) + " |" for r in rows)
    lines.append("")


def events(xs):
    return [e for r in xs for e in r["raids"]]


head("自然来袭 · 固定人口、一级门、两名普通武器守卫")
lines.append(
    "每格三个种子。前三列为每局到该日启动的平均波数。胜/逃/未结束、外袭死亡为三局累计；开局保护和每次冷却都计入在线小时。医疗为全部事故的实际用药。\n"
)
rows = []
for n in [10, 18, 32, 60, 96]:
    for rhythm in ["low", "normal", "high"]:
        xs = select(n=n, rhythm=rhythm)
        p = pts(xs)
        e = events(xs)
        oc = Counter(i.get("outcome", "pending") for i in e)
        rows.append(
            [
                n,
                rhythm,
                *[f(mean(pts(xs, d), "starts")) for d in [7, 30, 90]],
                f(len(e) * 3600 / sum(i["online"] for i in p)),
                f"{oc['repelled']}/{oc['escaped']}/{oc['pending']}",
                sum(i.get("deaths", 0) for i in e),
                *fmt(
                    mean(p, "used"),
                    mean(p, "awards"),
                    100 * sum(x["awards"] for x in p) / sum(x["income"] for x in p),
                ),
            ]
        )
table(
    "人口/出勤/7天/30天/90天/波每在线小时/胜·逃·在途/外袭阵亡/90日用药/战果券/占总收入%",
    rows,
)
head("入口等级和常备人数 · 普通出勤")
rows = []
for n in [10, 96]:
    for level, guards in [(1, 0), (1, 2), (2, 2), (2, 4), (3, 2), (3, 4), (3, 6)]:
        xs = select(n=n, level=level, guards=guards)
        p = pts(xs)
        es = events(xs)
        rows.append(
            [
                n,
                level,
                guards,
                *fmt(
                    mean(p, "guardSeconds") / mean(p, "online"),
                    mean(p, "upgradeSpend"),
                    mean(p, "productionPay"),
                    mean(p, "reviveCost"),
                    mean(p, "used"),
                    100 * sum(e["visited"] > 1 for e in es) / len(es),
                    sum(e.get("deaths", 0) for e in es),
                ),
            ]
        )
table("人口/等级/常备/实际平均在岗/升级券/生产券/复活券/总用药/进内室%/外袭阵亡", rows)
head("无外袭反事实 · 普通出勤")
lines.append(
    "每列为同种子有外袭减关闭自然触发的 90 天差值均值。随机流、内部事故和控制器后续决策会分叉，差值反映整条轨迹的改变。\n"
)
rows = []
for n in [10, 96]:
    for guards, delay in [(0, 10000), (2, 30)]:
        p = pts(select(n=n, guards=guards, delay=delay))
        q = pts(select(n=n, guards=guards, delay=delay, peace=True))
        rows.append(
            [
                n,
                guards,
                *[
                    f(st.mean(a[k] - b[k] for a, b in zip(p, q)))
                    for k in [
                        "awards",
                        "productionPay",
                        "used",
                        "reviveCost",
                        "actions",
                        "spent",
                    ]
                ],
            ]
        )
table("人口/常备/战果券差/生产券差/用药差/复活券差/操作差/总支出差", rows)
head("温和分档候选")
rows = []
for n in [10, 32, 60, 96]:
    for tier in [False, True]:
        xs = select(n=n, tier=tier)
        p = pts(xs)
        es = events(xs)
        rows.append(
            [
                n,
                "分档" if tier else "固定",
                *fmt(
                    len(es),
                    100 * sum(e.get("outcome") == "repelled" for e in es) / len(es),
                    st.mean(e["end"] - e["online"] for e in es if e["end"]),
                    mean(p, "used"),
                    sum(e.get("deaths", 0) for e in es),
                ),
            ]
        )
table("人口/敌人HP方案/波数/击退占启动%/解决在线秒/90日总用药/外袭阵亡", rows)
head("真实新档经营 · 小额入库")
rows = []
for rhythm in ["low", "normal", "high"]:
    for mode in "ABCDE":
        xs = select(n=6, rhythm=rhythm, mode=mode)
        p = pts(xs)
        early = pts(xs, 7)
        rows.append(
            [
                rhythm,
                mode,
                *fmt(
                    mean(pts(xs, 1), "living"),
                    mean(early, "living"),
                    mean(early, "income"),
                    mean(p, "living"),
                    mean(p, "income"),
                    mean(p, "spent"),
                    mean(p, "tinyPay"),
                    mean(p, "awards"),
                    mean(p, "reviveCost"),
                ),
            ]
        )
table(
    "出勤/方案/第1日存活/第7日存活/第7日总收入/第90日存活/总收入/总支出/不足1入库券/战果券/复活券",
    rows,
)
head("两座电站错峰 · 第二座电站两小时合计")
edge = read("edge.json")
rows = []
for mode in "ABCDE":
    for delay in [0, 1]:
        v = [x for x in edge if x["mode"] == mode and x["delay"] == delay]
        rows.append(
            [
                mode,
                delay,
                *fmt(
                    sum(x["credits"] for x in v) / 3,
                    sum(x["credits"] for x in v if x["amount"] < 1) / 3,
                    sum(0 < x["amount"] < 1 for x in v) / 3,
                ),
            ]
        )
table("奖励/错开秒/60批平均总券/不足1入库贡献券/不足1的批数", rows)
head("故障注入 · 三次强制满编外袭")
rows = []
for _, seq in groupby(S, key=lambda x: x["c"]):
    group = list(seq)
    c = group[0]["c"]
    ws = [w for x in group for w in x["waves"]]
    wins = [
        sum(w["outcome"] == "repelled" for w in ws if w["wave"] == i) for i in [1, 2, 3]
    ]
    rows.append(
        [
            c["n"],
            c["level"],
            c["guards"],
            c["hp"],
            c["kits"],
            int(c["clinic"]),
            c["weapon"],
            c["delay"],
            c["rest"],
            int(c["overlap"]),
            c["count"],
            "/".join(map(str, wins)),
            sum(w["allPostedLost"] for w in ws),
            sum(w["deaths"] for w in ws),
            sum(len(w["route"]) > 1 for w in ws),
            sum(w["used"] + w["recoveryKits"] for w in ws),
        ]
    )
table(
    "人口/级/守/六名武装初始HP/药/医务室/武器/反应秒/间歇秒/并发/敌数/各波击退数（各16）/当波驻守全灭/外袭阵亡/入内室波数/含间歇用药",
    rows,
)
head("探索派遣 · 本土实际机会成本")
ex = read("exploration.json")
rows = []
for x in ex["exposure"]:
    if x["role"] == "worker" and x["n"] == 10:
        rows.append(
            [x["minutes"], x["interval"], *fmt(x["lostCredits"], x["lostPower"])]
        )
table("去程分钟/收取间隔分钟/离岗期间少收券/少收电", rows)
Path("TABLES.md").write_text("\n".join(lines).rstrip() + "\n")
# Flatten all scenario checkpoints for downstream analysis. Each pair keeps its seed.
flat = [
    {
        **r["c"],
        "peace": r["c"].get("peace", False),
        "seed": r["seed"],
        **{k: v for k, v in p.items() if not isinstance(v, dict)},
        **{"stock_" + k: v for k, v in p["stock"].items()},
        **{"short_" + k: v for k, v in p["short"].items()},
        **{"received_" + k: v for k, v in p["received"].items()},
    }
    for r in A
    for p in r["points"]
]
with (out / "checkpoints.csv").open("w") as fp:
    w = csv.DictWriter(fp, fieldnames=list(flat[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(flat)
print(len(A), len(flat), sum(len(x["raids"]) for x in A), len(S) * 3)
details = []
for n in [6, 10, 18, 32, 60, 96]:
    for rhythm in ["low", "normal", "high"]:
        xs = select(n=n, rhythm=rhythm)
        e = events(xs)
        gaps = [
            b["online"] - a["end"]
            for r in xs
            for a, b in zip(r["raids"], r["raids"][1:])
            if a["end"]
        ]
        details.append(
            [
                n,
                rhythm,
                *fmt(
                    st.median(r["raids"][0]["wall"] / 864e5 for r in xs),
                    min(gaps),
                    st.median(gaps),
                    sum(0 < h < 80 for z in e for h in z["hp"]),
                    sum(len(z["hp"]) for z in e),
                    sum(z["overlap"] for z in e),
                    sum(z["deaths"] for z in e if z["end"]),
                ),
            ]
        )
head("保护、两波间隔与交战前状态")
lines.append(
    "间隔取上一波解决至下一波预警的已结算前台秒。HP<80 为绝对生命，升级后生命上限可能超过 100。并发为外袭活动期间任一时刻同时存在内部事故。\n"
)
table(
    "初始人口/出勤/首次预警墙钟天数中位/最短间隔秒/间隔中位秒/低于80HP人次/岗上总人次/并发波次/外袭死亡",
    details,
)
Path("TABLES.md").write_text("\n".join(lines).rstrip() + "\n")
head("单独改变反应窗口 · 双敌、两名守卫、各 10 HP、两包药")
timing = read("timing.json")
t = []
for level in [1, 2, 3]:
    for delay in [0, 45, 55, 10000]:
        rows = [r for r in timing if r["level"] == level and r["react"] == delay]
        t.append(
            [
                level,
                delay,
                rows[0]["breach"],
                sum(x["win"] for x in rows),
                sum(x["loss"] for x in rows),
                sum(x["kits"] for x in rows),
            ]
        )
table("级/一次医疗反应秒/破门秒/击退（32局）/两名守卫总死亡/消耗包数", t)
Path("TABLES.md").write_text("\n".join(lines).rstrip() + "\n")

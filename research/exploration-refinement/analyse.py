"""Recompute tables from actual per-dispatch and per-campaign records."""
import csv
import gzip
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parent
data = root / "results"

def rows(name):
    with gzip.open(data / (name + ".jsonl.gz"), "rt") as stream:
        return [json.loads(line) for line in stream]

def grouped(values, keys):
    groups = defaultdict(list)
    for row in values:
        groups[tuple(row.get(k) for k in keys)].append(row)
    return groups

def avg(group, key):
    return mean(row[key] for row in group)

def write_table(name, values):
    with (data / (name + ".csv")).open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(values[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows({k: round(v, 5) if isinstance(v, float) else v for k, v in r.items()} for r in values)

def wilson(p, n):
    z = 1.96
    center = p + z*z/(2*n)
    half = z*math.sqrt(p*(1-p)/n + z*z/(4*n*n))
    return ((center-half)/(1+z*z/n), (center+half)/(1+z*z/n))

trips = []
for arm in ("baseline", "candidate", "candidate-rarity"):
    sample = rows(arm + "-trips")
    for (label,), g in grouped(sample, ["scenario"]).items():
        assert all(r["outbound"] <= r["limit"]*3600000+120000 and 0 < r["returnMs"] <= 14400000 for r in g)
        assert all(r["cash"] <= 8 and r["items"] == r["banked"]+r["unclaimed"] for r in g)
        survival = avg(g, "alive")
        lo, hi = wilson(survival, len(g))
        metrics = "fights events finalHP medUsed gross cash fee revive common rare legendary items banked unclaimed catalogCeiling".split()
        sites = Counter()
        for r in g:
            sites.update(r["sites"])
        trips.append(dict(arm=arm, scenario=label, n=len(g), survival=survival, death=1-survival,
                          lo95=lo, hi95=hi, returnHP_alive=mean(r["finalHP"] for r in g if r["alive"]),
                          outboundMin=avg(g,"outbound")/60000, returnMin=avg(g,"returnMs")/60000,
                          **{k: avg(g,k) for k in metrics},
                          fieldNet=avg(g,"cash")-avg(g,"fee")-avg(g,"revive"),
                          sites=json.dumps(sites,ensure_ascii=False)))
write_table("trip-summary", trips)

recall = []
for keys, g in grouped(rows("recall"),["role","profile","interval","mode"]).items():
    names = "gross fees kits revive revivalLiability net banked catalog offPostMinutes lost_production lost_power lost_food lost_water".split()
    row=dict(zip(["role","profile","interval","mode"],keys),n=len(g),survival=1-avg(g,"died"),**{k:avg(g,k) for k in names})
    row["netAfterMedicine"] = row["net"] - row["kits"]*(4 if row["interval"]==30 else 0)
    recall.append(row)
write_table("recall-summary",recall)

history = [r for tag in ("0","1","rotation") for r in rows("campaign-"+tag)]
keycols = ["n","role","rhythm","clinic","kitPolicy","underpowered","rotation","seed","day"]
controls = {tuple(r.get(c) for c in keycols):r for r in history if r["mode"]=="none"}
for r in history:
    control = controls[tuple(r.get(c) for c in keycols)]
    r["lostProduction"] = control["prod"]-r["prod"]
    r["deltaCash"] = r["cash"]-control["cash"]
    r["deltaOrderSpend"] = control["orderCash"]-r["orderCash"]
    r["fieldNet"] = r["gross"]-r["fees"]-r["fieldRevive"]-r["lostProduction"]
    r["deltaOtherRevive"] = (r["revive"]-r["fieldRevive"])-control["revive"]
    assert abs(r["deltaCash"]-(r["fieldNet"]+r["deltaOrderSpend"]+r["raidCash"]-control["raidCash"]-r["deltaOtherRevive"]))<1e-6
metrics = """starts alive cash prod gross fees fieldRevive revive fieldKits medical medMade loot orders orderCash
             usedLootValue allGear stored pending blocked lostProduction fieldNet deltaOrderSpend deltaCash
             food water power visits shortVisits deficitPowerVisits""".split()
keys = [k for k in keycols if k!="seed"] + ["mode"]
campaign=[]
for combo,g in grouped(history,keys).items():
    assert len(g)==6
    campaign.append(dict(zip(keys,combo),seeds=len(g),**{k:avg(g,k) for k in metrics}))
write_table("campaign-summary",campaign)
print(len(trips),"trip contrasts;",len(recall),"recall scenarios;",len(history),"campaign checkpoints")

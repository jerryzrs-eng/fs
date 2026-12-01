"""Regenerate tables and figures from this directory, using Python 3 and matplotlib."""
import csv
import gzip
import json
import math
from pathlib import Path
from statistics import median, mean
from collections import defaultdict
import matplotlib
matplotlib.use("Agg")
from matplotlib import pyplot as plt

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"
groups = defaultdict(list)
for f in sorted((OUT / "runs").glob("*.json.gz")):
    with gzip.open(f, "rt") as stream:
        r = json.load(stream)
    r.pop("actions")
    r.pop("events")
    groups[r["group"],r["name"]].append(r)

def checkpoint(run, day):
    return next(p for p in run["checkpoints"] if p["day"] == day)

def tab(name, headers, rows):
    with (OUT / name).open("w",newline="") as f:
        w = csv.writer(f,lineterminator="\n")
        w.writerow(headers)
        w.writerows(rows)

def grid(header,rows):
    return "\n".join("|"+"|".join(map(str,row))+"|" for row in [header,["---"]*len(header),*rows])

def med(data):
    return f"{median(data):,.1f}" if data else "—"

def label(group, data):
    return groups[group,data]

def normal():
    return label("base","normal") + label("replicate","normal")

def wilson(k,n):
    z=1.96; v=k/n; den=1+z*z/n
    center=(v+z*z/(2*n))/den
    half=z*math.sqrt(v*(1-v)/n+z*z/(4*n*n))/den
    return f"{max(0,center-half):.0%}–{min(1,center+half):.0%}"

def build():
    checkpoints=[];milestones=[];perday=[]
    for (group,name),runs in groups.items():
        for r in runs:
            c=r["c"]
            for p in r["checkpoints"]:
                l=p["ledger"]
                checkpoints.append([group,name,c["seed"],p["day"],p["pop"],p["peak"],p["beds"],*[round(p["stock"][k],3) for k in ["food","water","power","credits"]],l["cashIn"]["credits"],l["spend"]["credits"],l["overflow"]["credits"],l["shortSeconds"]["food"],l["shortSeconds"]["water"],l["shortSeconds"]["power"],l["fires"],l["fireCleared"],l["visits"],l["online"],l["chargedAway"],p["holders"],p["owned"],p["counts"].get("claimTraining",0)])
            for endpoint in [10,18,32,60,96]:
                milestones.append([group,name,c["seed"],endpoint,r["milestones"].get(str(endpoint),""),c["days"]])
        for i in range(len(runs[0]["daily"])):
            ps=[r["daily"][i] for r in runs]
            perday.append([group,name,i+1,len(ps),median(p["pop"] for p in ps),*[round(median(p["stock"][k] for p in ps),2) for k in ["food","water","power","credits"]]])
    tab("checkpoints.csv","group name seed day pop peak beds food water power credits income spent lostCredits foodShortSec waterShortSec powerShortSec fires cleared visits foregroundSec chargedAwaySec holders items claims".split(),checkpoints)
    tab("milestones.csv",["group","name","seed","pop","firstArrivalSec","censorDay"],milestones)
    tab("trajectories.csv","group name day n population food water power credits".split(),perday)
    base={r["c"]["seed"]:checkpoint(r,30) for r in label("base","normal")}
    paired=[];sens=[]
    for (group,name),runs in groups.items():
        if group!="sensitivity":continue
        parts=[]
        for r in runs:
            seed=r["c"]["seed"];p=checkpoint(r,30);b=base[seed]
            d=[p["pop"]-b["pop"],p["stock"]["credits"]-b["stock"]["credits"],p["ledger"]["fires"]-b["ledger"]["fires"],p["counts"].get("claimTraining",0)-b["counts"].get("claimTraining",0)]
            paired.append([name,seed,*d]);parts.append(d)
        sens.append([name,*[median(k) for k in zip(*parts)],min(v[0] for v in parts),max(v[0] for v in parts)])
    tab("sensitivity-pairs.csv","case seed deltaPop deltaCredits deltaFires deltaClaims".split(),paired)
    tab("sensitivity-summary.csv","case medianPop medianCredits medianFires medianClaims minPop maxPop".split(),sens)
    fig,axes=plt.subplots(1,2,figsize=(11,4),layout="constrained")
    for name in ["low","normal","high","expansion","training"]:
        rr=normal() if name=="normal" else label("base",name)
        xs=range(1,91)
        for ax,field in zip(axes,["pop","credits"]):
            ys=[[r["daily"][i]["pop"] if field=="pop" else r["daily"][i]["stock"]["credits"] for r in rr] for i in range(90)]
            line,=ax.plot(xs,[median(y) for y in ys],label=name)
            if name=="normal":ax.fill_between(xs,[min(y) for y in ys],[max(y) for y in ys],alpha=.12,color=line.get_color())
    for ax,title in zip(axes,["Population","Construction vouchers"]):
        ax.set(xlabel="Calendar day",title=title);ax.grid(alpha=.2)
    axes[0].legend();fig.savefig(OUT/"growth.png",dpi=150);plt.close(fig)
    fig,ax=plt.subplots(figsize=(8,5),layout="constrained")
    keys=sorted({v[0].split("-")[0] for v in sens})
    for j,(f,color) in enumerate([("0.75","#2d785f"),("1.25","#ac582f")]):
        vals=[next(v[2] for v in sens if v[0]==k+"-"+f) for k in keys]
        ax.barh([i+(j-.5)*.36 for i in range(len(keys))],vals,height=.34,label=f+" x",color=color)
    ax.set_yticks(range(len(keys)),keys);ax.axvline(0,color="#333",lw=.6);ax.legend();ax.set(xlabel="Median paired change in day-30 vouchers",title="One factor at a time · 4 seeds");fig.savefig(OUT/"sensitivity.png",dpi=150);plt.close(fig)
    full=normal()
    sections=["# 实验结果表","以下为每组种子中位数。配对差先按相同种子相减，再取中位数。短缺只计正式模型扣费的秒数。各组完整范围及逐种子结果见 CSV 与压缩 JSON。"]
    rows=[]
    for n in [10,18,32,60,96]:
        times=[r["milestones"][str(n)]/86400 for r in full if str(n) in r["milestones"]]
        rows.append([n,f"{len(times)} / {len(full)}",wilson(len(times),len(full)),(f"{median(times):.2f}" if times else "—"),f"{min(times):.2f}–{max(times):.2f}" if times else "—"])
    sections+=["## 普通节奏首次到达",grid(["人口","90 天内到达","到达率 Wilson 95%","到达者中位天数","到达者范围 / 天"],rows)]
    rows=[]
    for name in ["low","normal","high","expansion","safety","training","equipment","low-safe"]:
        rr=full if name=="normal" else label("base",name)
        last=[checkpoint(r,90) for r in rr]
        rows.append([name,len(rr),*[med([checkpoint(r,d)["pop"] for r in rr]) for d in [1,7,14,30,90]],med([p["stock"]["credits"] for p in last]),med([p["ledger"]["fires"] for p in last])])
    sections+=["## 原版经营曲线",grid(["策略","种子","1 天人口","7 天","14 天","30 天","90 天","90 天券","90 天累计火情"],rows),"![人口与券的轨迹，普通组阴影为种子范围](results/growth.png)"]
    sections+=["## 单参数敏感性",grid(["倍率","30 天 Δ人口","Δ建设券","Δ火情","Δ训练领取","Δ人口范围"],[[name,med([pop]),med([cash]),med([fires]),med([claims]),f"{low}…{high}"] for name,pop,cash,fires,claims,low,high in sorted(sens)]),"![建设券配对敏感性](results/sensitivity.png)"]
    combos=[("原版",full),("建议倍率",label("candidate","combined")+label("replicate","combined")),("高库存跳过收取",label("diagnostic","skip-full")+label("replicate","skip-full")),("宽松操作预算",label("stress","fast-hands")),("训练策略暂停派训",label("control","no-trainees"))]
    rows=[]
    for name,rr in combos:
        ps=[checkpoint(r,90) for r in rr]
        rows.append([name,len(rr),med([p["pop"] for p in ps]),sum(p["pop"]==96 for p in ps),med([p["stock"]["credits"] for p in ps]),med([p["counts"].get("claimTraining",0) for p in ps]),med([p["ledger"]["cashIn"]["credits"] for p in ps])])
    sections+=["## 参数与玩家策略对照",grid(["配置","种子","人口","达到 96 的样本数","结存券","领取训练次数","实际获得券"],rows)]
    rows=[]
    for group,name in [("control","sessions-1"),("control","sessions-2"),("control","sessions-6"),("stress","one-click"),("stress","recovery"),("diagnostic","restore-food"),("diagnostic","prolonged-shortage")]:
        ps=[checkpoint(r,30) for r in label(group,name)]
        rows.append([name,med([p["pop"] for p in ps]),med([p["stock"]["credits"] for p in ps]),med([p["ledger"]["chargedAway"]/3600 for p in ps]),med([p["ledger"]["shortSeconds"]["water"]/3600 for p in ps]),med([p["minHP"] for p in ps])])
    sections+=["## 离线、操作与短缺恢复",grid(["配置","30 天人口","建设券","离线扣费小时","缺水小时","最低个人 HP"],rows)]
    rows=[]
    for group,name in [("future","field-team"),("future","equipped-team"),("control","gear-future")]:
        ps=[checkpoint(r,90)["future"] for r in label(group,name)]
        rows.append([name,*[med([p[k] for p in ps]) for k in ["trips","awayHours","used","cash","dropValue","replaced","avoidedCost","raids","escapes","wounds"]]])
    medical=[]
    for group,name in [("future","field-team"),("future","equipped-team"),("control","gear-future")]:
        for r in label(group,name):
            p=checkpoint(r,90)["future"]
            for wound_kits in (0,1):
                for sec_per_kit in (60,120):
                    demand=p["used"]+wound_kits*p["wounds"]
                    work=demand*sec_per_kit
                    medical.append([name,r["c"]["seed"],wound_kits,sec_per_kit,demand,round(work/3600,4),round(.034*work,4)])
    tab("medical-scenarios.csv","policy seed kitsPerWound workerSecPerKit kitsNeeded workerHours powerUnits".split(),medical)
    sections+=["## 未来插件独立台账",grid(["控制器","外勤","离岗人时","耗药","净券含袭击","掉落订领价","匹配订领件数","可替代券","外袭","失守","伤员次"],rows)]
    (ROOT/"TABLES.md").write_text("\n\n".join(sections)+"\n")

if __name__=="__main__":
    build()

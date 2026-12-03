"""Static review figure; the CSVs retain the numerical results and sampling metadata."""
import csv
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.ticker import MaxNLocator

root=Path(__file__).resolve().parent
for family in ["Noto Sans CJK SC","Noto Sans CJK JP","Microsoft YaHei"]:
    if family in {font.name for font in font_manager.fontManager.ttflist}:
        plt.rcParams["font.family"]=family
        break
plt.rcParams["axes.unicode_minus"]=False
with (root/"results/recall-summary.csv").open() as f: data=list(csv.DictReader(f))
def get(role,profile,mode):
    return next(r for r in data if (r["role"],r["profile"],r["mode"],r["interval"])==(role,profile,mode,"30"))
fig,(a,b)=plt.subplots(1,2,figsize=(11,4.2),layout="constrained")
modes=["recall45","auto1","recall90","auto2"]
names=["45 分召回","1 小时自动","90 分召回","2 小时自动"]
for role,label,color in [("idle","待命","#327260"),("power","唯一电站","#ad5438"),("diner","唯一餐厅 / 净水","#3f6c9b")]:
    a.plot(names,[float(get(role,"armed-full",m)["netAfterMedicine"]) for m in modes],marker="o",label=label,color=color)
a.axhline(0,color="#555",lw=.9)
a.set_title("满血、普通枪：四小时窗口净收益",loc="left")
a.set_ylabel("建设券 / 每次出发")
a.legend(frameon=False)
for label,mode in zip(names,modes):
    r=get("idle","unarmed-wounded",mode)
    b.scatter(float(r["kits"]),100*float(r["survival"]),s=65,color="#744e7b")
    b.annotate(label,(float(r["kits"]),100*float(r["survival"])),xytext=(4,7),textcoords="offset points",fontsize=9)
b.set(xlim=(1.1,2.18),ylim=(67,102),xlabel="平均耗药（包 / 次）",ylabel="生还率（%）")
b.set_title("45 HP、徒手待命者：召回的生存价值",loc="left")
for ax in (a,b):
    ax.grid(axis="y",alpha=.2)
    ax.spines[["right","top"]].set_visible(False)
    ax.yaxis.set_major_locator(MaxNLocator(6))
fig.savefig(root/"results/recall.png",dpi=155)

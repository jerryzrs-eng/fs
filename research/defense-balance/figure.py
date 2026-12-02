"""Two independent views: observed natural frequency and a controlled medical deadline."""

import gzip, json
from statistics import mean
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

a = json.load(gzip.open("results/campaigns.json.gz"))
timing = json.load(open("results/timing.json"))
fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4), layout="constrained")
for rhythm, col in zip(["low", "normal", "high"], ["#3973a4", "#37784b", "#975827"]):
    xs = [10, 18, 32, 60, 96]
    ys = []
    for n in xs:
        c = dict(
            n=n,
            rhythm=rhythm,
            level=1,
            guards=2,
            weapon="signalPistol",
            kits=4,
            delay=30,
            tier=False,
            mode="A",
        )
        points = [r["points"][-1]["starts"] for r in a if r["c"] == c]
        left.scatter([n] * len(points), points, color=col, alpha=0.33, s=16)
        ys.append(mean(points))
    left.plot(xs, ys, "o-", color=col, label=rhythm)
left.set(
    xlabel="Starting population",
    ylabel="Natural raids started in 90 days",
    title="Attendance and natural frequency",
)
left.legend(frameon=False)
for level, col in zip([1, 2, 3], ["#3973a4", "#37784b", "#975827"]):
    ds = [0, 45, 55, 10000]
    ys = [
        sum(r["loss"] for r in timing if r["level"] == level and r["react"] == d)
        for d in ds
    ]
    right.plot(range(4), ys, "o-", color=col, label=f"Tier {level}")
right.set(
    xticks=range(4),
    xticklabels=["0", "45", "55", "None"],
    xlabel="Single treatment time after warning (s)",
    ylabel="Guard deaths across 32 two-raider trials",
    title="Same two injured guards, different gates",
)
right.legend(frameon=False)
for ax in [left, right]:
    ax.grid(axis="y", alpha=0.2)
fig.savefig("results/defense.png", dpi=165)

"""Report matched gate tiers separately for the native model and the proxy."""

from pathlib import Path
from statistics import mean, median
import gzip, json


def read(name):
    return json.load(gzip.open("results/" + name + ".json.gz"))


table = [
    "# 入口防御与升级负担",
    "每格 16 个固定种子。表中回合耗时从破门开始计算。代表场景为人口 18、满血、无医务室，已有两名守卫；余下守卫在预警后 15 秒或 75 秒收到派岗命令。",
]
for prefix, title in [
    ("real", "PR #34 可运行模型"),
    ("proxy", "临时门体与路线压力模型"),
]:
    a = read("gate-" + prefix)
    table += [
        "## " + title,
        "模型标识 `"
        + a["provenance"]["combat"]
        + "`。原始样本 "
        + str(len(a["rows"]))
        + " 行。",
        "|守位 / 耐久|破门秒|普通武器：平均伤害 15秒 / 75秒支援|稀有：同口径|传奇：同口径|普通：战斗秒 15 / 75|",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for slots, hp in [(2, 100), (4, 200), (6, 350)]:
        rows = [
            r
            for r in a["rows"]
            if r["population"] == 18
            and r["slots"] == slots
            and r["durability"] == hp
            and r["medical"] == "none"
        ]

        def pair(w, key):
            return " / ".join(
                f"{mean(r[key] for r in rows if r['weapon'] == w and r['reaction'] == t):.2f}"
                for t in [15, 75]
            )

        table.append(
            "|"
            + "|".join(
                [
                    f"{slots} / {hp}",
                    str(rows[0]["breach"]),
                    *[
                        pair(w, "loss")
                        for w in ["signalPistol", "arcCarbine", "beaconCaster"]
                    ],
                    pair("signalPistol", "fight"),
                ]
            )
            + "|"
        )
    if prefix == "real":
        table += [
            "正式开发候选 schema 6，以 v0.3.2 压力存档通过真实迁移器导入。使用原版入口升级和派岗 Action、startRaid、逐秒 stepRaid、正式伤害/掉落及战后医疗规则。强制一波三名满血掠夺者，合法等级固定为 2/100、4/200、6/350；进入游戏的自然触发门槛为历史人口 10。6/8 人仅用于人工压力演练。为分离门体和战斗效果，交战阶段不叠加内部事故、恢复滴答和物资耗用，战后恢复使用真实离线时钟。未测自然来袭频率或连战耗竭。",
            "已有两名武装守卫的 4,896 次满血试验全部在入口解决，零阵亡。迟至 75 秒的增援全部错过战斗，三级门体单靠耐久可将三敌破门从 37 秒推至 54 秒。18 人、四岗普通枪、75 秒增援，180 秒内全员恢复到 80% 的次数为无医疗室 0/16、空库在岗医务室 16/16、预备四包 16/16，后两组平均用药均为 1.19 包。",
            "另 96 次空门实验使用同一真实寻路接口。无人应对时，6、18、96 人布局分别遍历 5、8、12 间后撤出；首个内室派一名稀有步枪守卫，48/48 次均在第二间击退。完整房间次序、耗时与移动次数见 [空门样本](results/gate-route.json)。",
        ]
    else:
        table += [
            "交叉 2/4/6 岗与 100/200/350 耐久，使用 v0.3.2 真实武器及医疗，门体假设 30 秒预警后每两秒损失 10，四个各 24 HP 的 glowMoth 代理敌人，入口四回合后转移，作战上限 120 秒。实验无正式外袭奖励。全矩阵覆盖七个人口档、三种装备、两种响应速度，人口 10 起区分无医务室/空库/四包。18 人四岗普通枪晚增援样本，180 秒达到全员 80% 的次数为 0/16、1/16、16/16，备药组平均 3.44 包。这是人为加重的波次，仅供验收极端情况。"
        ]
c = read("paired")
table += [
    "## 购买时机",
    "初始 460 券已足以支付第一笔 300 并留出一次常规复活。下表为首次观察到钱包达到 1,290 券的游戏天数中位数（两级升级合计 1,200，保留 90）。虚拟玩家未实际购买入口，门槛衡量同一时点的购买力，升级后的经济反馈尚待联合验证。",
    "|登录节奏|原版 A|仅取消零入库券 B|含批领与救援 E|",
    "|---|---:|---:|---:|",
]
for rhythm in ["low", "normal", "high"]:
    table.append(
        "|"
        + rhythm
        + "|"
        + "|".join(
            f"{median(x['quotes']['1290'] for x in c if x['rhythm'] == rhythm and x['day'] == 90 and x['mode'] == mode):.2f}"
            for mode in "ABE"
        )
        + "|"
    )
table += [
    "## 驻防劳动力",
    "按同一实际生产配置，将六名生产居民依次改为常备守卫，正式房间产量/周期计算的每分钟损失如下。以待命者驻防时直接生产损失为零。出勤、未及时收取、断电和库存溢出会降低实际损失。",
    "|守卫|占 6 / 18 / 60 / 96 人比例|食物/分钟|电力/分钟|水/分钟|",
    "|---:|---|---:|---:|---:|",
]
rows = read("gate-proxy")["rows"]
for slots in [2, 4, 6]:
    cost = next(
        r["workPerMinute"]
        for r in rows
        if r["population"] == 18 and r["slots"] == slots and r["medical"] == "none"
    )
    table.append(
        "|"
        + "|".join(
            [
                str(slots),
                " / ".join(f"{100 * slots / n:.1f}%" for n in [6, 18, 60, 96]),
                *[f"{cost[k]:.2f}" for k in ["food", "power", "water"]],
            ]
        )
        + "|"
    )
table += [
    "## 集成建议",
    "保留 300/900 的候选价格，先以两名有武器的常驻守卫作为验收基准。三级门带来的额外 17 秒对能在破门前调入人手的策略有价值，对 75 秒才响应的策略帮助有限。未见要求六人常驻的数值依据。建议 Codex 1 在有伤员、连续来袭和多房间布防的数据中复验三级升级价值；空门、过晚支援和无医疗恢复可直接作为回归情形。",
    "[三级真实模型样本](results/gate-real.json.gz) · [九种临时组合样本](results/gate-proxy.json.gz)",
]
parts = []
for line in table:
    if parts and not (parts[-1].startswith("|") and line.startswith("|")):
        parts.append("")
    parts.append(line)
Path("GATE.md").write_text("\n".join(parts) + "\n")

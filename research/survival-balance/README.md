# 岚谷前哨 · 经济与战斗生存审计

[决策摘要与问题优先级](REPORT.md) · [建设券完整账目](ECONOMY.md) · [手势与候选批量操作](OPERATIONS.md) · [战斗、医疗和故障恢复](SURVIVAL.md) · [配对结果与图表](TABLES.md) · [3.3 / 4.0 接入任务书](INTEGRATION.md)

|实验输入|固定提交|用途|
|---|---|---|
|已验收 v0.3.1 / schema 4|[4a5f20f6339ca25584d47c4d4e3744cb8c68a35e](https://github.com/jerryzrs-eng/fs/commit/4a5f20f6339ca25584d47c4d4e3744cb8c68a35e)|原模型与 A–F、手动预算对照|
|开发候选 v0.3.2 / schema 5，PR #28|[cd093c6b48e720bcaaee424a11986732387b10c8](https://github.com/jerryzrs-eng/fs/commit/cd093c6b48e720bcaaee424a11986732387b10c8)|正式候选源码中的战斗、事故、医疗、装备、离线及存档|
|PR #29 长期实验室|[8e58b99cc8f5adb77045995afd5aa03ae9c5fde9](https://github.com/jerryzrs-eng/fs/commit/8e58b99cc8f5adb77045995afd5aa03ae9c5fde9)|冻结的时钟、控制器、统计定义、报告和原始动作|
|PR #25 未来设计|[07fa0f2e74d9586942de81ca32fce2ff26070f74](https://github.com/jerryzrs-eng/fs/commit/07fa0f2e74d9586942de81ca32fce2ff26070f74)|未来状态机和需求差异，仅用于接入审查|

初步审查时 #28 为 `127e23226b288ba7b13601fc8e6c4213550f9f3c`。交付和录影更新后的最终实验重取上表提交；两者 src 树无差异。若候选源再次变更，更新 pins 后重新跑干净归档、源码探针锚点、回放、存档、压力与长跑；不要将本组数值外推为未来发行版承诺。

## 从检出仓库复现

Node 22.12+、npm、Git、Python 3.12+。本次使用 Node 24 与 Matplotlib 3.10.8。依赖沿用根锁文件。下面命令从研究分支的仓库根目录执行，所有适配只写本研究的缓存目录。

```sh
git fetch origin refs/pull/25/head refs/pull/28/head refs/pull/29/head
npm ci
cd research/survival-balance
python -m venv .cache/venv
. .cache/venv/bin/activate
python -m pip install matplotlib==3.10.8
python prepare.py
python check.py
node scenarios.mjs
node stress.mjs
node campaign.mjs --pilot
node campaign.mjs
node control.mjs
python analyse.py
```

prepare 用固定 SHA 的 git archive 物化只读输入的私有副本，再把 #29 的 TypeScript 控制器与对应版本核心打包进同一个模块。缺对象时须取回固定提交的历史。脚本在关键源码锚点不唯一时退出。A 仅旁路观察，不增加随机调用；候选政策替换发生在入库后、发券前。处理死亡资格、医疗房的无普通资源槽位、训练状态以及火与生物分账的适配均在研究层。长期运行只靠 createGame、perform、advance；E/F 单列实验进修命令。固定事故压力、故障和初始装备使用显式夹具，不进入自然经营发生率统计。没有执行 #25 的战斗公式。

主实验 378 局，另加 18 局守卫保岗对照，每局 90 天，含 7/30/90 天检查点。固定种子 731、7331、41819、6073、91909、10657，每种登录节奏每个条件各六局；固定日历，局中 RNG 随实际操作分叉。单个种子 pilot 为 63 局。默认两个工作线程，可设置环境变量 JOBS 改并行数。每次全量运行重算所有条件，避免复用过期产物。正式模型逐结算秒运行，离线沿用扣费和工作上限。战斗夹具为 208 个条件 × 32 种子，另外 42 个按日回访的故障场景，以及重伤恢复、零入库与全灭专项断言。**小样本的策略差异适合排定验收优先级，不适合估计真人玩家风险率。**

## 数据与校验

|数据|单位及口径|
|---|---|
|[长期逐局原始记录](results/campaign.jsonl.gz)|每行一个 JSON，含版本/策略/种子、每日人口及余额、关键日完整账本、事件时长、各类操作及按人口段的动作预算。checkpoints 的 pop 包括死者；days.alive 为存活。durations 为已清事件从出现到结束的墙钟秒，含中间离线冻结期。|
|[经营逐局表](results/campaign.csv) · [逐种子配对差](results/paired.csv)|每行一个日期和配置。对照由 comparator 标明，Δ 先同种子相减再汇总。收入与支出为开局以来累计值。|
|[历史命令成本](results/historical-actions.csv) · [按人口段计数](results/population-bands.jsonl.gz) · [延迟及未完成请求](results/delays.csv)|明确区分正式模型命令、候选手势、预算拒绝与相同命令后续成功。历史原动作来自冻结 PR #29，可由 prepare 直接重新解包。|
|[逐场压力数据](results/stress.json.gz) · [分条件汇总](results/stress.csv)|JSON 数组，hits.resident 为敌人对居民的原始掷点直方图；residentDamage 为实际扣除的居民 HP。complete 为波次全清，recovery 为空表示观察期内未完成恢复。|
|[守卫保岗配对记录](results/reservation.json)|同种子 C/select/armed 原始组对照保岗组，区分增援策略冲突与正式事故持久性。|
|[极端场景及原始事件](results/scenarios.json) · [比较图](results/comparisons.png)|故障注入初始快照、每日响应、收取前后账目与拒绝原因。图为普通登录节奏的经济与人口中位数，以及不增援场景遇袭损血。|

在 18 个 v0.3.1 原版日历中，所有动作（含失败原因）和全部逐日快照必须与 #29 完全相等。无观察探针的 #28 原码独立重放三条长短动作轨迹，最终 schema 5 序列化和校验和逐字相同；六个战斗种子另测前后台切换。额外复跑单种子的全部 63 个条件及 6,656 场压力实验，压缩原始结果 SHA-256 均与首轮一致。每个长期样本做正式 codec 往返，并校验入账/支出/余额守恒、观察到的入侵数等于清除加在场。另有 schema 4 → 5 迁移、3 次满库取券、重试同批、部分入库和救援报价断言。两份候选 diff 用 git apply --check 在固定候选提交的临时目录验证，随后编译和执行实际补丁。两项补丁组合通过候选正式测试 196 项及生产构建；已验收基线的 153 项测试及生产构建也通过。研究没有改正式模块、锁文件、构建或部署设置。

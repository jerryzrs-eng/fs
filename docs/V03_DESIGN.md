# v0.3 玩法与依赖评审

基线为 main 的 v0.2.0 合并提交 `9b8df34006c1c9fab7e00d11a897e9bf9140ad1e`。云端部署和人工实机测试基本通过，来自本轮维护者反馈。下面的版本均为提案。v0.3.0 的字段、数值及验收以[人口与成长契约](POPULATION_V03.md)为准。

## 原作机制与现有差距

|玩家决策|原作依据|岚谷 main 的实现与本轮取舍|
|---|---|---|
|让谁暂离岗位去组建家庭|居住区内的成年男女相处后怀孕，近亲受限，孕期和儿童期各约三小时，满员须腾床。孕妇可工作，儿童不能派岗。见 [Bethesda 对出生条件的说明](https://help.bethesda.net/app/answers/detail/a_id/29971/) 与[繁衍实测](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-5:-Breeding)。|现有 `people.ts` 只生成可工作的居民，`populationCap` 已统一入口床与居住区。沿用床位、96 人上限及招募，增加显式选择配对、待接生与亲属检查。首版采用固定配对时长和普通新生儿成长，不引入隐藏伴侣偏好、稀有后代或幸福度门槛。|
|先扩人口还是让工人停产训练|原作按人口开放建筑，每种训练室提升一种基础 SPECIAL。[房型、人口门槛与属性表](https://www.trueachievements.com/game/Fallout-Shelter/walkthrough/5)|现有训练个人计时、手领、停电、合并、火情已经可用。clock、metrics、game、codec、growth-view 和房型美术仍特判 strengthRoom。改为按房型查目标属性，门槛按岚谷六人开局与床位节奏设定。|
|把有限的物品留在库中还是调给另一名居民|服装改变属性，武器有伤害区间，库存房增加物品容量；探索和制作是物品来源。[游戏内帮助](https://fallout.fandom.com/wiki/Fallout_Shelter_localization) · [Bethesda 制作说明](https://help.bethesda.net/app/answers/detail/a_id/34931/)|gear 只有一个 holderId，attributes 只读一个加成；capacity 返回四种数值资源。v0.3.1 扩展物品实例与仓库查询，生产仍通过 effectiveStat 读取。|
|遇袭时把谁调入房间、何时治疗|内部生物从房内出现，外敌从入口推进，驻守者自动交战；避难所武器伤害和生命影响战果，普通模式可花货币复活。[事故实测](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-6:-Incidents) · [Bethesda 复活说明](https://help.bethesda.net/app/answers/detail/a_id/66810/)|incidents 有处理器表，当前只有 fire；clock 和 UI 把所有事故当火情。hp、maxHP、被动恢复已有，火灾和缺水有保底。v0.3.2 才引入敌人、致死伤害与医疗库存，复用房间图、调人命令与时钟。|

## 保留三个发布切片，提前两项依赖

1. **v0.3.0 / schema 3** 先统一岗位占用与救援资格，冻结各旧版合法值和 CRC 投影。配对、出生和七种训练闭环可用 v2 的手套验收。建筑定义先接人口门槛，后两版直接为新房型填表。
2. **v0.3.1 / schema 4** 使用 v3 居民 ID 和成年资格，先提供装备伤害查询。验收装备调配时可直接断言伤害区间，无需敌人。
3. **v0.3.2 / schema 5** 用真实装备、人口资格和共享事故调度验证战斗、救援与治疗。探索、任务、宠物及制作队列各自后排。原创房名、人物、敌人和图集沿用山谷前哨设定。

## v0.3.1 装备实施边界

- 模板按 kind 收录 `slot: 'weapon' | 'outfit'`、`rarity: 'common' | 'rare' | 'legendary'`、`bonus: Partial<Record<Stat,number>>`。武器另有非负整数 `damage: {min,max}` 且 min ≤ max。状态用 `items: {id,kind,holderId: string|null}[]` 取代 gear。每件实例只在此表出现一次，每人每槽至多一件。工作手套占服装槽，保留 S+2。
- 3→4 将唯一手套映成一件物品，沿用 holderId，用 nextId 分配一次全局唯一 i 编号，跳过已有 ID（包括合法的旧自定义 ID）。基础库存至少容纳迁入的手套。storageRoom 以人口 8 开放；只计未装备实例，升级或合并增加容量，拆房将导致溢出时拒绝。
- `equipItem(residentId,itemId)` 从库装备，`unequipItem(residentId,slot)` 入库，`transferItem(itemId,fromId,toId)` 原子移交。以上为 Action.type 及其载荷；目标同槽已有物品时拒绝，穿戴者须成年。满库可直接移交。旧 equip/unequip 作为指定手套的命令继续工作。写盘失败或来源持有人已改变时整笔作废。
- game 导出 `equipmentOf(s,id)`（两槽返回实例或 null）、`itemStorage(s)`（used/capacity）、`weaponDamage(s,id)`（min/max，无武器走徒手配置）；居民缺失时居民查询返回 null。statBreakdown 延续 base/bonus/effective 和上限 12，训练读基础值。领域内的入库操作接收 kind，先验库容再分配 ID，供掉落与制作复用。换装与调配提交写日志。装备无离线计时。

## v0.3.2 战斗与医疗实施契约

维护者已验收 v0.3.1 并完成云端覆盖更新。#23 以 merge commit `4a5f20f` 合入装备集成分支，保留 #22 的画质设置、人口集成和历史提交。新集成分支与工作分支从同一点起步。单独维护的 `docs/deployment-log` 记录云端发布，由 WorkBuddy 接续。

| 模块 | 本版约定 |
| --- | --- |
| 战斗 | 房间内部发生 infestation。敌人有全局独立 ID、kind、hp。配置表定义种类、生命、伤害、每轮秒数与事件频率。固定模拟秒累计至一轮，按稳定顺序让守卫先行动，仍然存活的敌人再行动。两方从存档 seed 抽取区间内的整数伤害。居民每次攻击查 weaponDamage。 |
| 事故 | 同一房间只容纳一个事故。火灾继续使用原处理器。其他房间可同时发生火灾与虫群。只有成年、存活且未怀孕的在岗居民应战；玩家用既有派岗入口调入支援或撤离。受灾房暂停生产、训练、配对、加速。 |
| 伤亡 | 战斗伤害最低至零。死亡清除岗位、训练和未完成配对；居民、床位、装备和亲属记录保留。死者不耗食水且不能工作。火灾和缺水保留非致命下限，已低于下限的伤员保持原生命。存活居民在生命至少为 floor(maxHP × 0.8) 时可以自然恢复，居住区有恢复倍率。 |
| 医疗 | 历史人口 10 解锁医疗室。I 影响生产时间，供电、事故、岗位和领取沿用房间生产规则。medical.kits 单独计量，库容由医疗室规模、等级决定。拒绝超容量入库和使库存溢出的拆房。heal 消耗医疗包，revive 消耗建设券，UI 从 careStatus 显示报价和拒绝原因。 |
| 时间和保存 | schema 4 先用原字段和 CRC 读取，迁移为 schema 5，初始医疗包为零；历史火情、装备、进度和 ID 保留。离线仅前 180 秒推进已有战斗，之后冻结敌群，离线不生成入侵。治疗、复活及战斗状态通过 IndexedDB 提交。 |
| 画面 | 生产入口从已提交快照读取警报、人员、动作、敌群和生命。走路、乘梯或播放特效的完成回调均不驱动战斗。低动态模式显示最新静态状态。 |

## v0.3.3 外部入侵与前哨防御

外部袭击先示警、再攻门，突破后才进入房间推进。三级入口的驻守上限、门体耐久和升级费用进入平衡研究；接待与参战读取正式岗位，合法招募可继续在满岗入口暂留。[入口实施契约](V033_ENTRANCE_DEFENSE.md) · [验收矩阵与 Codex 3 实验](V033_ENTRANCE_TEST_PLAN.md)

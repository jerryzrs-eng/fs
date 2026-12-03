# 表现层对接与边界审查

## v0.4.0 · 废土探索

派遣报价、外勤一览、召回、遗体接回、部分领取和已提交事件均已接入 Classic。[接口及迁移交接](V040_PRESENTATION.md)

## v0.3.3 入口与大门

Codex 维护驻守、接待、升级及外袭状态。Codex 2 的 Presentation V2 用 `entranceStatus`、`entranceUpgradeQuote`、`gateDefenseStatus` 显示两类人员、费用、升级收益和预警，按已提交的阶段驱动大门、破门和音效。外袭提交事件通过 ridgepost:raid-commit 分发。[正式接口与重建步骤](V033_DEFENSE_HANDOFF.md)。[字段、时序与分工](V033_ENTRANCE_DEFENSE.md)

## v0.3.2 事故与医疗

- `incidentStatus(s, roomId)` 为无事故的房间返回 null。火灾可读取火势、蔓延状态；入侵可读取敌人实例、生命和 elapsedSeconds。defenderIds 是房内有资格的居民，supportIds 是当前能调入的居民。
- `careStatus(s, residentId)` 返回当前生命、最大值、医疗包数量、此次可恢复生命、复活生命及费用，同时给出相应操作的拒绝原因。档案提交 `heal` 或 `revive`；治疗可传入显示时的 expectedHp 防止快速重复使用同一份报价。
- `medicalStorage(s)` 返回 kits 与 capacity。医疗室共用 collect，支援和撤离共用 assign。界面将火灾与入侵分别展示。敌人帧、受击和倒地特效取自已经提交的战斗状态，切换动画和画质不推进时钟。
- QA 构建在独立存档中接受 triggerInfestation、setHP、adjustKits、generateItem。正式包由编译模式移除控制台和命令分派器。[QA 规则](../src/systems/test-console.ts)

## v0.3.1 装备查询与命令

| 模型入口 | 返回内容与使用方 |
| --- | --- |
| `equipmentOf(s,id)` | 武器与服装槽各返回实例或 null，居民缺失时整个结果为 null。档案和场景共享归属。 |
| `itemStorage(s)` | used 为未穿戴实例数，capacity 包含基础寄存位和所有仓库设施贡献。 |
| `weaponDamage(s,id)` | 返回装备或徒手的 min/max，居民缺失返回 null。 |
| `statBreakdown(s,id,stat)` | base 为永久值，bonus 为装备加成，effective 上限 12。训练计时仍查基础值。 |

控制器接收 `orderItem(kind)`、`equipItem(residentId,itemId)`、`unequipItem(residentId,slot,itemId?)` 与 `transferItem(itemId,fromId,toId)`。传入当前实例 ID 可防止卸下已更换的装备。移交验证来源持有人与目标空槽，直接更新同一实例。原手套命令 equip/unequip 保留。领域内的 `receiveItem(s,kind)` 先检查仓位再分配编号。[装备规则](../src/systems/equipment.ts)

## v0.3.0 拟冻结的模型 → 表现接口

调用者从 `systems/game.ts` 取以下纯查询，参数 s 为 State。ID 不存在时 lifeStatus/trainingStatus 返回 null，pairReason 返回 missing。布尔资格只描述居民本人的能力，房间容量、电力和火情仍由模型检查。面板和拖放使用同一个命令；最终判断发生在排队提交时。

|签名|结果与用途|
|---|---|
|`lifeStatus(s,residentId)`|返回 `{phase,partnerId,remainingSeconds,canAssign,canRescue,birthBlock}`。phase 为 adult、pairing、pregnant、birthReady 或 child；partnerId 为配对另一方或孕期父亲，否则 null。余秒向上取整，配对为尚需有效秒数，adult/birthReady 为 0。canAssign 对成年人为 true，canRescue 还要求未怀孕。birthReady 检查母亲房间起火优先于满床，birthBlock 为 fire、full 或 null；其他阶段为 null。|
|`pairReason(s,motherId,fatherId)`|返回 null 或第一个拒绝码：missing、sameResident、child、sex、busy、kin、quarters、fire、noPower。busy 包括任一方正在配对或女方已有孕。选择界面与 startPair 同源。|
|`populationStatus(s)`|返回 `{count,capacity,peak}`，均为人数。床位与峰值分列，待产显示扩床入口。|
|`buildingUnlock(s,kind)`|对可建 Kind 返回 `{required,peak,unlocked}`。entrance 不进目录且返回 null。解锁与成本分别显示，buildReason/canBuild 叠加地块、事故和费用检查。|
|`trainingStatus(s,id)`|保留 v2 status、elapsedSeconds、requiredSeconds，新增 `stat:Stat|null`，所在训练房给目标属性，否则 null。claimTraining 仍只传 residentId。|

动作的精确载荷、时钟与日志见[人口契约](POPULATION_V03.md)。名册和 DOM 面板从查询翻译提示，场景用 phase 选择原创姿态和避险表现。并列等待的孕妇以居民 ID 提交，读取 act 返回结果后刷新 ID；出生后可从亲属关系找到孩子。iPhone 的名册按钮提供与拖放等价的入口。沿用现有 View、Controller、指针识别器和安全区布局。前端测试可直接取[查询 Mock](../tests/fixtures/population-preview.json)。

## 历史基线

审查基线为 v0.1.0 合并提交 `fc350c2`。模型、时钟与 codec 均可在无 DOM、无 Phaser 的测试进程运行。表现层可用注入的 Controller 独立开发。两层通过同一份 TypeScript 领域类型以及同步查询连接，修改枚举或改变查询语义需要共同升级调用点。[类型定义](../src/core/types.ts) · [模拟入口](../src/systems/game.ts) · [装配与提交](../src/main.ts)

## 当前状态的读取边界

|State 成员|使用约定|
|---|---|
|rooms、residents、incidents|房间用最左格 x、从 0 起算的楼层 y、标准房单元数 size 表示。居民 ID 与房间 ID 独立。roomId 为 null 表示待命。事故用 type 和 roomId 定位，居民列表由 staff 查询。|
|resources、stats|resources 位于 State，包含 power、food、water、credits，模型可保留小数。七维 stats 位于每名 Resident，v1 仅有基础值。UI 在格式化阶段取整。|
|started、lastTick、recruitedAt、log|绝对时间为 Unix 毫秒，recruitedAt 为 0 时可立即招募。lastTick 是跨前后台共用的已结算游标。日志条目带 time 与 text。|
|version、seed、nextId、tutorial|version 决定载入协议，seed 保证事故和生成可复现，nextId 用于新实体，tutorial 保存引导步骤。表现层只读取这些字段。|

## 从 UI 到模型

|入口|当前约定|
|---|---|
|`c.state(): State`|读取当前已发布状态。返回的是活动对象，调用方按只读处理。帧间仅缓存实体 ID，命令、导入及重开后重新查找。|
|`act(action): Promise<Result>`|建造传 kind、x、y。收取、加速、升级、拆除传 roomId。调动传 residentId 与 roomId，null 解除分配。招募无参数，引导传 step。类型字面量依次为 build、collect、rush、upgrade、demolish、assign、recruit、guide。|
|`Result`|ok 表示命令是否提交，message 是玩家可读反馈，roomId 可指向合并后的房间。加速失败起火仍是已提交的经营结果。业务拒绝或该命令写盘失败时检查 ok，保留原有选择。|
|`open(view,id?)`、`close()`|build、people、log、settings 为功能面板。room、resident 传实体 ID。log 可传 rates，settings 可传 guide。|
|`place(kind 或 null)`、`zoom(factor)`、`home()`、`focus(id)`、`toast(message)`|依次开始或取消选址、相对缩放、总览、定位房间或居民、显示反馈。手势采用画布局部 CSS 像素，HUD 使用屏幕空间。|
|`save()`、`importSave(file)`、`restart()`、`exportSave()`|前三个返回 Promise<void>，调用方处理等待、错误和确认。导出同步触发 JSON 下载。|

`createShell(c)`、`createPanels(root,c)` 和 `createWorld(parent,c)` 由 main 装配。命令先在状态副本上按接受时间结算，经 `perform` 校验，再等待 IndexedDB 事务，成功才发布状态与反馈。刷新由 main 调用，前台时钟约一秒推进一次。Phaser 自行绘制插值、路径和特效。模型测试可直接调用同步的 perform、advance，面板通过异步控制器访问这些行为。

## 可复用查询

从 `src/systems/game.ts` 导入。s 表示当前 State，r 表示 Room，p 表示 Resident。函数返回的新数组中可能含有原状态中的实体引用。

|需求|调用与单位|
|---|---|
|选址与预算|buildReason(s,kind,x,y) 返回 null 或拒绝理由，canBuild 给布尔值。buildCost(s,kind)、upgradeCost(r) 单位为券，roomWidth(r) 为横格。|
|库存与负载|capacity(s)、consumption(s)、reserves(s) 返回按 Resource 索引的数值，分别是库存上限、每秒耗用、储备线。unpoweredRooms(s) 返回房间 ID 集合。|
|房间和人手|staff(s,r)、workerCap(r)、populationCap(s)、isPowered(s,r)、roomStatus(s,r)。居民以 roomId 为岗位唯一来源。|
|生产与加速|roomSeconds(s,r) 给完整批次的秒数，无有效工人等情形返回 Infinity。进度 0 至 1，output(r) 为整批产量，rushRisk(s,r) 为 0 至 1 的失败概率。暂停、待收取及剩余时间结合房间状态判断。|
|居民成长|xpNeeded(p)、maxHP(p)、recruitWait(s) 分别为本级经验门槛、生命上限、招募剩余秒数。|

## 跨模块审查结果

- 房型是封闭联合。目录与场景同时使用房型配置、描述表、着色表、资源名和合并帧。新增房型时还要检查 `walking.ts` 对 layout 连通查询的直接依赖、`roomStatus` 的非生产房分支和 `game.ts` 进入加速逻辑的条件。
- 居民档案和岗位候选排序直接访问 `Resident.stats`。生产和加速读 metrics，领取奖励读 game，恢复读 clock，扑救读 incidents，招募读 metrics。v0.2 必须逐处明确使用基础值或有效值，否则面板排名可能与实际产能不符。
- codec 依赖 layout 与 metrics 来验证连通、容量、生命与工位，且按字段重建规范状态再校验 CRC。仅在 UI 或 TS 接口挂新字段会在保存时丢失。新增字段与版本化读取、写入同批集成。IndexedDB 的修订号保护并发，业务版本、交换 schema 和数据库建库版本各自独立。[现有存档协议](ARCHITECTURE.md)
- 测试版 `?qa=1` 可读取深拷贝和画布命中坐标。用按钮、指针和导入入口建立交互，不通过 QA 快照写入游戏。[可复用输入及 Mock 用法](../tests/fixtures/README.md)

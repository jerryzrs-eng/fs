# v0.2 居民成长设计

本页记录 v0.2.0 已接入的居民成长契约与首轮数值。[v0.1.0 接口审查](PRESENTATION_API.md)记录了升级前的基线。玩家先决定哪位居民佩戴全站唯一的工作手套，再决定是否让一名工人暂离生产去练力量。装备可以调配，训练永久提高基础值。

## 存储与标识

|位置|拟新增或变更的持久字段|约束及初值|
|---|---|---|
|State|version 为 2，新增 gear 对象 `{kind: 'workGloves', holderId: string 或 null}`|新局与旧档迁移各有一副手套，初始在库。holderId 引用在册居民。居民装备槽通过该引用反查，重复导入不发第二副。|
|Resident|沿用 stats 作为基础七维，新增整数 trainingSeconds|初始 0。仅在力量训练房内可大于 0，上限为该居民当前单轮时长。待领取用满进度表示。永久增长只写 stats.S。|
|Room、Kind|新增 `strengthRoom`（力量训练室）|沿用房间 ID、工位和连通协议。训练房的 progress、heat 恒为 0，个人之间没有共享工作量。|
|配置|新增手套力量加成 2、有效上限 12、训练秒数系数 60、训练房规格|基础属性沿用既有上限 10。配置独立于 UI、codec 和纹理。|

力量训练室为普通双格房，一级、基础造价 150 券，基础耗电 0.04/秒。可按现有同类造价增长扩建，同种同级横向最多三联，每标准单元 2 个工位。resource 与生产 stat 均为 null，训练目标 S 在训练配置单列。复用电网、拆除退款、火灾与救援规则。合并时岗位随保留 ID 转移，个人进度保留。拆除后解除岗位并清零训练进度。

## 查询和命令

拟新增类型的最小签名如下。实现时扩展现有 Action 联合，并保留既有命令。组件按状态字面量区分暂停原因，model 和 codec 共用同一份领域类型。

```ts
type Gear = { kind: 'workGloves', holderId: string | null }
type GrowthAction = { type: 'equip' | 'unequip' | 'claimTraining', residentId: string }
type StatBreakdown = { base: number, bonus: number, effective: number }
type TrainingView = {
  status: 'unassigned' | 'max' | 'fire' | 'ready' | 'noPower' | 'active'
  elapsedSeconds: number
  requiredSeconds: number
}
```

由 game.ts 对外导出查询。以下函数为拟议的纯查询，缺失居民 ID 时返回 null，传入现有 State 的同一版本读取一次即可。

|调用|返回及用途|
|---|---|
|`statBreakdown(s,residentId,stat)`|返回 `{base, bonus, effective}`。bonus 是装备标称加成，仅佩戴者的 S 为 +2。effective 为 min(12, base + bonus)。功能计算和面板排序共用 effective。|
|`trainingStatus(s,residentId)`|返回 `{status, elapsedSeconds, requiredSeconds}`。状态依次判定 unassigned、max、fire、ready、noPower、active。前两态秒数均为 0，其他态显示实际单轮时间。|
|`s.gear`|显示库存、当前持有人、穿戴或卸下入口。装备名称、图标和效果由配置按 kind 取。|

沿用 `Controller.act`、`Result` 和提交队列。命令的失败分支均保持装备、进度、库存、经验及基础属性原值。

|Action|前置条件和原子效果|
|---|---|
|`{type:'equip', residentId}`|居民存在，手套在库时占用。已佩戴或由他人持有均拒绝，提示先卸下。|
|`{type:'unequip', residentId}`|仅持有人可卸下，holderId 置 null。无货币或时间成本。|
|`{type:'claimTraining', residentId}`|本人在训练房、基础力量低于 10、进度已满且房间安全时，基础 S 加 1、个人进度清零。满轮可以在停电时领取。重复领取返回拒绝。|
|现有 build、assign、demolish、upgrade、collect、rush|复用 build/assign 进出训练房。离开原训练房清掉未领取和部分进度，包括调往另一训练房。原地重复指派保持进度。达到上限仍可留岗救火。训练房拒绝升级、资源收取和加速。|

生产、岗位排序和加速读取对应有效属性。领取收益 L、招募 C、灭火 E、恢复 I 的功能值也通过同一有效值入口。本版手套只改变 S。基础生命上限、经验升级中的基础成长、迁移合法性检查及训练门槛继续使用基础值。装备变动前先按旧岗位效率结算到命令时刻，已完成批次及归一化的部分进度保留，后续工作按新周期推进。

## 训练与时间

每轮耗时为 `60 × (基础 S + 1)` 秒。比如 S4 需要 300 秒，手套不会缩短训练。居民必须在房内、有电、没有火情且未达上限。每个有效秒增加一秒练习，满轮停留待领，领取不授额外 XP 或建设券。已有火情期间保留部分或满轮进度，居民参与扑救。房间只显示个人列表与状态，避免同一奖励被多人收取。

复用 lastTick。每个前台整秒和离线前 180 秒按本秒的供电及火情判断（与生产在 stepIncidents 之前取样）。剩余离线时间使用这段开始时已结算的供电与火情，在统一 4 小时上限内一次补足个人进度。两段合计不超过上限，每人最多存一轮。自然火灾、资源消耗、离线手动领取、时钟倒退和重复恢复沿用既有规则。只在模型时钟做时间运算。

## 迁移和写入

1. 新交换信封沿用 format 与 CRC 算法，schema 变为 2，payload.version 同为 2。IndexedDB 仍使用现有库版本与 current、backup、revision 事务。
2. 检测 raw v0 时，先用原 v0 补全规则得到规范 v1。收到 schema 1 时，按冻结的 v1 字段顺序与 v1 房型/数值约束校验旧 CRC 和引用，再迁移。不可先增加 gear 后用 v2 字段重算旧 CRC。旧读者应继续拒绝未来 schema。
3. 迁移复制旧居民、岗位、七维、资源、ID、日志、随机种子和结算游标，补一副在库手套，每人训练秒数置零。schema 2 读取只校验，重复启动保持 holderId 与练习进度。迁移后按原启动时序进行一次离线结算。
4. v2 校验需拒绝未知装备、失效持有人、非整数或越界训练秒数、无训练岗位或已达上限却有进度、训练房带生产进度或热度。写入在现有比较修订号事务中完成。首次升级保留上一份有效旧主档作备份，损坏的主档不能替换有效备份。未来版本错误继续保护原记录。
5. 新建、导入、重新开始、招募四条入口都生成合法 v2 数据。导出只生成规范 v2。测试比较 v1→v2 的业务字段、v2→v2 的完整状态，另覆盖旧 CRC 损坏、主备回退、两窗口冲突和事务失败后重试。

## 表现验收

居民详情展示基础 S、装备加成、有效 S 和持有人。发电站候选列表按有效 S 排序。训练房使用独立设备与训练动作，每人的进度显示“已练 / 本轮秒数”，区分火情、停电、可领取与力量已满。拖动调岗、名册指派和档案按钮共用命令路径，成功反馈在写盘后出现。浏览器联调用例包括 S4 穿戴变为 6、卸下回到 4、300 秒后领取变为基础 5、再次穿戴后有效值为 7，以及刷新后保持。各方输入与产出见[任务索引](MULTI_AGENT.md)。

# 协作样本

以下三个历史文件均为合成的本地游戏进度，固定结算时间为 Unix 毫秒 `1700000000000`。在独立浏览器配置中通过「设置 → 导入」确认载入。自动化用 `page.clock.setFixedTime(new Date(1700000000000))` 再打开游戏，可在每次运行重现同一帧经营状态。[导入与刷新示例](../browser/collaboration.spec.ts)

|文件|可验证的状态|
|---|---|
|[starter-v1.json](saves/starter-v1.json)|真实 encoder 输出的 schema 1 信封，两层、六人、首批电力可收。用于面板和 v1 迁移基准。|
|[incident-v1.json](saves/incident-v1.json)|三层，B03 有二联发电站 r15、派驻居民 p12 和正在处理的火情。用于警报、人员选择和复杂旧档回归。|
|[legacy-v0.json](saves/legacy-v0.json)|未封装 v0，缺少火情列表、招募时间和房间热度。解码后应与 starter-v1 完全相同。|

手工检查火灾前，在仓库根目录安装依赖，运行以下命令，将刚生成的文件立即导入。脚本移同样长的时间到所有绝对时间戳，保留招募哨兵值，再调用真实 codec 输出当前格式。如果直接用历史日期导入，游戏会执行正常的离线结算。核对 v0 迁移时使用原始 legacy 文件。

```sh
node tests/fixtures/fresh-save.mjs incident-v1 > incident-now.json
```

历史样本是兼容性基准。新 schema 样本另起文件名。改变业务字段应先 decode、操作新副本、再 encode 校验。

## 独立开发面板

Vitest 中从 [controller.ts](controller.ts) 引入 `createMockController`，传入已 decode 的 State。每个实例拥有独立副本。调用 `await c.act(action)` 会使用真实的同步模型并返回 Result。导航、提示与文件方法是可断言的 spy。时间由输入快照固定，自动引导、IDB、Phaser、离线和文件对话框由正常入口的浏览器测试覆盖。[可执行示例](../collaboration.test.ts)

```ts
const c = createMockController(state)
c.act.mockResolvedValueOnce({ ok: false, message: '建设券不足' })
// 将 c 传给 createPanels(host, c)，打开房间并点击升级，检查反馈后的档案与岗位。
```

[growth-preview.json](growth-preview.json) 是 v0.2 设计的查询结果示例。用 strength 驱动基础值、加成、有效值三列，用 training 数组逐个替换训练视图。该文件没有存档信封，供组件预览使用，不能通过设置导入。最终接线和断言以 [成长协议](../../docs/GROWTH_V02.md) 为准。

## v0.3 合同样本

[training-v2.json](saves/training-v2.json) 来自 v0.2.0 正式 codec。复现方式为解码 starter-v1，在 (3,1) 建 strengthRoom，将 p12 派到 r14 并为其穿戴手套，推进 120 秒再 encode。固定最后时刻 **1700000120000**，CRC **6b9218cf**，p12 基础 S3、有效 S5、训练 120/240。用此时刻固定浏览器时钟后导入。旧 v0/v1 三份继续用各自原文，以上四份均为迁移输入。

预期 v3 迁移此档后，p8/p10/p12 为 female，p9/p11/p13 为 male，全部成年、无亲属、无孕，peakPopulation=6、pairs=[]；gear.holderId=p12、nextId=15、lastTick 和 trainingSeconds 原值保留。v3 家庭黄金档如下。当前基准可运行 `npx vitest run tests/v2-golden.test.ts tests/migration.test.ts`。

[population-preview.json](population-preview.json) 按查询名提供独立画面样例。例如以 lifeStatus.full 渲染满床待产，切到 ready 检查接生按钮；以 buildingUnlock.beforeBirth/afterBirth 切换感知训练室。每项为一个查询的预设返回值，供组件测试注入，文件不用于导入游戏。[字段和判定顺序](../../docs/PRESENTATION_API.md)

## v0.3.0 家庭黄金档

[family-v3.json](saves/family-v3.json) 使用正式 schema 3 编码器封装，固定时刻为 1700021600000 毫秒、CRC 为 8663739f。7 人占用 8 张床：p8 已到预产期，p14 距成年 60 秒，p12 与 p13 在有火情的居住区已配对 59 秒。用 `node tests/fixtures/fresh-save.mjs family-v3 > family-now.json` 生成当前时刻的本地试玩文件并从设置导入。接生后检查人口为 8 和感知训练室解锁，刷新再查一次。原文件用于固定时钟、损坏回退与 CRC 验证。

`npx vitest run tests/migration.test.ts tests/population-migration.test.ts tests/storage.test.ts tests/v2-golden.test.ts` 覆盖历史档、原 CRC、亲属和训练校验与 IndexedDB 事务。生产浏览器从设置导入五份样本、导出并重载的断言在 [growth-migration.spec.ts](../browser/growth-migration.spec.ts)。

## v0.3.1 装备样本

[equipment-v4.json](saves/equipment-v4.json) 记录 schema 4 的规范字段顺序和 CRC-32（`e7edc6b7`）。此样本沿用 family-v3 的居民、家庭和火灾，人口峰值为 8，(3,0) 有一级仓库。p8 同时持有 i15 工作手套和 i17 武器；库内包括同一模板的两个独立实例 i18、i19 和服装 i20。执行 `node tests/fixtures/fresh-save.mjs equipment-v4 > equipment-now.json` 可生成当前时刻的导入文件。

原 schema 0/1/2/3 的样本继续按原文校验。v3 迁移时按现有 nextId 分配一件手套并推进游标，跳过已占用的标识。training-v2 迁移后为 i15（持有人 p12），游标为 16。family-v3 迁移后为在库 i15。

## v0.3.2 战斗与医疗样本

[survival-v5.json](saves/survival-v5.json) 的 CRC-32 为 `abe56c8a`。r4 发电室中有一只页岩螨和一只辉尘蛾，p9 持有信号手枪并剩余 55 点生命；p8 怀孕且仍在同房。r6 的火情独立存在。p10 已阵亡，保留 i19 武器。r21 医疗室有一批已就绪的医疗包，独立库存现有 3 包。固定时钟至 lastTick 可从第一帧复现；人工试玩可执行 `node tests/fixtures/fresh-save.mjs survival-v5 > survival-now.json` 并从设置导入。

4→5 保留原实例、亲属、火情、生命、种子和时间游标，初始医疗库存为零。v4 的设施、正生命值、装备及火情按冻结格式重建后校验原 CRC。v5 单独接受零生命、医疗室和敌群；校验跨表 ID、敌人数量及生命、死亡居民岗位、医疗仓位和同房事故互斥。v0–v4 各代原始档继续保存在本目录。

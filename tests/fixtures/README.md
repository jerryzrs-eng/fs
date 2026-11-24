# 协作样本

三个文件均为合成的本地游戏进度，固定结算时间为 Unix 毫秒 `1700000000000`。在独立浏览器配置中通过「设置 → 导入」确认载入。自动化用 `page.clock.setFixedTime(new Date(1700000000000))` 再打开游戏，可在每次运行重现同一帧经营状态。[导入与刷新示例](../browser/collaboration.spec.ts)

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

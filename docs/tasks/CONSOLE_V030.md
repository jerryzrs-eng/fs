# v0.3.0 体验优化 · Codex 与 Antigravity 对接

基线为 #14 的合并点 `be14cf1`。Codex 提供命令、七维查询和图集选择器。Antigravity 负责设置内的控制台、名册与场景头像、四类动作和雷达图。联调目标为 `integration/v0.3.0-population`。

## 测试控制台

执行 `npm run build:test-console`，再运行 `python -m http.server 8310 --bind 127.0.0.1 --directory dist-test-console`，用 Chrome 打开 http://localhost:8310/ 。也可以用 `npm run dev -- --mode test-console`。测试构建只读写同源的 `ridgepost-shelter-test-console` 数据库。普通构建及默认开发模式均不提供写入入口。正式 PWA 继续由 `npm run build` 输出到 dist。

UI 仅在 `controller.testCommand` 存在时提供入口；专属面板用同一编译条件 `import.meta.env.MODE === 'test-console'` 动态加载。调用返回 `Promise<Result>`，等待提交后刷新或显示拒绝原因。F12 可运行 `await shelterTest({ type: 'setCredits', amount: 5000 })`。居民和房间 ID 来自当前 Controller 的状态，可用只读 QA 视图 `?qa=1` 的 `__shelterSnapshot()` 查看。

|命令参数|效果|
|---|---|
|`{type:'setCredits', amount:5000}`|设置整数余额，范围为 0 至当前模型容量。|
|`{type:'generateResident'}`|有空床时使用随档种子和现有生成器生成一名成年居民，更新人口峰值。|
|`{type:'setStat', residentId, stat:'E', value:8}`|设定基础值 1–10。同步限制当前生命和对应训练进度。|
|`{type:'advanceTime', seconds:60, mode:'foreground'}`|前台最多一小时，按原模型逐秒结算。模式 offline 最多七天，复用原离线规则。平移绝对时间字段，使跳时后存盘、刷新和真实下一秒继续正常运转。|
|`{type:'triggerFire', roomId}`|在可起火房间产生已有的火灾，已有事故时拒绝。|
|`{type:'resetTestSave', confirm:true}`|UI 显式二次确认后重建当前测试前哨，保留正式档。|

## 头像、动作与七维属性

从 `src/systems/game` 导入 `portraitIndex(resident)`。拟定图集配对为男 0/2/4、女 1/3/5，三种变体由 look 稳定选择。请美术负责人在表现 PR 确认六张定稿的编号。名册、头像、儿童和成人动作统一使用返回值，保留存档原来的 sex、look 和种子。测试遍历两种性别与 32 个合法旧外观。

`residentRadar(state, residentId)` 对未知 ID 返回 null，否则返回 `{max, axes}`。axes 按 SPECIAL 顺序提供 stat、中文 label、base、bonus、effective，max 为有效属性上限。七轴等角，半径取 effective/max。在档案默认展开雷达、默认折叠原列表，两者复用同一次查询。面板刷新时读取即可。

动画按表现时钟选帧，保留脚底锚点；待机、行走、工作、训练各态禁止从帧回调发出经营命令。离线期间按模型时钟结算。交付表现 PR 时请附最终 SHA 及四种动作的真实入口证据。Codex 再以两个主题的合并结果核对同种子、同命令、同时间推进得到一致存档；切后台、重载、锁竖屏后恢复，复验生产场景性能用例并比较同设备帧间隔。当前模型测试验证只读查询与离线结果，实际新增动画须在表现交付后测量。

## 自动复验

`npm test` 覆盖六类命令、满床拒绝、前后台时钟、schema 3 往返、头像映射与雷达数据。运行 `npm run build` 和 `npm run build:test-console` 后，执行 `npx playwright test --config playwright.console.config.ts`，验证真实控制器提交、刷新、测试档重置以及同源正式版隔离。需已安装 Python 和 Playwright Chromium。正式版全量浏览器回归沿用 `npm run test:e2e -- --workers=1`。

## 招募及属性步进修复接口（基线 #16）

- QA 的 +/− 调用 `controller.testCommand({type:'adjustStat', residentId, stat, delta:1})` 或 `delta:-1`。每次点击携带当时的居民与属性，在现有串行队列内按最新已提交基础值运算。绝对设值继续使用 setStat。允许范围 1–10，越界拒绝；成功后从已提交状态刷新，包括装备加成、训练进度与雷达列表。
- 首页与居民面板共用 `{type:'recruit'}`。沿用 recruitWait(state) 的秒数、populationCap(state) 和在册人数：等待为零时入口有一位候选，满床提示扩建，冷却时隐藏快捷入口。成功反馈等 IndexedDB 提交完成，连续点击同一候选只招募一次。无新增存档字段。

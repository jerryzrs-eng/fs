# Codex · 居民成长模型与集成

**完成条件**：从相同起点运行现场、短时后台和长时离线用例，基础 S、装备持有人、单轮领奖数和 lastTick 均符合 [v0.2 协议](../GROWTH_V02.md)。交付源码、模型测试和联调 PR。

1. 按 [分支约定](../MULTI_AGENT.md) 从共同基线建立模型分支。阅读 types、balance、game、metrics、clock、layout、people、incidents。将拟新增的类型、查询签名和拒绝场景与两方核对，提供“在库 S4”“佩戴 S6”“停电半程”输入输出。
2. 在 [归属路径](../MODULE_OWNERSHIP.md) 增加 State v2、装备默认值、训练房、三个命令和两个查询。createGame 与 makeResident 都要给出初值。逐项审查奖励、加速、恢复、火灾和招募的属性读取。更新 roomStatus 对训练房的可读输出。
3. 在 assign、merge、demolish 三个入口处理个人练习进度，并覆盖单秒及分段离线时钟。为模型新增独立测试文件。用两个居民争同一件手套、未领取时换岗、邻房自动合并、停电后恢复、满级与重复领取、离线三天后重复唤醒覆盖边界。
4. 告知 WorkBuddy 新类型所在 SHA，向 Antigravity 交付从 game 导入的查询。在联调分支检查 Kind 的完整映射、场景加载、codec 旧档读取、main 的命令提交顺序及视图刷新。联调前后记录运行时版本、schema 与构建产物。

模型分支可以先跑纯规则用例。依赖其他方的存档或房型映射时，在 draft PR 明列缺口。完整联调通过类型检查、单测、生产构建及浏览器验收后才向 main 提交发布 PR。

## 接口冻结与模型交接

|交付|提交|
|---|---|
|三方共同基线| `d6ec45ff3762639b3b5f6d2ee5843dddbcb567c3` |
|可单独引用的公共接口| `f49bdfc3b7505139732ad852b26d0e3a108fa1a5` |
|命令、功能属性、时钟与模型回归| `6287f1efdfb2b83b13c89357b06ab38de357e026` |

Antigravity 从 `src/systems/game.ts` 导入 `statBreakdown(state, residentId, stat)` 与 `trainingStatus(state, residentId)`。两者在居民不存在时均返回 `null`。配置按 `GEAR_TYPES[state.gear.kind]` 读取。命令仍由 `Controller.act` 排队提交。训练成果领取成功时的 `Result.roomId` 是训练房 ID，房间汇总会显示待分配、训练中、停电、待领取、力量已满或火灾中。可复现输入如下。

|同一位基础 S4 居民|查询|结果|
|---|---|---|
|手套在库|`statBreakdown(s,id,'S')`|`{base:4, bonus:0, effective:4}`|
|刚佩戴|`statBreakdown(s,id,'S')`|`{base:4, bonus:2, effective:6}`|
|训练 150 秒后断电|`trainingStatus(s,id)`|`{status:'noPower', elapsedSeconds:150, requiredSeconds:300}`|
|安全且达到 300 秒|`claimTraining` 再查询|首次成功，基础 5、佩戴时有效 7、进度 0；立即再领失败|

WorkBuddy 从 `src/core/types.ts` 引用 `State`、`Resident`、`Gear`、`Kind` 及 `GrowthAction`。新局只含一副在库手套，新居民有 `trainingSeconds: 0`。`trainingDuration(person)` 在 `src/systems/attributes.ts`，按基础 S 计算轮次；基础上限取 `RULES.people.statLimit`。规范 v2 的有效范围及 v0/v1 校验顺序见[持久化契约](../GROWTH_V02.md#迁移和写入)。存档成功后才发布新的状态并刷新面板，继续使用现有 `main.ts` 队列。

### 独立复验

在模型分支运行以下命令。Linux、Node 24.22.3 实测，严格类型检查通过，成长及原经营模型共 34 项通过。

```sh
npm ci
npx tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution Bundler --skipLibCheck src/systems/game.ts tests/growth.test.ts tests/sim.test.ts
npx vitest run tests/growth.test.ts tests/sim.test.ts
```

单独模型分支的全库结果为 55/56，失败项是协作测试通过 v1 codec 读出的旧档没有 gear。全量类型检查还需要接入新房型映射、v2 codec 与新版存储测试样本。运行包仍标记 0.1.0，模型 State.version 为 2，共同基线的交换信封 schema 为 1。此阶段没有生成 v0.2 发行包。

### 联调验收

- [模型 PR #3](https://github.com/jerryzrs-eng/fs/pull/3) 和[表现 PR #4](https://github.com/jerryzrs-eng/fs/pull/4) 共用上述接口。表现提交 `c7104045e6ca7a5532b982db61b031c3804a5ea8` 提供房型映射和本地训练图集。使用真实模型、面板与内存控制器验证过 S4 → 穿戴 6 → 卸下 4 → 训练并领取 5 → 再穿戴 7。
- 表现测试夹具 `tests/fixtures/growth-harness.ts` 的普通命令路径把 version 显式设成了 1。请表现负责人在测试适配器中使用迁移后的 State，并在主题 PR 提供修订 SHA。测试专用的显示数据仍可由夹具注入。
- 接入 WorkBuddy 的提交后，在联调分支按模型、迁移、表现的顺序装配。通过设置界面覆盖旧 CRC、v0/v1 迁移、v2 往返、主备恢复、同时写和失败后重试，检查成功提示出现后立即刷新保留该次操作。
- 联调采用锁文件安装、全库测试、类型检查、PWA 构建、生产入口 Playwright 及 Windows CI。验证进入场景、三联房、训练动画、离线冷启动与三天后的单轮领取，并记录运行版本、最终交换 schema、构建散列和具体平台。发布 PR 等待人工合并。

# 多 Agent 协作与集成

## v0.3.0 开工条件与交接顺序

本轮仅提交 `docs/v0.3-contract → main` 供人工审阅。维护者确认规划并合入后，记录该 main SHA，建立 `integration/v0.3.0-population`。三个主题从同一 SHA 各建 worktree，draft PR 的目标均为该集成分支。

|执行方|主题分支|独立交付|
|---|---|---|
|Codex|`feat/v0.3.0-population-model`|[人口、训练模型与集成](tasks/CODEX_POPULATION.md)|
|Antigravity Carbon|`feat/v0.3.0-population-view`|[居民、建筑与横屏表现](tasks/CARBON_POPULATION.md)|
|WorkBuddy|`feat/v0.3.0-population-save`|[迁移、部署与 QA](tasks/WORKBUDDY_POPULATION.md)|

1. 同步[实施契约](POPULATION_V03.md)、[查询表](PRESENTATION_API.md)与样本。Codex 先给共享类型提交 SHA；Carbon 用测试 Mock 起步，WorkBuddy 用冻结输入起步。主题 PR 记录基线、改动路径、接口提交、测试与待接线项。
2. 类型、字段单位、拒绝码或时序变更由字段归属人提交契约差异，并附旧档和调用者示例；直接消费者在 PR 确认。各主题可同步公共类型提交，避免分别维护一套 State。
3. 从集成分支建 `integrate/v0.3.0-population`，顺序合入 **Codex 模型与公共类型 → WorkBuddy codec → Carbon 表现**，最后由 Codex 接 main，WorkBuddy 补真实入口联调。依赖尚未齐的主题 PR 供审查，在联调 PR 引用全部 PR 和 SHA，由人工将通过的联调 PR 合入集成分支，各主题避免再次合入。
4. 单测、类型、生产构建、生产 Playwright、离线与横屏实机验收齐后，提交 `integration/v0.3.0-population → main` 发布 PR。WorkBuddy 附云端部署与实机结果，人工决定合并。v0.3.1、v0.3.2 分别使用 `integration/v0.3.1-equipment`、`integration/v0.3.2-survival`；主题使用 `feat/<对应版本与主题>-model|-save|-view`，沿用同一顺序。

## v0.2 历史交接

从 [模块归属](MODULE_OWNERSHIP.md) 认领写入路径。对接现有游戏先读 [表现层接口与边界审查](PRESENTATION_API.md)。开发居民成长时以 [v0.2 设计](GROWTH_V02.md) 为跨组协议。v0.1.1 是协作里程碑，当前安装包和可导入存档沿用 v0.1.0。

|执行方|独立任务书|可立即开始的工作|
|---|---|---|
|Codex|[模型与集成](tasks/CODEX_GROWTH.md)|计算有效属性、设计命令和可控时间用例|
|Antigravity|[面板与房间表现](tasks/ANTIGRAVITY_PRESENTATION.md)|用预览数据完成档案、训练房与移动布局|
|WorkBuddy|[迁移与验收](tasks/WORKBUDDY_STORAGE_QA.md)|冻结老档解码路径，准备迁移、掉电和交互回归|

## 开工与交接

1. 从最新主线建立集成分支 `integration/v0.2-growth`。三方从记录的共同 SHA 分别建立 `feat/v0.2-growth-model`、`feat/v0.2-growth-view`、`feat/v0.2-growth-save`。同一机器同时工作时，每个分支使用独立目录或 Git worktree。
2. 开 draft PR，填写任务书、基线 SHA、将写入的路径、依赖的输入及待交付的接口。两个任务需要改同一文件时，由归属人提交该文件，另一方给出调用示例和需要覆盖的行为。
3. 需要增删字段、改变单位、返回值、拒绝条件或旧档含义时，在协议文档的独立提交中列出修改前后示例、全部调用点、存档影响和新增断言，邀请直接消费者核对。在任务 PR 引用确认后的版本。纯样式与内部算法可在归属范围内直接迭代。
4. 交接时记录提交 SHA、已跑命令及结果、尚缺的依赖、复现场景。持续同步集成分支，冲突回到文件归属人处理。保留其他 Agent 的提交与测试证据。

## 集成顺序

先合入不依赖新运行类型的准备工作，例如只在测试中使用的视图数据、黄金存档测试、独立美术资源。新 Kind、State 与 codec 必须配套落地。三方可分别在主题分支实现，Codex 在基于集成分支的联调分支依次合入模型、迁移、表现三个主题提交，解决共享类型和接线后提交一份联调 PR 到集成分支。依赖尚未到齐的主题 PR 保留为审查入口，联调 PR 列出其编号和 SHA，避免重复合入。联调通过后，从集成分支向 main 提交发布 PR，由人工验收合并。

## 验收

- 每份 PR 说明新增、改动与需迁移的接口。运行 `npm ci`、`npm test`、`npm run build`。模型单测验证确定性与拒绝操作后的状态。协议改动同时验证黄金旧档、损坏回退与导出再导入。
- 联调在生产构建上运行 `npm run test:e2e`。首次运行按 [README](../README.md) 安装浏览器。覆盖 Windows 桌面 Chromium、956 × 440 横屏 Chromium/WebKit，检查 740 × 360 的滚动、44 px 热区及原有手势。
- 将关键入口的新截图、命令、平台和结果附在 PR。已有 v0.1.0 测试和截图继续作为对照。新版本的实机记录注明设备与模式，发布包在人工验收阶段按项目发布流程生成。

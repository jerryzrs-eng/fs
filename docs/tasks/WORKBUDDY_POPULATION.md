# WorkBuddy · v0.3.0 存档、云端与实机验收

**输入与开工**　人工确认并合入规划后，从[共同基线](../MULTI_AGENT.md)建 save 分支。输入为[迁移契约与 P6](../POPULATION_V03.md)、[黄金档及固定时刻](../../tests/fixtures/README.md)和 Codex 公共类型 SHA。

1. 在 src/storage 固定 v1/v2 规范字段顺序、房型/装备集合与历史公式。先用旧 CRC 验原始信封，再迁移；新 schema 只由 v3 encoder 写出。除新增人口字段外逐字段对比黄金输入，保存一份由正式 encoder 生成的 v3 家庭档。覆盖非法父母/循环、岗位、时间、进度及合法的暂停配对/逾期待产。
2. 通过真实「设置 → 导入/导出」和启动读槽验证 v0/v1/v2→v3、刷新和离线三天。为接生及招募争床注入提交失败、主档损坏、未来档与跨标签页陈旧修订，记录 current、backup、revision 以及重试后的唯一孩子。模型/表现分支未就绪时先交 reader 和冻结回归 SHA。
3. 联调后按 P1–P7 运行 npm test、npm run build、npm run test:e2e。验证 WorkBuddy HTTPS 子路径、离线冷启动与升级。Linux WebKit/Chromium、Windows 和 iPhone Safari/主屏幕分别记录版本、尺寸、截图及复现步骤。将实机待检项目和已通过项列入报告，发布包按仓库流程校验后交人工合并。

## Codex 临时代管与归还记录

规划 PR #10 合并后的共同基线为 `7ba4889f5bce4e50f03433d2088ffbce5f065986`。独立存档主题及首个迁移提交 `01c41ae` 见[存档 PR #12](https://github.com/jerryzrs-eng/fs/pull/12)。模型与存档合在同一工作树后，`npm test` 通过 9 个文件的 114 项断言。原始 v0/v1/v2 和新增家庭样例均在 tests/fixtures/saves，可在下周复验时逐份对照设置导入、关页重载和导出。

下周 WorkBuddy 恢复后接回 src/storage 和独立验收。先在独立浏览器配置/端口验证本地包，存档核对 lastTick、seed、nextId、gear、岗位、训练秒数、父母与峰值；记录包 SHA-256、系统/浏览器、显示尺寸、Safari 或主屏幕模式。随后在获维护者部署安排时单独验证云端 HTTPS 和实机。当前联调工作分支为 integrate/v0.3.0-population，正式包待 Carbon 表现交付及全量验证后生成。

**浏览器存储独立复核。** Linux Chromium 141.0.7390.37 与 WebKit 26.0 均从同源页面加载实际 systems/game 与 storage/save，使用浏览器原生 IndexedDB 依次导入、保存、重载五份黄金档。随后两个 client 分别在最后一床提交接生、招募，陈旧 revision 返回 SaveConflictError，重载为八人，新生儿父母为 p8/p9。三天离线后成年并再次保存、重读，编码结果相同。这项检查绕过场景启动，P7 的生产 UI、iPhone 与离线整包由表现分支接入后另验。

**构建与 CI 现状。** 单独主题的全库工作流分别停在 Linux 单测、Windows 构建，见[模型 CI](https://github.com/jerryzrs-eng/fs/actions/runs/46002383052)与[存档 CI](https://github.com/jerryzrs-eng/fs/actions/runs/46002429641)。合入两个主题后的全库单测通过，typecheck 剩余 chamber 的色表及 panels 的两处房型映射，场景预载等待六间新训练室图集。正式联调须使用 view 分支交付并重新验证完整构建。

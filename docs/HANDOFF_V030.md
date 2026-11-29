# 岚谷前哨 v0.3.0 跨账户开发交接

## 冻结版交接

#19 合并点为 `5089e896c61945a7875820a49ef70060a63554a7`。本次双包源码为 `e43d1e9c9406a1dc61586b7a279f1d8bed3f3716`。优先使用带 `-final-` 的 ZIP。WorkBuddy 接续独立验收和预发布准备。[最终包与校验](TEST_REPORT.md) · [操作与部署清单](tasks/WORKBUDDY_V030_FINAL.md)

## 本轮 RC 交接

从共同基线 `4544080` 依次保留历史合入 #17（合并点 `cbeded05beb85baf7de80dce0aa0814d518cd4ab`）和 #18（合并点及两包源码 `56626a15dd1343c303c9e18a0bb5d5327e8db4aa`）。当前交付以带 `-rc-` 的两个 ZIP 为准。维护者接手本地游玩与 iPhone 真机验收，WorkBuddy 可从同一源码和锁文件独立复验。[包摘要、启动命令、短片及性能原始样本](TEST_REPORT.md)

## 体验优化最终交接

#15 已保留历史合入集成分支（`768f0f8`）。Antigravity 交付 `c6109c15e67ea1c676e119609fc7a7adbe337822` 后，Codex 在同一份 [PR #16](https://github.com/jerryzrs-eng/fs/pull/16) 完成双包集成。两包源码均为 `ad3e40156026cca70f7b260427998cadd1275175`。维护者可用下列记录核对 SHA-256，在独立目录通过 localhost 试玩；WorkBuddy 接续 iPhone Safari 与主屏幕模式的真机检验。[双包、性能和验收记录](TEST_REPORT.md)

以下为 #14 的历史交接。

**联调进展。** #13 已合入联调工作分支。当前测试包、散列、浏览器证据及 WorkBuddy 独立验收入口见[验收记录](TEST_REPORT.md)与[联调 PR #14](https://github.com/jerryzrs-eng/fs/pull/14)。以下保留交接时的分支与监控快照。

**2026-11-28（北京时间）**。新账户从远端 **`integrate/v0.3.0-population`** 接手，此分支已包含模型、存档及联调记录。Antigravity Carbon 已通过 PR #13 交付表现层。**接手后的第一步是将已核实的表现提交合入该联调工作分支，然后在合并结果上验收。**交付目标是供维护者在桌面浏览器和 iPhone 横屏体验的本地离线 PWA 测试包。当前线上版本为 v0.2.0，云端部署和 v0.3.0 合入 main 由维护者另行安排。[协作流程](MULTI_AGENT.md) · [P1–P7 契约](POPULATION_V03.md) · [模块归属](MODULE_OWNERSHIP.md)

## 从哪个提交接续

以下是提交本页前通过 GitHub 和远端 refs 核对的快照。共同基线是 PR #10 的双亲 merge commit。联调分支随后仅为本页增加交接提交；新账户用 `git log -1 --format=%H -- docs/HANDOFF_V030.md` 可取得该文档的完整提交号。

|远端分支|当时的完整 HEAD|用途及 PR|
|---|---|---|
|`main`|`7ba4889f5bce4e50f03433d2088ffbce5f065986`|规划已合并，运行代码来自 v0.2.0 的 `9b8df34006c1c9fab7e00d11a897e9bf9140ad1e`|
|`docs/v0.3-contract`|`ead160acf4dedd6d13db8f0bce005501ff2e386d`|[规划 PR #10](https://github.com/jerryzrs-eng/fs/pull/10)，已确认玩法并合并|
|`integration/v0.3.0-population`|`7ba4889f5bce4e50f03433d2088ffbce5f065986`|三个主题及后续联调 PR 的目标分支|
|`feat/v0.3.0-population-model`|`5eee6cfdddff90739357de620e0289806b699168`|[模型 PR #11](https://github.com/jerryzrs-eng/fs/pull/11)，开放草稿|
|`feat/v0.3.0-population-save`|`01c41ae4771f8a9998ca43be5d6f0377332b9830`|[存档 PR #12](https://github.com/jerryzrs-eng/fs/pull/12)，开放草稿|
|`feat/v0.3.0-population-view`|`4bc6420e1ec65b4f23be84f9d4027f36dab99609`|[表现 PR #13](https://github.com/jerryzrs-eng/fs/pull/13)，已交付、开放待审|
|`integrate/v0.3.0-population`|`ccf1d6b4721e866b9e587e9ad5433518bad11c0d`|实际联调工作分支，交接时尚未开联调 PR|

公共类型与查询的独立提交为 `a126a0639a8cfacc8aa40f2fa2131bb74ce3f7ba`。模型合入工作分支的提交为 `c7fc2146c69826d89ea6865e422bd326712d7c0c`，随后存档合入点为 `a95908b95db284d05ecda293c92c22787b52da94`。两个主题 PR 保留作独立审查入口。

## 已可使用的实现

- **居民与岗位。** 开局和招募有性别，亲属记录保存在居民上。同居成年人需 60 个有效前台秒完成配对，支持取消、换岗、近亲限制和停电/火情暂停。孕期、儿童期各 3 小时，离线可到期；手动接生成功才占床和分配 ID。儿童成年后可派岗。孕妇可工作，火场按实际救援资格结算。
- **训练与解锁。** 七间训练室按各自目标属性累计个人进度、手动领取。历史人口峰值永久解锁建筑，七间训练室门槛为 6–18 人。控制器使用原有命令队列，成功反馈等待 IndexedDB 提交。[模型任务书](tasks/CODEX_POPULATION.md)
- **持久化。** 未封装 v0 先规范为 v1；v1/v2 信封按各自历史字段顺序、允许房型、范围和公式验证原 CRC 后迁移。schema 3 增加人口峰值、配对、性别、父母、成年期限和孕期字段，校验亲属环、岗位、装备、训练进度及期限。旧居民按已存顺序交替赋予性别，均为成年人，保留 seed、nextId、lastTick、资源、手套和训练秒数。沿用 current/backup/revision 原子事务、未来版本保护与失败重试。[codec](../src/storage/codec.ts) · [冻结的投影](../src/storage/snapshot.ts) · [存档协议](ARCHITECTURE.md)
- **Antigravity 接口。** #13 已按上述公共接口接线，类型来自 `src/core/types.ts` （State、Action、LifeStatus 等）；从 `src/systems/game.ts` 引入 lifeStatus、pairReason、populationStatus、buildingUnlock、trainingStatus（含 stat）。配对、取消、接生分别通过 `Controller.act` 发送 `{type:'startPair',motherId,fatherId}`、`{type:'cancelPair',residentId}`、`{type:'giveBirth',motherId}`。派岗、穿戴、训练领取沿用现有 Action。面板读取查询结果，动画只表现状态。Codex 负责最后接线，表现功能、房型映射和原创图集由 Carbon 交付。[签名及拒绝码](PRESENTATION_API.md) · [表现任务书](tasks/CARBON_POPULATION.md) · [预览 Mock](../tests/fixtures/population-preview.json)

## 验证证据与阻塞

|范围|已观察到的结果|
|---|---|
|规划 PR #10|合并前 Verify shelter 成功。[CI #26](https://github.com/jerryzrs-eng/fs/actions/runs/46000538605)|
|模型、存档联合工作树|同一源码树的 `npm test` 通过 **9 个文件、114 项测试**。覆盖亲属与派岗、离线边界、最后一床、救火和七维训练，以及旧档迁移、损坏回退、写入回滚、修订号竞争。原始 v0、两份 v1、佩戴手套且半轮训练的 v2、家庭 v3 共五份样本均已入库。[黄金档与断言](../tests/fixtures/README.md)|
|真实浏览器存储|Linux Chromium 141.0.7390.37、WebKit 26.0 均在同源页面调用真实模型及 IndexedDB，五档保存重读通过。最后一床接生先提交时，陈旧窗口招募触发 SaveConflictError；重读有八人，新生儿父母为 p8/p9，三天后成年，重复保存重读一致。[详细记录](tasks/WORKBUDDY_POPULATION.md)|
|模型 PR #11 单独 CI|Linux 存储测试一项失败，独立分支仍用旧 codec；Windows 构建发现旧 codec/测试仍使用 version 2，以及表现字典缺六种 Kind。[CI #29](https://github.com/jerryzrs-eng/fs/actions/runs/46002383052)|
|存档 PR #12 单独 CI|含公共接口但缺后续模型提交。Linux 有人口门槛、争床及训练进度失败；Windows 构建发现旧 createGame、居民初值、命令与时钟调用不匹配新类型，另有表现字典缺项。[CI #30](https://github.com/jerryzrs-eng/fs/actions/runs/46002429641)|
|仅模型与存档的联调基准|接入表现前，typecheck 有三处错误：`src/scenes/chamber.ts` 的房型色表和 `src/ui/panels.ts` 两处房型字典。六种新训练室 SVG 缺失，生产预览请求资源时收到 HTML，Phaser 预载失败。这些依赖已在 #13 提供。|
|表现 PR #13|远端 Verify shelter 已通过。[CI #31](https://github.com/jerryzrs-eng/fs/actions/runs/46019612034)。Carbon 报告独立分支 82/82 单测、构建成功、离线清单 57 个文件，浏览器测试 74 通过、13 跳过；临时三方合并预检 118/118 单测、生产构建及指定 WebKit 用例 10/10 通过。[交付报告及截图说明](https://github.com/jerryzrs-eng/fs/pull/13)|
|正式联调与本地包|远端联调工作分支尚未纳入 #13。仍需正式合并结果上的完整 E2E、Linux/Windows CI、ZIP 与 dist 核对，以及之后的 iPhone 实机独立验收。delivery 现有包到 v0.2.0。|

## 在另一账户恢复环境

使用具有仓库读写权限的 GitHub 连接。下列命令用于新检出；已有工作树先检查 `git status` 和 `git worktree list`，保留本地更改，使用现有工作树。原云环境为 Debian 13、Node 24.22.3、npm 11.19.1；仓库也支持 Node 22 LTS。Python 3 用于打包。

```sh
git clone --branch integrate/v0.3.0-population https://github.com/jerryzrs-eng/fs.git fs
cd fs
git fetch origin
git log -1 --format=%H
npm ci
```

在具备系统包安装权限的 Linux 环境执行 `npx playwright install --with-deps chromium webkit`，使用 Noto CJK 字体。Windows 的桌面项目使用 `npx playwright install chromium`。原云机在 `/workspace/fs-integrate` 联调，浏览器依赖安装在用户目录，同一实例可先执行 `. /tmp/fs-v03-browser/env.sh`。换机器后按锁文件和 Playwright 命令重建浏览器环境即可，也可用仓库的 Ubuntu / Windows Actions 复验。服务工作线程需要 localhost 或 HTTPS。

## 接手后的联调操作

1. Fetch 后检查 `git log --oneline origin/integrate/v0.3.0-population..origin/feat/v0.3.0-population-view`、远端 PR 和提交内容。记录 **交付 HEAD 完整 SHA**，确认有实际可接入的表现实现。仅同步公共接口或标注 WIP 时继续等待。
2. 在 `integrate/v0.3.0-population` 同步远端后，用 `git merge --no-ff <已核实的表现提交SHA>` 保留主题历史。模型和存档已在这条分支内。按模块归属处理冲突，缺少表现交付项时交回 Carbon。对照 P1–P7 验证配对、出生、成年、解锁、训练、存档刷新、横屏及锁竖屏操作。
3. 从联调工作树运行下列命令，审看生产截图和报告。核对桌面 Chromium、956×440 和 740×360 横屏、离线冷启动、输入热区与滚动。记录 Linux 模拟、Windows CI、iPhone Safari / 主屏幕实机各自的结果。

   ```sh
   npm ci
   npm test
   npm run build
   npm run test:e2e -- --workers=1
   ```

4. 推送工作分支，创建或更新 `integrate/v0.3.0-population → integration/v0.3.0-population` 的联调 PR，列明 #11、#12、表现 PR #13及所用 SHA。跟进最新 HEAD 的 Linux 与 Windows CI，修复后重新验证；由人工审阅合并。
5. 在验证通过的生产构建上执行 `python3 scripts/package.py`。核对 `delivery/ridgepost-v0.3.0.zip` 与 `dist/` 的相对路径及逐文件字节，记录 `sha256sum delivery/ridgepost-v0.3.0.zip`。提交测试包、截图与验收记录，提供下载链接。桌面使用者解压后在解压目录运行 `python3 -m http.server 8300 --bind 127.0.0.1`（Windows 可用 `py -m http.server 8300 --bind 127.0.0.1`），打开 `http://localhost:8300/`，等待离线缓存就绪后复验离线刷新。
6. 下周 WorkBuddy 恢复后接回 `src/storage/`、独立验收和部署职责。交付包 SHA-256、源码 SHA、五份黄金档、迁移与恢复记录、已跑平台及实机待检项。WorkBuddy 在独立设备复验后，由维护者安排云端 HTTPS 子路径部署和发布；本轮交付边界是本地体验包。[交接任务书](tasks/WORKBUDDY_POPULATION.md)

## 原账户的自动化监控

任务名 **接收 v0.3.0 表现层并联调**。交接时查得已启用，类型为 `condition_watch`，时区 `Asia/Shanghai`，`RRULE:FREQ=HOURLY`，起点 `20261127T125707Z`。任务属于原 ChatGPT 账户及其聊天，继承该聊天云环境。本次核查已确认 #13 的交付满足触发条件，尚未观察到正式联调 PR 或 v0.3.0 包。新账户需要接管自动执行时，先核实原任务状态并协调单一执行方，再按下列逻辑恢复；也可以在新账户手动执行同一流程。Git 检出只恢复项目内容。

- **触发。** 只检查 `jerryzrs-eng/fs` 的 `feat/v0.3.0-population-view`。与共同基线、已接入 SHA 及现有 PR 对照。无交付、仅接口同步、明确 WIP 时静默等待下一次检查。
- **执行。** 核实 Antigravity 完成交付后 fetch 最新 SHA，按上一节合入工作分支，完成可自动验证的 P1–P7、全量单测、构建、桌面及横屏 Chromium/WebKit、PWA 离线测试。核对原创资源、截图，更新已有联调 PR 或创建唯一一个，跟进 Linux / Windows CI。已有同 SHA 的 PR、验证记录与包可接续使用，避免重复提交与打包。
- **停止。** 最新联调提交通过目标验证，可下载 ZIP 与 dist 一致，散列、localhost 说明和 WorkBuddy 交接记录均已交付后，报告结果并停用监控。受阻时记录具体依赖或失败项，保留未完成状态。监控不代写表现功能，不代替人工验收，不触发云端部署或将 v0.3.0 合入 main。

## 持久化核查

模型、存档、联调三个正式工作树在编写本页前均干净，主题 HEAD 已推送，联调历史包含两方代码、测试、黄金档与交接记录。Git stash 为空。另一个临时存储验证工作树与上述模型/存档合入点的 Git tree 完全相同；其中额外的 Playwright 配置只将 4173 端口改为 4189。scratch 家庭档与黄金家庭档逐字段核对后仅有时间平移，可用 `node tests/fixtures/fresh-save.mjs family-v3` 生成当前时刻样本。浏览器缓存、依赖、临时预览和中止运行的测试输出可重建。后续开发需要的源码、测试、样本和文档均可从远端恢复。

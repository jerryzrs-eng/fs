# v0.4.0 探索集成准备 · schema 7

本候选用于在统一版验收前重演存档升级、经营恢复与 Classic/V2 的提交边界。WorkBuddy 的云端部署以及维护者的 iPhone 实机验收是独立环节。

## 固定输入与复现

| 输入 | 完整提交 | 在本候选中的作用 |
| --- | --- | --- |
| #38 | `4a563b0f880d04b0443ddbb35d60ca769618b6e7` | 隔离基线，统一经营、首人救援、双表现、版本及 QA 入口 |
| #37 | `b09c98fdbf21284d3d2a5eea4d8867c3583ca52c` | 探索模型、schema 7、旧协议投影 |
| #39 | `1d0f4b5bc830d6af5eded03698f6315a6c03c8ba` | 包含完整 #37 历史、候选配置、Classic 交互与恢复样本 |

#38 与两条探索输入的共同祖先都是 #34 的 `9182d7eba3eee76d3717deb805e812dcfc2d5173`。用 `git merge-base --is-ancestor <37> <39>` 可验证包含关系。隔离分支的双亲合并提交为 `00b05e0`。审查纯适配增量用 `git diff 00b05e0..HEAD`，复现固定基线上的完整补丁用 `git diff --binary --full-index 4a563b0..HEAD`。后者包含 #37 和 #39 的既有代码。

## 文件冲突与业务裁决

| 文件（共同修改的全部 14 个路径） | 合并方式与依据 |
| --- | --- |
| `.github/workflows/verify.yml` | 文本冲突。保留 Linux / Windows、双表现测试及双包。当前状态一致性测试启动本次生成的 dist。历史 ZIP 单独走原址覆盖测试。 |
| `README.md`、`docs/ARCHITECTURE.md`、`docs/ROADMAP.md` | 文本冲突。保留固定 #38 的来源、未验收状态与探索规则，标明本分支用途。 |
| `src/core/types.ts` | 自动合并。核对两方 Action 联合类型与 schema 7 State。行囊回执只属于 Result 和提交事件。 |
| `src/main.ts` | 文本冲突。一个 Controller 串行推进时钟、执行 Action、比较 revision 并写盘，然后才通知外袭、探索与音频。跨阶段的行程变化强制落盘。 |
| `src/scenes/world.ts` | 自动合并。两种表现共用在家居民过滤。名册含外勤，地图只显示在家者。返所时岗位仍为空。 |
| `src/systems/clock.ts`、`src/systems/combat.ts` | 文本冲突。基地战斗保留命中采集与基地 RNG。探索调用相同回合引擎，传入行程种子和业务时间，不向基地音频发命中。离线外袭冻结；外勤按既有 12 小时预算推进，超出预算的安全返程可以结束。 |
| `src/systems/game.ts`、`src/systems/medical.ts` | game 文本冲突，medical 自动合并。保留智能批领及所有探索 Action；外出时基地治疗、复活和首人救援均检查地点，归队后恢复正常报价。 |
| `src/ui/equipment.ts`、`src/ui/panels.ts`、`src/ui/panels.css` | 文本冲突。保留表现实装、装备锁、版本页脚、QA 二级入口、派遣选择与召回确认。 |

业务上还有 Git 无法提示的交集。满床判断使用完整名册，在家食水按存活留守者计。外勤释放岗位、保留床位与装备持有人；入侵者选择所在房间实际守卫。返程到交战入口并不会自动入岗。选择性批领只处理符合条件的生产批次，来自探索及外袭的待领现金通过各自的领取 Action 兑现。全灭、满床、无钱时，已抵达的外勤行囊和外袭待领现金须先清点；纯装备按库存规则保留。无可领现金时，沿用 #38 对批次、拆建、床位和可负担复活的路径搜索。旧用例中被外敌占据的电站暂时不能领取，撤敌后 83 + 8 券足够常规复活，支付 90 券后余 1 券。

## 数据与回归入口

schema 6 先按原字段投影校验 CRC，再保留全部字段，更新 version 并初始化空的 expeditions、expeditionDepartures。行程战果在正式领取之前属于行程；背包、装备、旅行者身份与外袭恢复不需要额外的协议字段。迁移同时保留旧外袭位置、门体、敌群、奖励、时间和随机游标。导入、重启和冲突恢复都从已提交的快照重建。

| 验证目标 | 可单独运行的用例 |
| --- | --- |
| #38 实际编码器的五个外袭阶段 | `tests/schema7-integration.test.ts`、`tests/fixtures/unified-v033/`。以固定 #38 源码在 1800000000000 创建前哨，调用 startRaid(state, 2)，每次 advance 1000 ms，在各阶段首次出现时调用其 encodeSave。测试逐字段对照旧信封并二次往返。 |
| #39 的 13 个恢复场景与实际收款 | 同上。每个场景重读 schema 7，验证只读报价和真实 emergencyRescue 的一致性。混合战果另走两次正规领取及常规复活。 |
| 外勤与外袭并发、交战入口归队、离线冻结、库存锁与床位 | `tests/expedition-home.test.ts`、`tests/exploration-refinement.test.ts`。 |
| 83 券、8 券占领批次、智能批领、持久内部事故 | `tests/raid-economy-recovery.test.ts`、`tests/economy-recovery.test.ts`。 |
| IndexedDB 失败回滚、竞争、回执只发送一次 | `tests/storage.test.ts` 及真实生产入口 `tests/browser/exploration.spec.ts`。 |
| 原址覆盖、等待升级、断网冷启动、备份和 revision | `tests/console/update.spec.ts` 先启动原 ZIP 的 service worker/IndexedDB，再覆盖同一路径，关闭所有旧客户端，检查新快照，再移除站点文件冷启动。v0.3.3 包来源及指纹见 `delivery/v0.3.3-unified.json`；该已打包源码与本轮固定 #38 Git 提交各有记录。 |
| 版本注入、Production 与 QA 数据库隔离、设置二级入口 | `tests/console/version.spec.ts`、`tests/console/controller.spec.ts`。 |

```sh
npm ci
npm test
node scripts/check-unified-migrations.mjs migration-output.json
npm run build
npm run build:test-console
npx playwright install --with-deps chromium webkit
npx playwright test --config playwright.console.config.ts
npx playwright test tests/browser/exploration.spec.ts tests/browser/raid-rescue.spec.ts
```

## 最终统一基线到达后

1. 由维护者提供已人工验收的 v0.3.3 SHA。核对相对固定 #38 的提交与 `git diff 4a563b0..<验收SHA>`，特别复查 WebKit、Controller、缓存与入口变化。
2. 在新集成工作树从验收 SHA 接入本候选，保留两个父系。按上表检查语义冲突，重新生成或补充由最终 v0.3.3 编码器和测试包导出的存档。历史黄金档继续保留。
3. 用最终实际 ZIP 替换升级测试中的新增来源项，记录独立 SHA-256。运行上表、双表现完整矩阵和正式包解压离线验收。维护者横屏及锁竖屏真机复核归队、警报、后台恢复与版本信息。
4. Codex（B）按表现接口表对接，Codex（DA）独立审计完成前沿用 #39 配置。整备费 4 券仍是候选；首趟 1、2 小时均可选。最新包、SHA、人工记录另行归档。

[表现层交接](V040_PRESENTATION.md) · [冻结的探索玩法](V040_EXPLORATION.md)

## 隔离验证记录

固定组合在本地通过 365 项 Vitest（32 个文件）、TypeScript、Production/QA 离线构建，以及历史 schema 0–6 黄金档迁移脚本。桌面 Chromium 的 6 项生产入口专项通过，包含真实写盘失败后重试、双窗口竞争、满仓回执和 83+8 恢复。另有 11 项 Chromium 检查通过，涵盖三个旧包的同址覆盖与断文件冷开、两个数据库、三种视口的版本注入与 QA 二级入口。跨引擎和 Windows 整套结果随候选 PR 记录。iPhone 实机与最终 #38 后续提交的覆盖验证留待统一版验收。

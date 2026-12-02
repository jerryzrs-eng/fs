# v0.3.2 经营体验与经济修复候选验收

从顶部任一物资进入「智能领取」，或打开「日志 → 智能领取」。默认勾选电、食、水和医疗包；点选类别即可查看库存、容量和可入库量。面板向下滚动可触达确认键。单房收取仍从原房间入口操作。

## 可玩版本与验收

| 交付 | SHA-256 |
|---|---|
| [Production ZIP](../../../delivery/ridgepost-v0.3.2-economy-recovery-production.zip) | `d72605a2f9bc00179f599d92e5bce42ec3fa888d2ff69272e67ebd74f9bff21b` |
| [QA ZIP](../../../delivery/ridgepost-v0.3.2-economy-recovery-qa.zip) | `8c34c6836d598ff7bf7f65853ffda35235ab950c3a46f9a79de0cccc38d35703` |

两个包从干净源码 `60ed82edb45bb600bcc0ef98036732adc8019e34` 安装锁文件、分别构建和打包。ZIP 与各自构建输出逐文件逐字节核对。Production 包含 84 个预缓存文件和 SW，QA 含 87 个和 SW；QA 有三个专用控制台资源。预缓存内容摘要分别为 `d23f6aaae1a89152`、`28e367af407b2fc0`。没有外部运行依赖。解压到两个不同目录，各自作为站点根使用 localhost 或 HTTPS 静态服务打开。首次完整加载后再离线重开。可用 `python -m http.server --bind 127.0.0.1 8080` 在解压目录本地运行。

可复现构建命令，从上述提交的干净源码执行。

```sh
npm ci
npm run build
npm run build:test-console
python scripts/package.py --variant production --label economy-recovery
python scripts/package.py --variant qa --label economy-recovery
```

验收覆盖原有 196 项单元/组件测试及新增 21 项。浏览器新增桌面 Chromium 双窗口批领和救援竞争；触控 Chromium、Linux WebKit 及桌面均验证了写盘失败再重试、重复输入、确认时状态及断开源站冷启动。两个桌面竞争场景在两个移动项目有意跳过。既有 QA 控制台 5 项在干净构建上全部通过。全量浏览器回归沿用 PR 的 Linux / Windows 工作流，状态及日志见该 PR 的 Checks。这里的 iPhone 规格证据来自 Linux WebKit 设备模拟；候选包的 Apple 硬件实测尚待维护者执行。方位切换、页面内容滚动均沿用游戏既有交互。

[740×360](batch-740.png) · [956×440](batch-956.png) · [锁竖屏](batch-portrait.png) · [经营配对结果](../../../research/economy-recovery/README.md) · [外袭候选比较](../../../research/economy-recovery/GATE.md)

## 三项正式规则与公共接口

| 入口 | 结果及事务语义 |
|---|---|
| `perform(s, {type:'collect', roomId})`，成功加速共用生产结算 | 实际入库等于零，券奖为零；任何正入库量仍得原有完整报价，受钱包容量约束。正常经验、加速士气、生产周期及单房领取保留。医疗室继续执行独立医疗包容量规则。 |
| `previewBatch(s, products?)` | 只读，返回 `rooms[{roomId,product,amount,credits}]`、`received`、`credits`、`skipped[{roomId,reason}]`。类型为 power、food、water、kits，默认全选。楼层 y 再按 x 排序，每间占用后重算余量。 |
| `perform(s,{type:'collectBatch', products?})` | 按最新执行状态重新报价。跳过 full、unfinished、incident、unselected，保留批次；同一提交返回 `result.batch`，含各成功房间、实际入库、券、跳过原因和有经验变化居民的结算后 level/xp。按房间生成原有日志。空结果不推进生产。 |
| `emergencyRescueStatus(s,residentId)` | 返回 eligible、cost、reason。只有目标为可劳动的已故居民，且全灭满床、付不起常规复活、合法经营也不能换得床位或足够券时才合格。 |
| `perform(s,{type:'emergencyRescue',residentId})` | 执行时重验，消耗剩余券，恢复一名原居民至常规复活生命比例；原 ID、装备、亲属保留，可立即派岗。未新增资产、标志位或 schema。下一人需要重新满足救援条件或付 90 券常规复活。 |

普通恢复路径包括等待招募冷却、现有待领产出、等待无守火灾耗尽/空置建筑用电产生库容、拆除退款及能增加床位或解锁合法拆除路线的建设组合。查询在私有状态副本试做正式 Action，使用布局和财务状态记忆化。若合法操作的收益累加仍不足以恢复，直接提供紧急救援。UI 在阵亡居民详情展示特别说明和实际成本。

真实写入沿用控制器的状态副本、时钟结算、IndexedDB revision 比较及单次事务。提交成功后才发布并显示成功；写盘失败可以重试，旧窗口冲突时读取最新存档。导入或刷新沿用既有 schema 5 的完整快照和资格重算。玩家主动导回历史快照会回到该快照的历史；不同存档之间没有跨档资产转移。

## 版本、冲突与回滚

| 参考 | 固定 SHA 及作用 |
|---|---|
| PR #28，开放 | `cd093c6b48e720bcaaee424a11986732387b10c8`，已交付 v0.3.2 源码，也是本 PR 基线。integration/v0.3.2-survival 当时仍为 `4a5f20f6339ca25584d47c4d4e3744cb8c68a35e`。 |
| PR #31，开放 | `4b71a0a28dd8fad088a348afbed76cbd792c7230`，只读审计和原始候选。 |
| PR #32，开放 | `3d44ae271a5b559fb1b017519cb9a58185becd3a`，Presentation V2 冲突检查快照。 |
| PR #33，已合入防御集成分支 | `cdaa2df2bf8b00faad272a4be81c3f4908392cd7`；集成分支 `684819dc13c9c99e98fc186a56c41d9639e253e9`。 |
| Codex 1 PR #34，开放 | `ffc1d2bd7ee9ff70a372786ce1942dd8080e4c5c`，独立编译，只读比较，见外袭研究。 |

正式修改文件如下。Codex 1 与本 PR 当前重叠 `src/core/types.ts`、`src/systems/game.ts`、`src/ui/panels.ts`、`src/main.ts`。Presentation V2 与本 PR 重叠 `src/main.ts`、`src/ui/panels.ts`、`src/ui/survival.ts`。另外修改 `src/systems/medical.ts`，新增 `src/systems/emergency.ts`、`src/systems/production.ts`、`src/ui/batch.ts` 和 `src/ui/batch.css`。测试、研究数据、交付包及文档独立于正式逻辑。完整路径可用 `git diff --name-only cd093c6 HEAD` 列出。

1. 零入库规则 `6ac3440` 可先集成。若已纳入批领，取消该单项规则应只恢复共享报价内的发券条件，避免复制两份结算。
2. 首人救援 `5430710` 依赖已修复的生产报价以判定普通恢复可行性。独立撤回时同时移除 Action、详情入口及资格用例，既有居民资产仍是标准 schema 5。
3. 批领模型 `bc6a659` 提取共用生产结算。批领 UI `60ed82e` 可以单独撤回或由 Presentation V2 替换。撤回模型前先撤回调用入口。保留单房收取、写入队列和冲突提示。
4. 经营与事务回归 `8969be3`，入口实验 `42b2a91`，可分别审核。整套回滚按提交逆序，并还原对应版本的静态包。已结算的合法资产保留在存档。

**合入后续 schema 6 时的验证点。** 批领与单领应共用 PR #34 的房间战况查询，交战房间两条入口都拒领。首人救援要把待结算外袭、战利品 `claimRaidReward` 取得的建设券及 schema 6 的入口接待状态纳入普通恢复路径。新增待领战果足以补到 90 券的拒绝用例，并复测多房推进途中的预览失效。表现层保留各自的音效与渲染订阅，由同一正式 Action 和已提交结果驱动。上述为后续集成条件，本包的运行协议为 schema 5。

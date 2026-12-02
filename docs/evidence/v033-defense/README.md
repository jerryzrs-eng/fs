# v0.3.3 外部入侵与前哨防御验收

本候选版以 #28 的最终源码 `cd093c6` 和已合入的 #33 契约为基线。Classic 提供预警、攻门、调防、交战和领取战果入口。双表现层的 #32 仍由 Codex 2 单独集成。[核心模型 PR 和当前 CI](https://github.com/jerryzrs-eng/fs/pull/34/checks) · [表现接口及分工](../../V033_DEFENSE_HANDOFF.md)

## 生产入口实录

[连续录像（WebM，956×440，47 秒）](gate-defense.webm) · [交战截图](gate-frame.png) · [逐秒提交状态](timeline.json)

录像使用 Production 构建，从设置导入 schema 6 预警存档，剩余预警为 2 秒。守卫持长明辉光器，一名 16 HP 的掠夺者攻门。模拟第 22 秒门体归零，第 28 秒击退敌人，守卫剩余 96 HP，生成 35 券和一件待领装备。时间线中的 gateHp 为本场遇袭记录；显示门体读 gateDefenseStatus，外袭结束时恢复满值。用 DEFENSE_EVIDENCE=1 运行 landscape-chromium 的 defense.spec.ts 可重录。

## 自动化验收

| #33 用例 | 可重复检查 |
| --- | --- |
| E01–04 满岗、接待、升级、床位 | entrance.test.ts 和 raids.test.ts 检查合法招募、满床拒绝、待分配高魅力、各级工位、差一券、报价重放与设施约束。 |
| E05–07 破门、资格、调防、升级锁 | raids.test.ts 覆盖零攻门压力、三个门级、孕妇儿童避险、换装、增援、撤离、两房伤亡、复活和全阶段升级锁；defense-operations.test.ts 覆盖火灾与内部事故并存及停工恢复。 |
| E08–10 迁移与恢复 | defense-migration.test.ts 含旧档 CRC、合法门厅超员、各阶段逐秒导出导入及反例；defense-operations.test.ts 模拟多日离线。raids.test.ts 另覆盖双梯井、联合房、断路、施工重定向和移动预算。 |
| E11 并发和回滚 | storage.test.ts 使用独立 IndexedDB 客户端争抢最后岗位及领奖，注入招募、调岗、升级、破门、领奖写盘失败。 |
| E12 Classic 表现 | Playwright 从正式设置导入，在警报期间换装和调防，破门后验证战斗，停止测试服务器后重新打开并领取战果。测试包含三档动画与画质、956×440、740×360、440×956 锁竖屏和 QA 专用命令隔离。 |

运行 `npm test`、`npm run typecheck`、`npm run build`、`npm run build:test-console`。生产浏览器执行 `npm run test:e2e`，QA 执行 `npx playwright test --config playwright.console.config.ts`。CI 逐任务保留 Linux Chromium、WebKit 与 Windows Chromium 的实际结果。源码中的 schema 0–5 样本继续独立验证，QA 与 Production 继续使用不同的本地库。

## Codex 3 对照

`node research/defense/run.mjs` 运行 320 场固定种子对照。每组使用种子 1–32、两名掠夺者、10 名在册居民。一组固定两名守卫隔离门体收益，另一组填满各级岗位，分别使用徒手与信标短铳。其余居民待命。时间为正式外袭模型秒，未计入生产、自然回血和同时发生的内部事故。[可复跑脚本](../../../research/defense/run.mjs) · [逐组结果](../../../research/defense/guard-comparison.csv)

| 入口等级 | 预警至突破 | 满岗人数 | 满岗徒手平均交战 | 满岗信标短铳平均交战 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 40 秒 | 2 | 63.7 秒 | 12.1 秒 |
| 2 | 50 秒 | 4 | 33.2 秒 | 6.5 秒 |
| 3 | 65 秒 | 6 | 22.9 秒 | 4.5 秒 |

固定守卫数量和装备后，三档门体只改变准备时间。320 场均获胜且无阵亡。300/900 券仍为候选费用，长期建设券回收时间、低血量守卫、迟响应、其他房间停产成本及多事故经济压力留给 Codex 3 独立研究。[数值审计](https://github.com/jerryzrs-eng/fs/pull/31)

## 待人工验收

维护者在 iPhone 实机复核警报到调防、连续招募、锁竖屏触控、切后台与云端覆盖更新后的旧档恢复。Codex 2 接入三级入口原画、大门动画、移动与破门特效和音效，再验证低动态及静音表现。发布与云端部署由维护者另行安排。

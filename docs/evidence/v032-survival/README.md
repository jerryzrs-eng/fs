# v0.3.2 房内战斗与医疗验收

历史人口达到 10 人可建医疗室。安排智力较高的居民工作，领取医疗包后，在居民档案治疗伤员。出现红色生物入侵警报时点进房间，查看敌群生命、调入增援或撤离居民。每两秒结算一轮，居民先行动，仍存活的敌人再反击。徒手、普通、稀有和传奇武器使用装备查询给出的伤害区间。页岩螨有 5 点生命、反击 1–2；辉尘蛾有 12 点生命、反击 2–4。阵亡居民可在档案用 90 建设券复活。

## 实际游玩录像

[连续 Production 录像（WebM）](room-battle.webm) · [战斗片段（GIF）](battle-preview.gif) · [与画面同时采集的模型和场景记录](battle-samples.json)

录像时长 29.28 秒，956×440、25 fps。采集时记录的入口 JS SHA-256 与 Production ZIP 中的文件逐字节校验一致。录像通过设置导入固定交战场景。玩家在警报中选定房间，调派居民，随后镜头保留在现场。录制期间模型使用正常前台时钟；画面可见持械与徒手守卫、受击、敌人退场、警报解除和伤员档案。要独立试玩，可在源码目录运行 `node tests/fixtures/fresh-save.mjs survival-v5 > survival-now.json`，再从设置导入。[可导入黄金档](../../../tests/fixtures/saves/survival-v5.json)

[房间警报与敌群](room-alert.png) · [交战近景](room-battle.png) · [伤员档案](survivor-care.png) · [锁竖屏调派](battle-portrait.png) · [原创医疗室、角色与敌人动作源稿预览](art-poses.png)

## 测试包与复现

两包均从完整游戏源码提交 `5e42f6f0e65841e1fee6e222d0fe795ae10b8cb7` 的干净 Git 归档构建。分别执行 `npm ci`、`npm run build`、`npm run build:test-console`，运行 `python scripts/package.py --variant production` 和 `python scripts/package.py --variant qa` 即可复现。ZIP 固定条目顺序、时间和权限。验收时逐项比对了文件名和内容，并检查全部运行文件收录在各自的 Service Worker 清单中。

| 双版本下载 | 文件数 | 字节数 | SHA-256 |
| --- | ---: | ---: | --- |
| [Production](../../../delivery/ridgepost-v0.3.2-production.zip) | 85 | 722972 | `03eee8a9921b16c5419fdbf7b7ce0ccc08c77f3f39f3a96159f0bfdef8efe7f6` |
| [QA](../../../delivery/ridgepost-v0.3.2-qa.zip) | 88 | 732222 | `3a3fa85cc461571bd66e12a964a8f5faeafd46eed837250718ca4dea0fb02f89` |

分别解压到独立目录，从含有 index.html 的目录启动本地静态服务。Production 可使用 `python3 -m http.server 8310 --bind 127.0.0.1`，QA 可将端口改为 8300。Windows 可用 `py -3` 代替 `python3`。浏览器打开对应 localhost 地址。QA 测试台可指定房间、敌种和数量，设定生命，增减医疗包，生成装备；生命调至零会执行模型的死亡清理。调高死者生命需通过复活流程。QA 与正式版的 IndexedDB 库名分离。

## 基线、迁移与运行证据

- #23 的已验收 head 为 `14b3462`，合入装备集成分支的 merge commit 为 `4a5f20f`。其历史含 #22 的 `2df1164`、v0.3.0 人口集成和先前各功能分支。#21 的独立部署记录分支另含 v0.3.0、高清渲染和装备云端发布日志。v0.3.2 的集成分支从 `4a5f20f` 起步。
- 阶段一 `513b716` 的 8 项纯战斗测试覆盖四档伤害与种子重演。阶段二 `cbdd36a` 的 6 组共 71 项模型测试涵盖增援、撤离、死亡、80% 自愈门槛、医疗室、火灾并存及 180 秒离线上限。
- 阶段三 `2b9ba1e` 的 6 组共 94 项存储相关测试涵盖未封装 v0 和 v1–v4 原信封校验、v5 敌群 ID 与生命、保存冲突、事务失败重试。迁移保留时间、种子、装备和正在发生的火灾，从零医疗包开始。[协议](../../ARCHITECTURE.md)
- 完整单元和组件回归共 19 组、196 项通过。TypeScript 和两种构建通过。正式包的 JS 已检查 QA 命令标识和独立测试库名。新 QA 面板已从真实页面验证。
- Production 浏览器从设置导入后实际操作增援、撤离、收取、治疗、复活和导出。用 IndexedDB 写入失败检验战斗死亡及复活回滚，再重新提交。测试覆盖横屏、锁竖屏、三种动画模式、三档画质与离线三天后的战斗游标。[浏览器用例](../../../tests/browser/survival.spec.ts)
- 另在 740×360 触摸配置下从两个 ZIP 的解压目录分别启动、导入交战档并等候缓存就绪，关闭页面和 HTTP 源站，重新打开同一地址。Chromium 141 和 Linux WebKit 26 共四次冷启动均恢复了相同快照、敌人 ID 和医疗库存。两种构建的存款保持独立。[离线原始数据](offline.json)

一次早期 Linux WebKit 测试在高清横屏转竖屏时关闭了页面。最终 Production 包已分别从 740×360 和 956×440 高清横屏切换到 440×956，并验证警报可操作、战斗和离线恢复继续推进。实机上仍需独立复验。

Linux 和 Windows 各平台最终 CI 计数、工作流链接见 [独立验收 PR](https://github.com/jerryzrs-eng/fs/pull/28)。触摸验证使用浏览器设备模拟。WorkBuddy 的独立验收重点为 iPhone 真机横屏与锁竖屏、主屏幕 PWA 和长时间运行中的战斗可读性；后续外部入侵及多房间防御已列入 v0.3.3。

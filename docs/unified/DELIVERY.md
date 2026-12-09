# 岚谷前哨 v0.3.3 统一候选

下载一个包，解压后在含 `index.html` 的目录执行 `python3 -m http.server 8300 --bind 127.0.0.1`，打开 `http://localhost:8300/`。Production 用于正常经营，QA 有独立数据库和「设置 → 高级设置 → 测试控制台」。设置一级页显示 v0.3.3、Build a33e38a，QA 另有 QA 标记。[Production ZIP](../../delivery/ridgepost-v0.3.3-production.zip) · [QA ZIP](../../delivery/ridgepost-v0.3.3-qa.zip)

|交付标识|校验值|
|---|---|
|统一模型基线（#34）| `9182d7eba3eee76d3717deb805e812dcfc2d5173` |
|Production 与 QA 实际构建源码| `a33e38aa661b3c7935d1f76b0c82053e23c4df48` |
|Production，146 个文件| `137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d` |
|QA，149 个文件| `9d68c9d0990ca0f4f4d23d24e85e8107c63b7f7029bfe0b4f210d458d5dddbea` |

本轮稳定性报告记录两个原始包、复现与无效修复、最终候选、同址升级回退及未定因风险。最终各作业与逐帧数据见 PR #38 的交付说明。[稳定性报告](WEBKIT-STABILITY.md) · [PR #38](https://github.com/jerryzrs-eng/fs/pull/38)

## 此前统一集成交付的验收记录

上一轮从 `9a08a64` 的干净 Git 归档构建。CI 的两份 ZIP 分别与交付文件逐字节相同。Linux Chromium 和 WebKit 分别从两个解压后的包启动、切到 V2、停止源站、冷启动、读取全部离线资源并逐文件计算哈希，再切回 Classic 对照整个经营 State。[构建清单](../../delivery/v0.3.3-unified.json) · [包验证 CI](https://github.com/jerryzrs-eng/fs/actions/runs/47051479313) · [本地原始记录](../evidence/unified/archives.json)

首次启动使用 Classic。在「设置 → 表现层 → 游戏表现」切换 Presentation V2；音频在两个模式均可用。首人救援、批领、驻防、伤亡和战果只经过一套业务时钟与事务系统。三级地表门体和敌人移动均从正式外袭状态取值。[同档状态逐字段对照](STATE-PARITY.md) · [原声外袭实录、三级门截图](RAID-VISUALS.md)

## 统一集成基线的 CI

交付包提交 `fbf947a3c28d2efe6507841f1361d40ac7f96878` 的 15 个作业全部通过，包括 9 个功能及构建作业、5 个压力作业和 1 个双包复建与离线验证作业。Linux 各模式均为桌面 Chromium 55 通过/15 跳过，横屏 Chromium 63/7，横屏 WebKit 61/9。Windows Chromium 每种模式 55/15。跳过项受浏览器、方向、触控和专用录像条件限制。正式入口专项使用上表的固定 ZIP。[各平台原始作业及计数](../evidence/unified/browser-jobs.json)

## 经营与回归

- schema 0–5 原始存档、schema 6 五个外袭阶段以及完整主槽、备份和修订号均有校验。两个实际旧 Production 安装分别完成同源覆盖、新 SW 接管和停服冷启动。[迁移报告](MIGRATION.md) · [旧包覆盖回归](UPGRADE-REGRESSION.md)
- 满 8 床全员阵亡、83 券、占房电站待领 8 券时，救援及常规复活均不可执行。敌群离开后余额仍为 83；实际领取一次升至 91，常规复活一人后剩 1 券。另验 55+35 战果、满仓未领装备、两窗口竞争及事务失败重试。[救援回归](ECONOMY.md)
- 建造、拆合、人口、七维训练、装备、医疗、内外两类战斗和切换均有正式入口回归。289 项模型、组件及存储测试和 15 项 QA/发布浏览器测试通过。负载诊断按场景分别记录。开发初轮曾在 Linux WebKit 的旧动画预览用例达到 65 秒上限，本地并行取样也曾使八小时模拟用例超出五秒；最终源码串行重跑该模型套件通过。[开发首轮](https://github.com/jerryzrs-eng/fs/actions/runs/47011318516) · [交付包提交功能 CI](https://github.com/jerryzrs-eng/fs/actions/runs/47051479058)
- 游戏音频包括外袭接近、攻门、破门、受击、修复和领取。设备混音独立于存档。进入后台、恢复、拒绝音频设备、写盘失败与重复输入均有专项。[音频报告](AUDIO.md)

## 验收边界

三平台各 14 组压力数据与 Linux 两次 96 人、15 分钟长跑取自实际交付 ZIP。高清快速移动外袭 V2 的 P95 分别为 Linux Chromium 16.8 ms、Windows Chromium 66.6 ms、Linux WebKit 140 ms。WebKit 长跑 P95 为 70 ms，52.44% 的间隔超过 50 ms。保留 Classic 默认。使用 `disablePresentation=audio,actors,scene,art` 中的任意子集可单独停用对应适配器。WebKit 标牌共享默认关闭，可用 `roomCaptions=on` 单独实验。[三平台数据](PERFORMANCE.md) · [WebKit 专项](WEBKIT.md) · [压力 CI](https://github.com/jerryzrs-eng/fs/actions/runs/47051479077)

iPhone 帧率、温升、耗电、真实锁屏及系统音频中断等待真机取样，#28 的人工签署亦独立跟踪。回退旧 schema 5 包需要升级前存档。统一 PR 以 #34 的分支为比较目标，供维护者核验 schema 6 上的集成差异。[WorkBuddy 升级、回退和人工验收清单](WORKBUDDY.md) · [来源与共同祖先](INTEGRATION.md)

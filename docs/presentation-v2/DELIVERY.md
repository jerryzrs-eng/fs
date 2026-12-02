# Presentation V2 候选交付

在前哨设置中选择「游戏表现 → V2 · 候选」。首次启动使用 Classic。下载包解压后可按仓库首页的本地 HTTP 启动命令游玩；QA 和 Production 分别使用各自的存档库，同一包中的 Classic 和 V2 共享同一份存档。生产版可通过设置导入既有存档。[Production ZIP](../../delivery/ridgepost-v0.3.2-presentation-v2-production.zip) · [QA ZIP](../../delivery/ridgepost-v0.3.2-presentation-v2-qa.zip)

|交付项|固定版本|
|---|---|
|#28 交付源码基线|5e42f6f0e65841e1fee6e222d0fe795ae10b8cb7|
|本次两个 ZIP 的源码|b728cd13c64bec40427991313efd8cfb714bd487|
|Production，135 个文件，SHA-256|0d3c1f84680506086dddca4044a39135a6dcf12cd0a64bbe11c5764387fcbe31|
|QA，138 个文件，SHA-256|dab000206efa22c1240a61d8c1deb0b1f0553c98a5f9317cf7d5b6482c679aea|

从固定源码的干净归档执行 npm ci，200 项单元及组件断言通过，TypeScript、生产与 QA 构建通过。在候选工作树再次构建并打包，两份 ZIP 分别逐字节复现。实际解压两个 ZIP，逐文件比较构建目录。在 Linux Chromium 141 和 Linux WebKit 26 上，四次停止源站、关闭页面、重新打开 V2 均成功，完整经营状态一致，50 个候选资源路径可离线读取。[离线包原始核验](../evidence/presentation-v2/package-checks.json)

## 正式入口与 CI

交付源码的双构建、QA 端到端 5 项、Linux 三个 Playwright 配置及 Windows Chromium 均通过。Linux 上按 Classic 和 V2 各运行同一套用例，每轮桌面 Chromium 47 通过/12 跳过、横屏 Chromium 56/3、横屏 WebKit 54/5；每轮共 157 通过、20 跳过。Windows Chromium 47 通过/12 跳过。数字包含原有预览页组件用例和正式入口测试；平台、横屏专用及独立录像采集有各自运行条件。在最终 Production 入口，Linux Chromium 和 Linux WebKit 各自完成 45 个检查点的 Classic/V2 逐字段对照，跨引擎存档哈希也全部相同。[两种引擎的逐检查点记录](../evidence/presentation-v2/STATE-PARITY.md) · [全量回归 CI](https://github.com/jerryzrs-eng/fs/actions/runs/46858967321) · [最终包三平台矩阵与长跑 CI](https://github.com/jerryzrs-eng/fs/actions/runs/46858967364)

## 发布判断

候选提供完整游戏及独立回退开关。建议维持 Classic 默认。最终 Production 在三平台各跑完 12 组压力病例。96 人、740×360、DPR 3 快速移动时，Classic/V2 绘制间隔 P95 为 Linux Chromium 33.2/33.3 ms、Windows Chromium 16.8/33.3 ms、Linux WebKit 139/143 ms。三套采样的入口 JS SHA-256 与 ZIP 完全相同。按镜头投影尺寸调整人物纹理后，实测 96 人远景人物表面从 10.35 MiB 降至 2.47 MiB，近景恢复 3×，主画布维持 DPR 3；移动长帧仍有反例。各组原始记录保留对应源码或实际入口哈希。[三平台压力、两次 15 分钟长跑及内存对照](../evidence/presentation-v2/perf/README.md) · [最终人物调整及 ABBA 配对样本](ACTORS.md)

两次长跑均为 96 人、多楼层、真实经营会话。Linux WebKit 在关闭候选缓存后仍有较高的进程 PSS，现有采样能区分可观测应用缓存、Canvas 估值、PCM 及 Chromium JS 堆。WebKit 内部分配器、合成器和系统回收时机仍需设备级取样。iPhone 的温升、耗电、系统音频中断、真实锁屏及主屏幕恢复留待人工验收。[人工清单及逐阶段切换/回滚](ACCEPTANCE.md)

在最终 Production 中，以固定业务时钟连续切换 Classic → V2 → Classic 共 12 轮。每轮比较完整经营状态哈希、缩放、每个房间的屏幕坐标、画质、动画和世界画布数。Chromium 的窗口、文档、世界和面板上注册的事件类型与数量均回到初始值，setInterval 的注册次数保持不变。[切换核验数据](../evidence/presentation-v2/switches.json)

## 回归及阶段记录

|阶段|验证与评审资料|
|---|---|
|基线与边界|[五个 PR 的完整来源 SHA、业务/视觉/音频时钟、输入和存储所有权](ARCHITECTURE.md)|
|音频|[接入的事件、首次手势、写盘失败、导入和后台恢复](AUDIO.md)|
|人物|[正式装备映射、四种研究方案的取舍、动作条上限与失效降级](ACTORS.md)|
|场景|[同一相机逐像素验证、建造/合并/升级/拆除失效与后台释放](../PRESENTATION_SCENE.md)|
|资源预算|[统一上限](../../src/presentation/budget.ts) 与[逐浏览器运行数据](../evidence/presentation-v2/perf/)|
|候选美术|[源稿、生成器、辉尘蛾、仓库及医疗室资源和失败实验](ART.md)|
|切换与回退|[设置和单项启动开关、设备验收顺序](ACCEPTANCE.md)|
|全量联调|[生产入口经营、装备、家庭、训练、火灾、增援撤退、医疗与复活逐字段对照](../evidence/presentation-v2/STATE-PARITY.md)|
|性能及稳定性修复|[96 人原始数据及失败实验](../evidence/presentation-v2/perf/README.md)，[动作条实测](ACTORS.md)，[音频恢复竞争与修复](AUDIO.md)|
|最终打包|[独立 ZIP 解压与冷启动原始记录](../evidence/presentation-v2/package-checks.json)|

[96 人总览](../evidence/presentation-v2/perf/media/chromium-v2-overview.png) · [居民持械近景](../evidence/presentation-v2/actors/chromium-equipped.png) · [医疗与战斗截图](../evidence/presentation-v2/art/chromium-battle.png) · [59.52 秒生产入口连续录像](../evidence/presentation-v2/perf/media/chromium-v2-continuous.webm)

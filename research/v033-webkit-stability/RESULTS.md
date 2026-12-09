### 最终采证提交的结果

交付头 `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393`，构建源码 `a33e38aa661b3c7935d1f76b0c82053e23c4df48`。21/22 作业通过（8/9 功能；1/1 成品；5/5 三平台压力；7/7 DA 与镜头专项）。保留前一组同包的原始失败及中间候选失败。

**唯一失败为 Linux WebKit V2 装备回放。** 该用例使用 CI 从同一运行时代码重建的 Production 页面。查询确认服装已交回库存后，13:57:49.022 UTC 再开居民名册，内核在同一秒记录到 WPEWebProcess 的 SIGILL。官方 Ubuntu 24.04 WebKit 2215 库在日志偏移 0x56c8169 对应原生 UD2 陷阱，剥离符号的发行库未给出源行或调用栈。另一次 SkiaGPUWorker 段错误出现在 14:02:59 的人口用例结束时。前者定位到了内容进程终止，仍未识别触发原生陷阱的应用条件；早一轮的 Classic 镜头崩溃没有同等信号证据。

使用相同 Ubuntu WebKit 二进制、隔离的 ICU/JPEG 依赖、Debian 宿主与正式 ZIP，原装备用例的旧 V2、候选 V2、候选 Classic、候选 V2 关闭人物模块四组均通过。此前失败继续计入最终 CI。没有跳过或放宽断言。[失败作业及步骤](https://github.com/jerryzrs-eng/fs/actions/runs/48317261838/job/148349906044) · [Playwright trace 与内核原始记录](https://github.com/jerryzrs-eng/fs/actions/runs/48317261838/artifacts/16293403444)

Linux Chromium、Windows Chromium、Linux WebKit 的正式 ZIP 回放分别检查 66 个完整 State 对照点，其中建造 10、人口与训练 15、生存与医疗 20、外袭 21，各点 Classic/V2 摘要相同。[最终 WebKit 对照收据](https://github.com/jerryzrs-eng/fs/actions/runs/48317261838/artifacts/16293742137)

|Linux 96 人 15 分钟|绘制间隔数|P50/P95/P99 ms|>50 ms|切 Classic 后进程树 PSS MiB|
|---|---:|---:|---:|---:|
|DA V2 第 1 轮|29555|29/38/49|0.87%|1261|
|DA V2 第 2 轮|33178|26/34/43|0.51%|1349|
|DA V2 第 3 轮|25318|34/46/60|2.88%|1255|
|DA Classic|20256|43/57/74|17.08%|—|
|含外袭预警的 V2|34246|24/34/43|0.45%|1277|
|同外袭档 Linux Chromium V2|53828|16.7/16.7/16.8|0.01%|626|

96 人高清外袭高速移动，Linux Chromium / Windows Chromium / Linux WebKit 最新 P95 为 **16.7 / 33.4 / 56 ms**。经营档相同顺序为 **16.8 / 33.3 / 58 ms**。WebKit 原始交付的外袭移动为 140 ms，含外袭预警长跑为 70 ms。真实 DPR 按每窗断言。WebKit 切回 Classic 的显式候选视觉缓存为 0，保留进程树读数用于后续比较。

失败病例的四组固定远端镜头对照均通过。旧 Classic、候选 Classic、候选 V2、候选 Classic 关闭音频的移动 P95 为 26、26、21、26 ms，均使用相同 96 人输入、省电、DPR 1。内核信号日志这轮为空，runner 未暴露 cgroup v2 计数。保留 8581229 的失败记录及缺失的故障时间点 current。另一个通过的 Classic 全量作业在 UTC 13:55:40 记录到 SkiaGPUWorker 的段错误和 SIGSEGV，与批领/离线冷启动用例结束处在同一秒。该记录属于另一台 runner 和另一用例，没有失败镜头病例的原生栈，尚不足以认定同一根因。[带内核原始记录的 WebKit Classic 作业](https://github.com/jerryzrs-eng/fs/actions/runs/48317261838/job/148349905766)

DA 合成恢复在本地和最终远端分别 15 ms、1 ms 返回，远端随后可操作设置和经营时钟。真导航/返回、提交后强杀、独立冷读通过。原审计文字配置、双核亲和的补验，旧包三分钟在 pagehide 后快照阻塞并被原看门狗终止，候选同一脚本保存三个完整分钟并完成恢复。三档画质、外袭跨房/层、建造训练医疗、失败事务、旧档、离线、两种表现全字段均列入功能和成品验收。

**交接决定**　可进入 DA 第二轮。维护者签核前建议将该包保留在单独的测试安装；若维护者决定按平台分批发布，Linux WebKit 与 iOS 保留在验收范围，Chromium 可独立评估。维持 Classic 默认，暂不做自动降级。iPhone Safari 与主屏幕、锁屏/前后台、音频中断与路由、发热、电耗、持续帧率待真机。

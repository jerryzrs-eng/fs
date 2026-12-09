# v0.3.3 发布前 WebKit 稳定性复验

候选 Build **a33e38a**，schema 6，Classic 首次启动默认。正式游戏改动分为 `bfc53dd` 的场景挂起、资源控制与只读诊断，以及 `a33e38a` 的原生音频设备生命周期。两份成品与构建源码对应关系见清单。最终 CI、三平台数据及 DA 交接入口列在 PR 顶部。[包清单](../../delivery/v0.3.3-unified.json) · [PR #38](https://github.com/jerryzrs-eng/fs/pull/38)

## 输入和证据边界

从固定 `4a563b0` 回读 Production 并校验；上一轮未提交的专项源码和替代输入实验均找回。原包包含 96 居民、183 房间、3 处火灾和 2 处房内入侵。两个 DA 包附的输入逐字节相同。原始审计 ZIP SHA-256 为 `0a1c1077012c6030dcece368a3c51d394a308820362bd8c8f0ed4ecb22e3a18b`，补验包为 `e4206e66f9e81757b9fe049b09afd0eae3c2375a9ede0e0622a24ae2ec4ae6a2`，存档为 `794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997`。两个故障瞬间各自完整的 current 槽缺失；带外袭的统一性能样本另行标注。[DA 固定档案及清单](https://github.com/jerryzrs-eng/fs/tree/69cbe47b533dc800a76d87276bfd4cb0baf1589b/research/v033-independent-audit)

## P0 挂起后无法交互

以下为同一工作站 Linux WebKit 26.0、同一输入、实际 ZIP 的记录。DA 脚本先运行三分钟，中间有拖镜头和切换画质、表现层，随后测试设置、岗位、读档和业务时间。基线及最终合成复测的 case.mjs 均来自同一原包，保留 18 秒看门狗。工作站 cgroup 4 CPU、16 GiB，DA 的 2 CPU、8 GiB 与 GitHub runner 分开比较。

|实验|挂起、恢复与后续操作|独立进程冷读|
|---|---|---|
|原交付、DA 原脚本|进入 dispatch-pageshow，超时|通过|
|原交付、加监听器边界探针|进入 AudioContext.resume()，原生调用在 18 秒内没有返回|通过|
|原交付、仅禁用音频|派发、设置、岗位和时钟全部通过|通过|
|中间候选、仅延后原生 resume 并暂停画面|派发约 2 ms 返回，下一步 world-ready 在 12 秒内无响应|通过|
|最终候选、全部模块开启|派发 15 ms；随后界面、岗位和经营时钟均通过|通过|
|最终候选、真实导航离开并返回|浏览器派发可信生命周期事件，返回后读档、设置及经营推进通过|通过|
|最终候选、提交后强制终止浏览器|修订 7，岗位由 r25 变为 r39|新进程核验完整已提交内容|

原版在补充的三分钟旧长跑中保存了前三分钟记录，随后看门狗终止浏览器。本轮没有复现 DA 首次实验中保存第一分钟后页面自行崩溃；缺失崩溃转储和现场 current 时，原因仍未知。单独的小音频图也能完成 suspend/resume，完整游戏的原生调用边界证据不能外推至所有 WebKit 音频上下文。[原始逐步记录、失败轮及探针补丁](evidence/webkit-stability/)

### 修改及资源证据

- 合成 pagehide 时文档仍显示 visible。此前 Scene.update 提前返回后，Phaser 的 Canvas 渲染仍在运行。上一轮替代输入在隐藏后的 1.2 秒计到 11,676 次 drawImage。候选显式休眠 Phaser 主循环，取消待唤醒帧，恢复时在下一可见绘制帧唤醒，避免在监听器中同步渲染。重复通知幂等。DA 输入 DPR 3 两次挂起窗口均为零绘制、零候选缓存、零声部；实际 backing 保持 2868×990。[逐阶段采样](evidence/webkit-stability/candidate-dpr3.jsonl)
- 隐藏时在现有房间和敌人对象上解绑候选纹理，再释放资源。高人口减少同状态的表现同步及快速移动期间的分块烘焙。画质和实际 DPR 保留；effects 开关只控制候选装饰烟尘/火星，房间危险提示继续显示。
- 混音器在隐藏时停止声部、使旧请求无效、释放解码缓存并关闭旧音频图。恢复时等待关闭完成，在新图上按当前已提交状态重新建立循环。若浏览器要求用户手势，后续真实触摸可重新解锁。瞬时事件沿用已提交游标。游戏存档、业务时钟、经济与战斗规则沿用基线。
- 工作站的高 DPR 短窗口也出现变慢：740×360、DPR 3、96 人 V2，移动 P95 经营 100 → 115 ms，外袭 91 → 103 ms，两次各有 34–45 条绘制间隔，且工作站存在并行探针。统一隔离 runner 的测量另列在 PR。应用显式候选缓存、音频 PCM、共享源纹理、Canvas 像素与进程树 PSS 分列；最后一项包含分配器及浏览器图层，未取得可归因泄漏的证据。[修复前](evidence/webkit-stability/baseline-matrix.json.gz) · [修复后](evidence/webkit-stability/candidate-matrix.json.gz)

### 生命周期覆盖

Linux WebKit 的真实离页/返回、进程终止和冷启动分别使用 DA 原方法。合成 pagehide/pageshow 期间文档仍 visible、事件 isTrusted 为 false。桌面 Chromium 通过真实标签激活，在保持原文档的情况下观察到可信 hidden/visible，控制器挂起后恢复、声音回到 running。自动化 GTK MiniBrowser 在开另一窗口、最小化后仍报告 visible。另以相同 WebKitGTK 库直接在 GtkStack 中切换可见页面，96 人状态收到可信 hidden/visible，场景与时钟挂起并恢复。一次未能确认焦点的鼠标操作后音频仍 suspended；显式将焦点还给游戏并记录可信 pointerup 后，新音频图 resume 返回 running。[原生 GTK 驱动](evidence/webkit-stability/gtk-view.py) · [焦点与音频调用记录](evidence/webkit-stability/gtk-view-and-gesture.jsonl) · [未解锁的对照](evidence/webkit-stability/gtk-no-focus.jsonl) iPhone 锁屏、系统杀进程、音频路由变化、来电和 Safari/主屏幕应用切换仍需真机。[Chromium 标签记录](evidence/webkit-stability/desktop-tab.json) · [WebKit 最小化记录](evidence/webkit-stability/webkit-window.json)

## P1 跨房和其他不固定位置的超时

旧远端外袭检查点期望从 1800000054000 前进至 1800000058000；前几次读到旧游标，随后一次采样未返回。已有素材不足以判定业务时钟停走、事务失效、寻路错误或 runner 资源耗尽。新诊断记录墙钟、已提交游标、最后落盘游标、IDB 阶段/耗时、待处理事务、可见性、休眠标志、表现层、定时器延迟、外袭阶段和群组位置。等待期间只采样小游标；达到原来的精确时间后仍比对整份 State。8 秒断言保持，失败保留页面异常、进程及最近采样。发布入口可加 `diagnostics=1` 读取 `window.__clockDiagnostics()`。

独立 #40 在旧档第二次导入时页面已关闭，另一次首次启动卡在布局断言；失败点和 #38 并不固定。两版本共用场景生命周期和音频路径，仅凭超时无法指认同一根因。此次未引入 #40 的 schema 或游戏改动。中间候选的 Linux WebKit 全量还在三天恢复和一次成长用例失败，保留原作业供比较。[#38 旧时钟轨迹](evidence/parity/) · [中间候选全量](https://github.com/jerryzrs-eng/fs/actions/runs/48296632237) · [#40 固定输入](https://github.com/jerryzrs-eng/fs/commit/de6581dc0d39730afdb5d851920fae78dc582750)

## DA 复验、升级和回退

在干净检出、安装锁定的 Node 依赖及 Playwright WebKit 后执行下列命令。回放驱动每次校验实际 ZIP 和 DA 存档；长跑验证旧生成器产生与原包完全相同的字节。CI 在四台独立 runner 上执行三轮 V2 和一轮 Classic 15 分钟，另做全部模块及分别关闭五个模块的六轮高 DPR 试验，失败同样上传。跨房及跨层、建造、训练、医疗、生物入侵、两种表现全字段、并发/写盘失败与旧档迁移由完整回归另行验证。

```sh
git fetch --no-tags origin 69cbe47b533dc800a76d87276bfd4cb0baf1589b 2bef967ad241ec2396b1910d8ae3d8a83394270e
python3 scripts/presentation-bench/da-replay.py synthetic /tmp/v033-synthetic
python3 scripts/presentation-bench/da-replay.py native /tmp/v033-navigation
python3 scripts/presentation-bench/da-replay.py abrupt /tmp/v033-cold
python3 scripts/presentation-bench/da-replay.py soak /tmp/v033-v2 --mode v2
python3 scripts/presentation-bench/da-replay.py soak /tmp/v033-classic --mode classic
```

暂缓发布签核。可在同一安装切回 Classic；若需区分声音路径，使用 `?disablePresentation=audio`，仅切 Classic 仍会使用共用音频。强制限制模块或默认策略须由维护者决定。iPhone 帧率、温升、耗电和系统中断继续等待人工签署。[WorkBuddy 同址安装、回退与真机清单](WORKBUDDY.md)


## 同一候选包的远端测量与前台崩溃

第一组交付头 `8581229` 的 21 个作业中，完整功能 9/9、双包 1/1、DA 专项 6/6、三平台测量 4/5。DA 三轮 V2 均完成 900 秒并通过尾段挂起与恢复，Classic 对照也通过。六组模块开关全部完成。中间候选 `bfc53dd` 的同条件四轮长跑均完成 15 个采样窗口，随后卡在恢复；仅关闭音频能通过中间候选的模块二分。[完整功能](https://github.com/jerryzrs-eng/fs/actions/runs/48299473924) · [DA 专项](https://github.com/jerryzrs-eng/fs/actions/runs/48299473754) · [成品复建与离线](https://github.com/jerryzrs-eng/fs/actions/runs/48299473843)

|Linux WebKit 96 人 15 分钟|绘制间隔数|P50/P95/P99 ms|超过 50 ms|切 Classic 后 PSS MiB|
|---|---:|---:|---:|---:|
|DA V2 第一轮|27,556|31/41/53|1.23%|1,277|
|DA V2 第二轮|34,001|26/32/43|0.46%|1,300|
|DA V2 第三轮|25,375|34/45/58|2.66%|1,329|
|DA Classic|26,614|33/43/49|0.74%|全程 Classic|
|含外袭预警的独立 V2 长跑|28,994|30/39/49|0.83%|1,340|

含外袭预警的历史长跑为 70 ms、52.44%、1,206 MiB。新包在这一轮的间隔缩短、切换后 PSS 升高，候选视觉缓存实际为 0。96 人高清快速移动的 Linux Chromium、Windows Chromium、Linux WebKit 外袭 P95 从 16.8/66.6/140 ms 到 33.3/33.3/70 ms；新包经营场景分别为 33.3/33.3/56 ms。上述比较分属不同 runner，保留原始帧与样本量。[基线](PERFORMANCE.md) · [本轮全部原始数据及中间失败](evidence/webkit-stability/)

同一组远端矩阵另有一次真实页面崩溃。发生在 Classic、省电、DPR 1、956×440 的 DA 存档拖镜头时。前一静止采样画布 956×330，P95 26 ms；浏览器树 894 MiB PSS，候选缓存 0、应用显式统计 50,760,396 B、声音正在播放。原记录先报告 page crashed，随后看门狗终止该病例。此轮没有 WebContent 原生调用栈，尚不能将其归因到音频、渲染、OOM 或 DA 的首次 V2 崩溃。两种表现共用的前台路径仍有发布风险。[失败作业](https://github.com/jerryzrs-eng/fs/actions/runs/48299473818/job/148287608530) · [原始采样](evidence/webkit-stability/final-mat-linux-webkit.json.gz)

为区分首发页面崩溃与看门狗清理，新增渲染进程外的阶段、cgroup 内存事件、共享内存余量及内核终止信号采集。固定四组镜头实验，以 13 秒静止及 13 秒拖动对比旧包 Classic、候选 Classic、候选 V2、候选 Classic 关闭声音。本地四组均通过。每组使用独立进程和相同 DA 输入；远端专用作业同时保留四组结果。发布决定继续等待维护者与 DA 独立复核，单切 Classic 无法隔离本例。

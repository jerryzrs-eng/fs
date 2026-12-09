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

Linux WebKit 的真实离页/返回、进程终止和冷启动分别使用 DA 原方法。合成 pagehide/pageshow 期间文档仍 visible、事件 isTrusted 为 false。桌面 Chromium 通过真实标签激活，在保持原文档的情况下观察到可信 hidden/visible，控制器挂起后恢复、声音回到 running。自动化 GTK MiniBrowser 在开另一窗口、最小化后仍报告 visible，本次无法据此确认 GTK 桌面切后台表现。iPhone 锁屏、系统杀进程、音频路由变化、来电和 Safari/主屏幕应用切换仍需真机。[Chromium 标签记录](evidence/webkit-stability/desktop-tab.json) · [WebKit 最小化记录](evidence/webkit-stability/webkit-window.json)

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

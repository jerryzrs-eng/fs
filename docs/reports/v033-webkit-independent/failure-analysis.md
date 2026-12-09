# 失败分类与根因边界

本报告把观察分为三层：应用逻辑、浏览器原生进程、测试环境。分类依据是“是否有应用栈 / 是否跨构建与配置稳定 / 是否有宿主内核信号 / 是否可由本机直接复现”。

|观察|分类|证据|结论|
|---|---|---|---|
|旧包在合成 pagehide 后 `dispatch-pageshow` 阻塞、界面与时钟不可操作|应用逻辑（已修复）|B 归档 `listener-trace.patch`、旧包三分钟对照；本轮合成恢复通过|修复有效；本轮独立复验通过|
|隐藏期间 Canvas 仍绘制、音频声部未释放|应用逻辑（已修复）|代码差异：`game.loop.sleep()`、取消唤醒帧；本轮 WebKit 探针隐藏 `drawImage=0`、`loopRunning=false`|修复有效|
|AudioContext 在页面事件内同步 `resume()` 阻塞|应用逻辑 + 原生边界（已隔离）|本轮 Chromium 探针：旧图 close 1 次、新图创建 1 次、恢复 running；Linux WebKit 原始边界探针记录旧调用不返回|通过重建音频图规避旧原生设备会话；不等于解释所有 WebKit 音频行为|
|Linux WebKit V2 装备回放失败，WPEWebProcess SIGILL|浏览器原生进程（未定因）|内核 `trap invalid opcode`，`libWPEWebKit-2.0.so.1.7.0+0x56c8169`；无符号/无应用栈；同二进制四组对照通过|不能归因于装备业务逻辑，也不能宣布已消除|
|SkiaGPUWorker SIGSEGV|浏览器原生进程 / 测试环境|出现在另一 runner 与另一用例；Classic 作业亦有一次；无失败用例的应用栈|未与装备 SIGILL 建立同一根因；作为独立风险保留|
|两个故障瞬间的完整 `current` 槽缺失|测试证据缺口|DA 原始归档说明与清单|无法做状态差分；限制根因判断|
|Windows `abrupt` 回放无法终止浏览器|测试环境|`signal.SIGKILL` 在 Windows Python 不存在，IndexedDB 文件被占用；换 `taskkill /F /T` 后通过|不计为应用失败|
|Windows Playwright WebKit 无 `AudioContext`|测试环境|`typeof AudioContext === 'undefined'`、`typeof webkitAudioContext === 'undefined'`|本机无法直接验证 WebKit 原生音频重建；用 Chromium 逻辑探针 + Linux WebKit 归档证据覆盖|
|本机重建 Production ZIP 容器哈希不同|测试环境|146/146 条目逐字节一致，入口 bundle 哈希一致|内容一致；容器字节差异不影响发布判定|

## 为什么不能把 SIGILL 当作“偶发测试噪声”直接放行

- 它有明确的内核信号与原生库偏移，发生在交付头的正式 CI 中。
- 失败前最后一步是应用点击，但后续 `Target page, context or browser has been closed` 只说明内容进程已终止，不能定位应用调用。
- 四个受控对照通过降低“稳定由装备逻辑触发”的概率，却不提供原生陷阱的触发条件。
- 缺失故障瞬间 current，无法排除特定状态组合。

因此可以给出“风险隔离后继续 DA 验收”的建议，但不能给出“根因已明、可全量发布”的结论。

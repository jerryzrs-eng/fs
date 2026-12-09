# v0.3.3 WebKit 稳定性独立复验报告

复验对象：PR #38（交付头 `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393`，实际构建源码 `a33e38aa661b3c7935d1f76b0c82053e23c4df48`）。复验包 `f8c1166510e39af02bfa7a467b4e9ad77c0f49adb6f4fb060ae524ad84b02368`。原始 96 人故障存档 `794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997`。本文件与脚本、存档、运行证据均提交在分支 `docs/v033-webkit-independent-reverify`。

## 独立验收结论

**有条件通过**：允许进入 DA 第二轮并仅在隔离 QA 安装中继续验收；**暂缓正式发布签核**。应用逻辑侧未发现阻止发布的实质性缺陷：合成 pagehide/pageshow 恢复阻塞已消除，隐藏期间停绘与音频设备释放/重建路径成立，真实导航、强杀冷读、Classic/V2 状态一致性均通过。剩余阻断来自未能定因的 Linux WPEWebProcess SIGILL 原生进程异常和 iPhone 真机项目未验收；两者不能由本机的 Windows WebKit 回放替代。

发布条件见文末「风险隔离与发布建议」。

## 1. 采证链核对

|项目|结果|
|---|---|
|完整复验包 SHA-256|`f8c116…02368`，与用户给定值一致|
|包内 `SHA256SUMS`|192 个文件全部校验 OK|
|Production ZIP|`137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d`|
|QA ZIP|`9d68c9d0990ca0f4f4d23d24e85e8107c63b7f7029bfe0b4f210d458d5dddbea`|
|Production 入口|`./assets/index-BMro6Plk.js`，`0145619f…d713136dd8`|
|QA 入口|`./assets/index-Bm0XsEgE.js`，`5629e8a1…8736862c8a2d28226b873`|
|原始 96 人存档|`794c2909…5a3fc997`|
|清单 source|`a33e38a`（构建源码）；最终 ZIP 由纯打包提交 `fb2444` 指纹化，运行时代码未变|

从 `a33e38a` 独立检出执行 `npm ci && npm test && npm run build`：289/289 单元测试通过，生成的入口 bundle 哈希与交付包一致，Production ZIP 的 146 个条目逐字节一致。本机重建的 ZIP 容器二进制哈希不同（本地 zip 实现差异），QA ZIP 二进制哈希一致；这不改变内容级结论，也不作为发布阻断。

最终 CI 22 项：21 通过、1 失败。唯一失败为 Linux WebKit V2 装备回放；三平台矩阵、成品复建、DA 长跑与镜头对照全部通过。

## 2. 独立复验环境与方法

- 本机：Windows，Node 22.23.4，Python 3.13，Playwright WebKit 26.0（Windows 构建）。
- 回放树：`fb2444`（干净工作树；仅交付文件相对 `a33e38a` 变化），节点依赖 `npm ci` 锁定版本。
- 输入：`fixtures/large96-save.json`，逐字节等于 DA 原始故障档。
- 回放脚本沿用 DA 原 `case.mjs`/`run.py`，只把交付包与 HEAD 重新绑定到本轮包；Windows 强杀用例使用本报告提供的 `scripts/da-replay-win.py`，将 Linux `/proc`+`SIGKILL` 替换为 `taskkill /F /T`，语义相同。
- 因 Windows 版 Playwright WebKit 不暴露 `AudioContext`（`typeof AudioContext === 'undefined'`），原生音频重建无法在本机 WebKit 直接驱动；应用逻辑用同一探针在 Chromium 验证，Linux WebKit 原生证据取 B 归档的边界探针与内核记录。

执行细节见 `PROTOCOL.md`。

## 3. 96 人故障档与生命周期复验

|用例|结果|关键证据|
|---|---|---|
|合成 pagehide/pageshow|通过|`dispatch-pageshow` 返回后 `world-ready`、设置、岗位、经营时钟全部通过；隐藏期 `chunks=0, voices=0`；返回后 `lastTick` 从 `1800000186000` 前进到 `1800000187000`|
|真实导航离开并返回|通过|可信 `pagehide`/`visibilitychange hidden`/`pageshow` 事件齐全；离页读档 revision 180、schema 6、96 人/183 房；返回后可操作且时钟前进|
|提交后强杀 + 独立冷读|通过|强杀前 revision 7、SHA `d28ab6f6…fb780`；新进程冷读 SHA 完全一致，岗位由 `r25` 变为 `r39`，随后可操作且时钟前进|
|WebKit 隐藏停绘探针|通过|隐藏窗口内 `drawImage` 计数 0、Phaser `loopRunning=false`；恢复后循环与时钟恢复|
|Chromium 音频重建探针|通过|AudioContext 创建数 1→2、旧图 `close()` 1 次、隐藏期声部 0；恢复后 `contextState=running`、声部恢复，经营时钟前进|

上述冷读、恢复和时钟前进均来自本轮独立运行，不是引用 B 的报告。

## 4. 15 分钟 WebKit V2 长跑与 Classic 对照

四轮均顺序执行、跑满 900 秒、退出码 0、0 errors；每轮 16 个采样窗（15 个分钟窗 + 恢复后尾段）。P50/P95/P99 为全部绘制间隔汇总值。

|轮次|模式|绘制间隔数|P50/P95/P99 ms|>50 ms|隐藏 chunks/voices|切 Classic 时候选缓存|errors|
|---|---|---:|---:|---:|---|---:|---:|
|v2-1|V2|53,841|16/27/31|0.12%|0/0|0|0|
|v2-2|V2|53,829|16/27/31|0.12%|0/0|0|0|
|v2-3|V2|53,867|16/27/31|0.13%|0/0|0|0|
|classic|Classic|33,365|28/33/36|0.21%|0/0|不适用|0|

本机 Windows WebKit 的绝对帧间隔低于 B 在 Linux WebKit 记录的 29/38/49 等数值；两者 runner、内核与 DPR 不同，不能横向替代，但“三轮跑满且无隐藏绘制/无错误”的结论独立成立。Classic 对照的 P95 33 ms 高于 V2 的 27 ms，与 B 的 Classic 较慢趋势一致。

## 5. 状态一致性

对归档中四组最终运行（WebKit Classic、WebKit V2、Linux Chromium、Windows Chromium）逐点重算：每组 66 个检查点（建造 10、人口与训练 15、生存与医疗 20、外袭 21），以 WebKit Classic 为基准，V2 与两个 Chromium 组的 `sha256` 和 `lastTick` 差异均为 0。`scripts/verify-evidence.py` 可离线重放该核对。

## 6. CI 失败项与 WPEWebProcess SIGILL

- 失败时刻：2026-12-09 13:57:49.022 UTC，装备用例在查询服装已交回库存后再次点击居民名册；内核同秒记录 `WPEWebProcess[6174] trap invalid opcode`，位于 `libWPEWebKit-2.0.so.1.7.0` 偏移 `0x56c8169`。
- 该偏移对应发行库的原生 UD2 陷阱；库无符号，归档未提供源行或应用调用栈。Playwright trace 只显示后续 `Target page, context or browser has been closed`。
- 另一次 `SkiaGPUWorker` SIGSEGV 出现在 14:02:59 UTC 的另一用例/另一 runner；Classic 作业在 13:55:40 UTC 也出现同类 Skia 段错误。两者与装备 SIGILL 没有同一进程栈证据，不能合并为同一根因。
- B 的对照脚本在相同 Ubuntu WebKit 二进制与隔离依赖下，旧 V2、候选 V2、候选 Classic、候选 V2 关闭人物模块四组装备回放均通过（退出码 0）。
- 本轮独立在 Windows WebKit 26.0 上重跑同一装备用例，候选 V2、候选 Classic、候选 V2 关闭人物模块三组均通过（33.0 / 32.6 / 34.2 秒，退出码 0）。这与 B 的四组对照一致，说明失败不可稳定归因于装备业务逻辑，但也**不能证明** Linux WPE 原生异常已消失；本机不是 WPE 构建，无法取得同一原生栈。
- 两个故障瞬间的完整 `current` 槽缺失，无法回放前后状态差；这是证据缺口，不是应用已通过的证明。

分类：应用逻辑故障未复现；浏览器原生进程异常仍未定因；测试环境差异（Windows 无 AudioContext、审计脚本 SIGKILL 不兼容、CI runner 与本机内核/依赖不同）已单独隔离。

## 7. 风险隔离与发布建议

1. 维持 Classic 默认，不启用自动降级到 V2；QA 控制台仍在 `设置 → 高级设置 → 测试控制台`。
2. 仅将当前包部署在同址隔离 QA 安装供 DA 第二轮；切换前备份 schema 6 存档，回退只回到已验证的旧版本，避免同源降档造成 SaveVersionError。
3. Linux WebKit 与 iOS 保留在验收范围；在获得 SIGILL 源因、可复现条件或平台级隔离前，不做全平台正式发布。
4. iPhone Safari/主屏幕、锁屏与前后台、系统音频中断与路由、发热、电耗、持续帧率必须人工签署。
5. 若必须按平台分批，Chromium 可独立评估；Linux WebKit 与 iOS 继续暂缓。

## 8. 证据与复现

- `scripts/verify-evidence.py`：离线校验复验包、内部清单、成品/入口哈希、96 人存档和 66 点状态一致性。
- `scripts/da-replay-win.py`：Windows 兼容的强杀冷启动回放包装。
- `scripts/audio-lifecycle-probe.mjs`：AudioContext 重建、隐藏停绘、时钟恢复探针。
- `fixtures/large96-save.json`：原始 96 人故障存档。
- `evidence/`：本轮生命周期、探针、长跑日志与上游失败原始记录。
- 上游完整包仍以 `13bd168abf8a8de4f074686c954a21d5aac4a599` 归档为准，本报告未复制大体积 trace/ZIP。

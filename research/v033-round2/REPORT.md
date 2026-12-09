# 岚谷前哨 v0.3.3 第二轮 WebKit 独立验收

**签核范围为 PR #38 的固定交付物。全平台发布暂缓。** 原 96 人挂起阻塞在本轮固定方法下通过，存档、经营时钟和双表现层状态的定向回归通过。正式 CI 在装备移交后打开居民名单时仍有一次 Linux WebKit 原生进程异常。iPhone 是目标设备，尚无该版本在实机上的音频中断和系统恢复签核。本文的发布建议区分这两项风险。独立测试未改动游戏或 PR #38。

## 被测字节和环境

| 对象 | 固定标识 | 独立核验 |
|---|---|---|
| 采证及测试源码 | `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393` | PR #38 验收时的 head |
| 构建源码 | `a33e38aa661b3c7935d1f76b0c82053e23c4df48` | 独立干净工作树重建。Production 146 个、QA 149 个发布文件逐一字节相同，含离线文件 |
| B 的复验包 | `f8c1166510e39af02bfa7a467b4e9ad77c0f49adb6f4fb060ae524ad84b02368` | 外层 ZIP CRC、192 项 SHA-256 清单、双包字节及实际入口摘要全部相符 |
| 实际 Production ZIP | `137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d` | `index-BMro6Plk.js`。独立长跑、生命周期、双层配对均使用此包 |
| 原 96 人输入 | `794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997` | 183 房，3 火灾、2 内部入侵。两份历史归档保存相同输入，旧故障瞬间的两个完整 current 槽仍缺失 |

本地生命周期使用 Debian 13 x86-64、Node 24.22.3、Playwright 1.56.1、WPE WebKit 26.0（revision 2215），cgroup 2 CPU、8 GiB。独立 GitHub 长跑在四台 Ubuntu 24.04 runner 同时启动，每台单浏览器进程树。第五台执行三个装备对照，每例新进程。其他 Ubuntu runner 执行配对测试和原生 GTK 测试。本机 WPE 共享库和 B 随包记录的 Ubuntu 故障库具有不同 ELF Build ID 和 SHA-256。两者均标为 revision 2215；同版本号的本地成功不能证实故障二进制已修复。真实后台实验另用发行版 WebKitGTK。各 UTC 时间戳保留原格式。[构建核验](evidence/provenance.json) · [原生库对照](evidence/native-builds.json) · [实验预注册](PROTOCOL.md) · [各作业和工件摘要](evidence/independent-ci/index.json)

## 生命周期、音频、存档

| 病例 | 本轮独立观察 |
|---|---|
| 原合成恢复 | 原 `case.mjs` 与存档逐字节核对。含换装、调岗、拖镜头、切画质及表现层的 3 分钟流程后，驱动记录的 `dispatch-pageshow` 往返约 **2 ms**。18 秒截止保持原值。设置、岗位、人数、装备持有人以及随后业务时间推进均通过 |
| 离开页面、返回 | 真实导航至另一个文档，收到可信 pagehide；离页读 IndexedDB 后再按历史返回。可操作，96 人、183 房、岗位 r39、持有人 p333 正确，新进程冷读通过 |
| 强制结束和冷启动 | 在调岗及装备事务已经提交后，强杀浏览器进程树。新进程启动游戏之前直接读取数据库，整档摘要 `d28ab6f63394211e0442ad8553fe5711e61c88cd8918ecb0badbca3fa79fb780`、修订号 7、lastTick、岗位、持有人与中断前完全相同。随后加载 UI、操作、推进经营时间均通过。此例覆盖已提交事务边界 |
| WPE 高清探针 | 956×440、DPR 3 和高画质，三分钟内两次挂起。两次隐藏采样期间主画布 drawImage 都为 0、活动声音为 0、经营时钟挂起且没有待处理事务。此 headless WPE 标签切换时文档一直 visible；真实同文档隐藏见下一行 |
| 原生同文档切后台 | WebKitGTK 2.52.6、GTK 4.14.5，以 X11 切换 GtkStack 页面。可信 hidden 后音频图 #1 从 running 变为 closed，活动声音 3→0，隐藏实绘 0。可信 visible 后时钟先恢复，图 #2 处于 suspended；焦点回到游戏后的可信手势使图 #2 达到 running，有 7 个声音，#1 保持关闭 |
| 重复通知 | 固定业务时间下连续两次 pagehide、两次 pageshow 和一次手势。只新建一个替换音频图，只有一个图 running，战斗音乐恢复，BGM 设置 37% 保留。三个检查点完整 State 摘要相同。音频图和活动声源通过浏览器观测，扬声器实际声压、蓝牙路由和来电需设备测量 |

首次 GTK 宿主的 bubblewrap 因 runner 的用户命名空间策略不能启动，页面没有加载，保留失败工件。仅为一次性测试机的 sandbox helper 配置启动权限后，只执行该未开始的 GTK 病例。其他已执行的产品病例没有补跑。本地探针结束后还有一条 closing=true 的主动 SIGKILL，强杀冷读病例中也有预设的终止动作。第一次 GTK 宿主启动 SIGTRAP 和原装备失败的 WPE SIGILL 有各自的作业及时间线。[原始生命周期记录](evidence/local/) · [GTK 音频对象和可信事件](evidence/independent-ci/gtk/gtk.jsonl) · [重复通知记录](evidence/local/duplicate.json) · [宿主启动失败](evidence/gtk-startup-error.log)

## Linux WPE 96 人长跑

| 独立轮次 | 实际秒数 | 实绘间隔数 | P50 / P95（ms） | 超过 50 ms | 进程树 PSS 首／末／峰（MiB） | 恢复后实绘间隔数 |
|---|---:|---:|---:|---:|---:|---:|
| v2-1 | 900.09 | 34,484 | 25 / 32 | 0.42% | 1116 / 1274 / 1291 | 77 |
| v2-2 | 900.10 | 34,407 | 25 / 32 | 0.45% | 1146 / 1260 / 1287 | 81 |
| v2-3 | 900.14 | 27,663 | 31 / 41 | 1.19% | 1182 / 1292 / 1295 | 62 |
| classic | 900.08 | 26,112 | 33 / 44 | 0.89% | 1132 / 1285 / 1285 | 55 |

四轮均完成 15 个分钟窗口、末尾合成挂起及恢复，四份内核故障摘要为空。隐藏时场景块及活动声音均归零，三轮 V2 切回 Classic 后候选视觉缓存均为 0 B。

每个样本有独立进程和相同输入。原驱动每分钟拖动镜头，交替调画质，每三分钟分批进行四次装备移交及一次调岗，V2 定期切到 Classic 再返回。P50/P95 用每轮 15 个分钟窗口的全部主画布实绘间隔合并计算，阈值取严格大于 50 ms。尾段恢复另计，Classic 全程保持 Classic。采样 PSS 是整棵浏览器进程树的比例常驻集，分配器、媒体和图形库均在其内。四个样本能检验这些具体工作负载，不能给出真实设备的罕见崩溃率或应用泄漏结论。[原始逐帧数据与宿主日志](evidence/independent-ci/) · [统计重算脚本](summarize.py)

## 装备 CI 异常及故障域

- [PR #38 采证头四个工作流](evidence/upstream/source-ci-summary.json)共 22 项，21 项通过。唯一红项是 Linux WebKit V2 功能作业，60 passed、1 failed、9 skipped。13:57:48.987 UTC 卸下衣装的点击已返回，13:57:49.011 读取到完整 schema 6 State，手套已回库，信号手枪持有人 p9。13:57:49.022 开始点击居民名单，同一秒内核记录 WPEWebProcess PID 6174 在 libWPEWebKit 收到 SIGILL。13:58:12.413 trace 记录页面关闭。后续未完成的属性、导出及离线断言没有作为原作业通过项。[原作业](https://github.com/jerryzrs-eng/fs/actions/runs/48317261838/job/148349906044) · [独立提取的时间线、信号及装备状态](evidence/upstream/failed-equipment.json)
- 两个提交之间 src、public、依赖清单、HTML 和 Vite 配置无差异；构建嵌入的 Git 版本会改变入口字节。原 trace 加载 CI 重建的 `index-DRef7vzw.js`。独立固定三组同一完整装备用例各跑一次，单 worker、零重试。相同入口的 HEAD V2 42.1 s、交付 ZIP V2 31.4 s、交付 ZIP Classic 30.5 s，全部完成到离线冷启动，宿主故障日志为空。三组通过说明正常操作可走通；原失败保留在统计中。[三个完整回放及入口哈希](evidence/independent-ci/equipment/)
- 从原 trace 最后一次经营快照单独恢复出 8 人输入，通过正式 codec 编解码。独立在交付 ZIP 冷启动导入它，打开居民 p8，力量 7，八人完整经营 State 与原快照相等。这个定向对照支持排除“这份经营数据导入即坏”的解释；它没有重建原进程的图形、音频及内存历史。[可导入快照](fixtures/equipment-before-roster.json) · [冷回放收据](evidence/local/ci-last-state.json)
- **能定位到的故障是原生内容进程异常，触发机制未定。** 时间与信号可以互证。缺少可符号化的崩溃栈、故障指令上下文和完整进程状态。原作业的 memory.events 文件为空，不能据此断言内存充足或认定 OOM。14:02:59 的 SkiaGPUWorker SIGSEGV 比装备事件晚约五分钟；Classic 对照作业另有一次 13:55:40 的同名线程故障。两者分别保留，不据此合并根因。驱动的 TargetClosedError 是页面丢失后的观测。当前证据不能将根因归到装备 Action、音频、GPU、CPU 特性或特定供应商补丁。[原始 trace 所在不可变复验包](https://raw.githubusercontent.com/jerryzrs-eng/fs/13bd168abf8a8de4f074686c954a21d5aac4a599/research/v033-webkit-stability/archives/ridgepost-v0.3.3-webkit-stability-a33e38a.zip)

## Classic/V2 和经营时钟

在交付 ZIP 上，独立 Linux WebKit 和 Chromium 各跑四条双表现层场景，均 4/4。每个引擎分别比对建造 10、人口 15、生存 20、外袭 21，共 **66 对**完整 schema 6 State，逐字段一致；相同标签的规范存档摘要相同。覆盖训练、穿戴、事故、死亡、医疗、跨层、领奖、设置切换及冷启动。配对用例固定双方业务时间，独立生命周期另以推移时钟检查恢复后继续结算。人工强杀只有该已提交边界的字节一致性证据，不能据此承诺系统任意时点落盘。[WebKit 四份逐点收据](evidence/independent-ci/landscape-webkit/) · [Chromium 四份逐点收据](evidence/independent-ci/landscape-chromium/)

## 发布范围和下一次签核

1. **全平台发布暂缓。** Linux WPE 的原生关页仍是已观测的玩家中断风险。当前证据支持关闭原“合成恢复超过 18 秒”的阻断项，无需为该项继续调整经济、存档或战斗规则。
2. 若维护者能按引擎限定分发，可仅将已测桌面 Chromium 交付内部试用。保留已有可回退版本与存档导出入口；本轮没有实施分流或部署。Classic 与 V2 共用浏览器、音频及存储路径，已有历史 Classic 页面崩溃记录，切 Classic 不足以隔离 WebKit 原生故障。如果现有链接无法约束平台，应维持暂缓。
3. Codex（B）可用同一 8 人快照及原完整操作顺序，在保留原失败的前提下，对一个预先指定的 WebKit runner 镜像或已符号化发行版做单次对照。记录确切引擎构建、进程角色、内容进程最后一次成功动作、原生栈、GPU 与内存事件、已提交存档的冷读。需区分“仅固定 WPE 构建受影响”和游戏能够触发的用户可见中断；只重跑原 CI 得到成功不足以关闭此项。
4. iPhone Safari 与主屏幕应用需在同一 Production SHA 上复核锁屏、前后台、来电或音频路由变化、系统结束进程后的回归。使用 96 人输入确认恢复后可操作、单次手势能恢复听感、经营时钟及已提交存档一致，记录设备、iOS 版本和结果。Linux 的设备模拟视口和 GTK 音频节点均不能提供这些实机结论。

[最简复现与交接](REPRODUCE.md) · [PR #38](https://github.com/jerryzrs-eng/fs/pull/38) · [上轮独立归档](https://github.com/jerryzrs-eng/fs/tree/69cbe47b533dc800a76d87276bfd4cb0baf1589b/research/v033-independent-audit)

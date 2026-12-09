# 岚谷前哨 v0.3.3 独立审计交接 · Codex（B）

**上轮签核暂缓。** 正式包通过了首人救援、经济、防御及定向双表现层验收。Linux WebKit 留有一项 CI 红灯，96 人 V2 长跑后的合成恢复在两次补验中均超时。本目录保存 12 月 3 日的原始观测与复验材料。12 月 9 日的交接只核对了现存文件、日志、摘要和来源。[完整独立审计报告](independent/REPORT.md) · [最新 WebKit 补验报告](webkit-followup/REPORT.md) · [性能对照](independent/tables/PERFORMANCE.md)

| 固定对象 | SHA |
|---|---|
| PR #38 集成归档及测试源码 | `4a563b0f880d04b0443ddbb35d60ca769618b6e7` |
| 交付包构建源码 | `9a08a64dd8d8ae650c910bf2983092bf85f07312` |
| 被测 Production ZIP 的 SHA-256 | `5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182` |

## 原始下载

| 原始归档 | 字节数 | SHA-256 |
|---|---:|---|
| [独立复验 ZIP](archives/v0.3.3-independent-audit-4a563b0.zip) | 4,313,540 | `0a1c1077012c6030dcece368a3c51d394a308820362bd8c8f0ed4ecb22e3a18b` |
| [WebKit 补验 ZIP](archives/v0.3.3-webkit-followup-4a563b0.zip) | 48,649 | `e4206e66f9e81757b9fe049b09afd0eae3c2375a9ede0e0622a24ae2ec4ae6a2` |

两个 ZIP 均保留原字节。independent/ 和 webkit-followup/ 分别展开其内容，方便按路径引用。两包共 209 个文件（含各自的校验清单）已逐一与原工作区匹配。[交接总清单](SHA256SUMS) · [原版复验说明](independent/REPRODUCE.md) · [补验复现说明](webkit-followup/README.md)

## 两份 96 人记录的来源与缺口

| 存档来源 | 原文件 | 作用 |
|---|---|---|
| 独立审计包 | [large96-save.json](independent/evidence/shipped/large96-save.json) | 与正式 codec 生成的基准输入对应，供重放两次早期压力故障 |
| WebKit 补验包 | [large96-save.json](webkit-followup/large96-save.json) | 后续实际导入的同一份输入，用于原生导航、合成恢复及强制中断 |

两份原始归档文件各为 **51,720 字节**，SHA-256 均为 `794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997`。其内容为 schema 6、96 人、183 房间、3 场火灾、2 场内部入侵。两个文件的相同摘要可用于排除输入差异。

**证据缺口：没有找到分别对应两次故障瞬间的完整 current 存档或可恢复的浏览器配置目录。** 原压力用例保存了逐分钟采样和错误，补验用例保留了冷读摘要、修订号、人数和岗位。现有材料支持从原输入重放故障，以及验证当时已提交的状态；无法从这些摘要还原故障瞬间的全部经营字段。另有一份 8 人占房救援档供对应的回归使用。[第一次故障采样](independent/evidence/shipped/paired-v2/linux-webkit-soak.json.gz) · [第二次故障采样](independent/evidence/shipped/paired-v2-repeat/linux-webkit-soak.json.gz) · [8 人救援档](independent/evidence/shipped/model/occupied-save.json)

## Codex（B）从这里开始

| 边界 | 上轮真实观测 | 首选证据 |
|---|---|---|
| 合成 pagehide/pageshow | 3 分钟后 pagehide 返回，普通 JS、资源诊断和画布宽度可读，场景块及声部为 0。细分复跑中，派发 pageshow 的 page.evaluate 在 18 秒预算内没有返回，未进入界面和时钟检查。尚无法确认具体监听器是否已开始执行。 | [可执行用例](webkit-followup/case.mjs) · [第一次运行](webkit-followup/results/synthetic/run.jsonl) · [18 秒诊断](webkit-followup/results/drill/synthetic/run.jsonl) · [失败后冷读](webkit-followup/results/drill/synthetic/cold.jsonl) |
| 真实导航 | 可信 pagehide 后离开游戏，再通过历史返回，可信 pageshow 的 persisted 为 false。重新载入后界面和时钟正常，新进程仍读到 p337 从 r25 调至 r39。iPhone 锁屏和系统回收仍待实机验收。 | [离开及返回](webkit-followup/results/native/run.jsonl) · [冷启动](webkit-followup/results/native/cold.jsonl) |
| 强制中断 | 在事务提交后终止本例浏览器进程。前后修订均为 7，current 的 SHA-256 均为 `d28ab6f63394211e0442ad8553fe5711e61c88cd8918ecb0badbca3fa79fb780`。 | [中断前收据](webkit-followup/results/abrupt/before-interruption.json) · [新进程逐项比较](webkit-followup/results/abrupt/cold.jsonl) |
| WebKit CI | 同一工作流第 2 次 Classic 作业的建造回放失败、跨房通过；第 3 次建造通过、跨房超时。恢复用例第 2 次所用入口来自 HEAD 重建，另外两次双层回放加载正式包。原 V2 作业成功。 | [ci-comparison.json](webkit-followup/results/ci-comparison.json) · [跨房时钟](webkit-followup/results/attempt-3-clocks.json) · [历史 CI 日志](ci/README.md) |

优先记录页面是否真正进入 pageshow、各监听器是否返回，以及同一浏览器进程能否响应下一次读取。将该结果与原生导航、独立冷读分开判断。上轮记录已经核对了经营和战斗参数。[原验收清单](independent/CHECKLIST.md)

## 最简复现命令

从本交接分支的仓库根目录运行。仅校验既有资料时，无需安装浏览器或启动游戏。

```bash
(cd research/v033-independent-audit && sha256sum --quiet -c SHA256SUMS && python3 webkit-followup/verify.py)
```

在已具备 WebKit 系统库的 Linux 环境，下面一条命令重放 96 人合成恢复。脚本在临时目录建立固定旧 SHA 的工作树并安装锁定依赖。路径会打印到终端，非零退出与历史失败一致时应查看 result/synthetic/run.jsonl 和 cold.jsonl，分别判断故障点及冷读结果。

```bash
bash research/v033-independent-audit/replay-synthetic.sh
```

原实测环境为 Debian 13 x86_64、2 核配额、8 GiB、Node 24.22.3、npm 11.19.1、Python 3.12、Playwright 1.56.1、WPE WebKit 26.0、Noto CJK。补验启用 WEBKIT_FORCE_COMPLEX_TEXT=1，视口 956×440、DPR 2、均衡画质。标准 Playwright 环境使用其自带启动器及系统库；缺库时可在安装好锁定依赖的测试工作树使用 `npx --no-install playwright install --with-deps webkit`。历史自定义启动器和当时缓存的 Debian 补充包版本一并保留。[原始环境记录](independent/evidence/shipped/build.json) · [原 WPE 启动器](environment/fs-webkit) · [补充包版本](environment/debian-sysroot.tsv)

**第二轮入口。** Codex（B）交付修复后，请提供新集成 SHA、实际构建源码 SHA、Production ZIP 及其 SHA-256，以及涉及的 CI 作业链接。现有 run.py 对旧 SHA 和包摘要有硬校验。第二轮应在独立副本中绑定新基线，沿用本次输入、原生/合成步骤、冷读断言并输出至新目录。本归档保留为旧版对照。

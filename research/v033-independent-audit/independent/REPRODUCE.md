# 复验正式交付包

使用仓库克隆、Python 3.12、Node 22+ 和该版本锁定的 Playwright。Git 克隆需包含 PR #31、#32、#34、#35、#36、#38 的固定对象。报告记录的环境为 Debian 13、2 核配额和 8 GiB。安装 Playwright 所需浏览器与系统库。标准 Linux 环境可沿用 Playwright 默认浏览器，自定义 WPE MiniBrowser 可设置 WEBKIT_BINARY。

## 正式包与来源

从同一克隆创建两个干净的 detached worktree。第一个读归档和测试，第二个用于独立重建。下文 REPO、AUDIT、TREE、BUILD_TREE 和 OUT 为绝对路径。OUT 取新的空路径。

```bash
HEAD38=4a563b0f880d04b0443ddbb35d60ca769618b6e7
SOURCE=9a08a64dd8d8ae650c910bf2983092bf85f07312
git -C "$REPO" worktree add --detach "$TREE" "$HEAD38"
git -C "$REPO" worktree add --detach "$BUILD_TREE" "$SOURCE"
(cd "$BUILD_TREE" && npm ci && npm run build && npm run build:test-console)
python "$AUDIT/archive_check.py" "$TREE" --rebuilt "$BUILD_TREE"
bash "$AUDIT/accept.sh" "$TREE" "$OUT"
```

archive_check.py 校验 manifest、ZIP 摘要、入口摘要和文件名单，带 --rebuilt 时逐文件比较内容。accept.sh 直接解开已核实的 Production ZIP 到新工作树的 dist，包含正常 Service Worker。审计生成的用例、临时模型 bundle 和 Playwright 配置全部放在临时目录。任一阶段失败会返回非零，单阶段可按以下方式独立重放。模型与浏览器的 JSON 会保留失败记录。归档中的 evidence/reference 是固定 #32 在同一机器上执行的旧版性能对照。

## 单独重放首人救援及远端红灯

```bash
cd "$TREE"
python "$AUDIT/audit.py" "$TREE" "$HEAD38" "$OUT/model"
node "$AUDIT/rescue-browser.mjs" "$HEAD38" webkit "$OUT/model/occupied-save.json" "$OUT"
node "$AUDIT/presentation.mjs" "$HEAD38" webkit "$OUT"
mkdir -p "$OUT/parity-replay"
AUDIT_FINAL_PARITY=1 PRESENTATION_UNDER_TEST=classic python "$AUDIT/browser_suite.py" "$TREE" "$OUT/parity-replay"
```

手工复现可在设置中导入 evidence/shipped/model/occupied-save.json。全灭占房时查看居民、尝试救援及手领/批领，确认均遭拒绝。等待敌群撤离，领电站批次，再常规复活。使用两页同源运行时分别选择不同居民，并从第三页冷读。浏览器脚本在写入 current 时注入一次 QuotaExceededError，能稳定复现失败与重试。模型另行检查将领取后的 91 券合法花掉 49 券的分支。

CI 作业名包含 classic，测试内部依次执行 Classic 和 V2。原始任务与附件 ID 收录于报告。下载该次动作的 browser-report-landscape-webkit-classic（artifact 15696152795）后，可提取本报告用到的时钟/可见性观测。

```bash
python "$AUDIT/ci_trace.py" "$JOB_ARTIFACT_ZIP" "$OUT/ci-trace.json"
```

## 性能与数据口径

同一机器串行测试，对照固定为 2bef967ad241ec2396b1910d8ae3d8a83394270e。两版均使用从该 SHA 提取的同一绘制探针与旧存档输入，经各自正式 codec 迁移。bench.py 扩展相同输入至四档人口和三档画质，真实请求动画帧和音频时钟保持原样。矩阵冻结经营时间，长跑按真实经过时间派岗、换装、调画质、切表现层和移动镜头。详情及原始读数见 tables/PERFORMANCE.md。新机器作严格配对时要重新测 #32。

```bash
REF=2bef967ad241ec2396b1910d8ae3d8a83394270e
git -C "$REPO" worktree add --detach "$REF_TREE" "$REF"
(cd "$REF_TREE" && npm ci && npm run build)
mkdir -p "$REF_OUT"
python "$AUDIT/provenance.py" "$REF_TREE" "$REF" "$REF_OUT/build.json"
for e in webkit chromium; do
  BENCH_SAMPLE_MS=3000 python "$AUDIT/bench.py" "$REF_TREE" "$REF" "$e" matrix "$REF_OUT"
done
for i in 1 2; do
  BENCH_CASE=96-3 BENCH_SAMPLE_MS=9000 python "$AUDIT/bench.py" "$REF_TREE" "$REF" webkit matrix "$REF_OUT/high-repeat-$i"
done
for mode in classic v2; do
  BENCH_MINUTES=3 BENCH_MODES=$mode python "$AUDIT/bench.py" "$REF_TREE" "$REF" webkit soak "$REF_OUT/paired-$mode"
done
BENCH_MINUTES=15 BENCH_MODES=v2 python "$AUDIT/bench.py" "$REF_TREE" "$REF" webkit soak "$REF_OUT/long15"
python "$AUDIT/final_tables.py" "$AUDIT/evidence" "$TABLE_OUT"
```

对新采样运行 final_tables.py 时，以相同目录结构放入 reference、shipped 和 shipped/archive-ci。后者来自交付树 docs/unified/evidence/ci-47051479077。CSV 同时保留每格样本数、来源和失败。旧候选的数据位于 evidence/unified；历史方法及此前负对照见 HISTORICAL-REPRODUCE.md。

## 96 人 Linux WebKit 崩溃用例

同机 3 分钟用例使用 schema 6、12 层、183 房、96 人、3 处火灾、2 场内部入侵。可直接导入离线复验包中的 evidence/shipped/large96-save.json 查看布局。复现运行使用夹具的固定起点和真实经过时间，普通手工导入后的系统时钟会不同。第 1 分钟包含拖动、缩放、四次换装及跨房派岗，第 2 分钟切换画质，第 3 分钟在 Classic 与 V2 之间切换，随后测试挂起与恢复。以此命令运行单例，保留每个完整分钟及首次失败。

```bash
cd "$TREE"
python "$AUDIT/fixture96.py" "$TREE" "$OUT/large96-save.json"
BENCH_MINUTES=3 BENCH_MODES=v2 python "$AUDIT/bench.py" "$TREE" "$HEAD38" webkit soak "$OUT/repeat-large-v2"
```

本机第一次长跑出现页面崩溃，第二次启用 DEBUG=pw:browser 复跑时在已派发 pagehide 后等待快照超时。bench.py 按原用例设置 6 分钟病例看门狗。可在独立输出目录分别保留两次结果。

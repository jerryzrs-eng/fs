# 复跑说明

需要能读 jerryzrs-eng/fs Git 对象的本地克隆、Node 22+、Python 3.12+、Git 以及项目锁定的 Playwright 和浏览器。审计工具放在仓库外。归档附上本次采样的机器和产物记录，运行命令仅使用本地预览服务。

## 复验固定统一候选

1. 本轮 CANDIDATE_SHA 为 ba01882c61a742f5b7c4f28bee753dbba2997a38。先核对维护方标记的统一集成提交。工作树必须干净并指向该 SHA；用 git worktree add --detach 创建单独目录。若历史对象不齐，从仓库读取 PR #31、#32、#34、#35、#36 的 head 和所列固定提交。固定输入见 REPORT.md。
2. 在已安装 Playwright 所需系统库和浏览器的 Linux 机器上运行以下命令。WebKit 自定义启动器可用 WEBKIT_BINARY 指定；本机使用已有 WPE MiniBrowser 运行器，版本见原始 JSON。标准 Playwright 环境可不设。所有采样串行运行，关闭会影响浏览器负载的任务。
3. 在原始报告中核对每条不一致。发布候选沙盒和归档来自不同机器时，使用同一脚本在新机器重新测 #32，再计算差值。
4. 画面核验需要将报告中的 raid phase、roomId、targetId 和截图对应。自动事件断言及 Linux 上派发的 pagehide/pageshow 各自只证明相应层。真机硬挂起、音路和热状态另行记录。

```sh
git -C "$REPO" worktree add --detach "$CANDIDATE_TREE" "$CANDIDATE_SHA"
bash "$AUDIT/historical-accept.sh" "$CANDIDATE_TREE" "$CANDIDATE_SHA" "$NEW_EVIDENCE_DIR"
```

historical-accept.sh 会执行锁文件安装、生产构建、来源记录、项目单元测试、独立模型验收、两浏览器矩阵、长跑、独立浏览器检查、项目自带的指定浏览器回归和配对统计。已有输出目录会被保留，重测使用新的路径。exec/断言失败均写入日志，检查模型领域时无需等待长跑。候选确实改动了接口或选择器时先确认新版公开表现形式，再调整审计适配，不调整产品代码。后续复跑不得沿用旧版 schema 断言。

```sh
# 只运行模型，不启动浏览器，也不套用任何经济或战斗补丁
python "$AUDIT/audit.py" "$CANDIDATE_TREE" "$CANDIDATE_SHA" "$MODEL_OUT"
# 从一份新的候选结果和同机旧结果生成逐人口/模式/画质/动作差值
python "$AUDIT/perf_tables.py" "$AUDIT/evidence/reference" "$TABLE_OUT" --candidate "$NEW_EVIDENCE_DIR"
```

## 控制样本

经济对照直接编译固定 #35，包含 5 个库容边界 × 手领/批领以及 2 个医疗包容量场景。每条收据同时记录实际入库、券、剩余进度和居民经验。候选逐条比对。原版防御控制从固定 #34 的 Git archive 只读构建。audit.py 用 #31 的建档方法、#36 的观测脚本和少量预先列出的种子。目标循环执行正式模型，门体、路径、回合、复活及奖励都不注入替代公式。对照逐波比对破门、胜负、伤亡、用药和访问房间。独立自然调度另用 731 和 7331，每局先离线一天，再前台 2,400 秒。所有初始状态都是标明用途的合成档。

```sh
python "$AUDIT/audit.py" "$REPO" c73fc6df148d1cf83972395ce46f4fd41259ee49 "$E35_OUT" --deps "$LOCKED_NODE_MODULES" --economy-control
python "$AUDIT/audit.py" "$REPO" 9182d7eba3eee76d3717deb805e812dcfc2d5173 "$D34_OUT" --deps "$LOCKED_NODE_MODULES" --defense-control
```

负对照专门使用 #36 的旧实验组合，预期 3 个占房救援断言失败。其余独立场景继续运行。occupied-save.json 使用正式 codec 生成并往返校验，8 人均已故、历史峰值 10，可在 schema 6 中重放。消费分支用正式行动另建电梯/复活；不会直接改余额。

```sh
git -C "$REPO" worktree add --detach "$R36" a81e881a92107ad7b3a680c7f52d203c2e5eca87
(cd "$R36" && npm ci && cd research/defense-balance && python prepare.py)
mkdir -p "$CONTROL_OUT"
node "$AUDIT/model.mjs" "$R36/research/defense-balance/.cache/model.mjs" "$R36/node_modules/fake-indexeddb/auto/index.mjs" isolated-PR36-negative-control "$CONTROL_OUT"
```

## 重建 #32 同机参考值

在干净的 #32 固定工作树安装依赖并构建 Production。bench.py 每次从 #32 的 Git 对象提取同一套测量脚本与 schema 4 输入夹具，仅扩展配置组合、增加后台/释放观测和标记实际 schema；夹具由被测版本自身的 codec 迁移，实际浏览器导入。两边都由同一验证脚本运行。matrix 固定模型时间，原生 requestAnimationFrame、音频时钟与 performance.now 正常；soak 使用真实经过时间及操作。浏览器进程树以 Linux smaps_rollup 汇总 PSS 和私有内存，每个矩阵单元独立启动并关闭。

```sh
SHA32=2bef967ad241ec2396b1910d8ae3d8a83394270e
git -C "$REPO" worktree add --detach "$REF_TREE" "$SHA32"
cd "$REF_TREE" && npm ci && npm run build
mkdir -p "$REF_OUT"
python "$AUDIT/provenance.py" "$REF_TREE" "$SHA32" "$REF_OUT/build.json"
export BENCH_SAMPLE_MS=3000
for engine in webkit chromium; do
  python "$AUDIT/bench.py" . "$SHA32" "$engine" matrix "$REF_OUT" || exit 1
done
BENCH_MINUTES=15 python "$AUDIT/bench.py" . "$SHA32" webkit soak "$REF_OUT/long15"
for engine in webkit chromium; do
  node "$AUDIT/presentation.mjs" "$SHA32" "$engine" "$REF_OUT" || exit 1
done
for repeat in 1 2; do
  BENCH_CASE=96-3 BENCH_SAMPLE_MS=9000 python "$AUDIT/bench.py" . "$SHA32" webkit matrix "$REF_OUT/high-repeat-$repeat" || exit 1
done
for mode in v2 classic; do
  BENCH_MODES="$mode" BENCH_MINUTES=3 python "$AUDIT/bench.py" . "$SHA32" webkit soak "$REF_OUT/paired-$mode" || exit 1
done
python "$AUDIT/perf_tables.py" "$REF_OUT" "$TABLE_OUT"
```

判读时按具体引擎、版本、视口、模式、人口、画质、负载和时间窗配对。P50/P95 为 nearest-rank；超过 50 ms 指严格大于 50 ms 的原始相邻绘制样本数除以绘制间隔总数。每组 3 秒矩阵衡量静止和拖动/缩放，两个额外 9 秒窗口复测最高档。不把 3 个窗口的 P95 求均值冒充合并分位数。应用资源以 diagnostics 的 chunks、cacheBytes 以及切换/释放后读数为准，WebKit 没有 Chromium 的 CDP JS heap 指标。

远端 CI 原失败用例可用 AUDIT_CI_REPLAY=1 与 PRESENTATION_UNDER_TEST=v2 执行 browser_suite.py。加入 AUDIT_FORCE_MODE=v2 可在临时审计测试副本追加显式 URL 与人物模块化渲染断言，进程完成后清除副本。真实 Production 的独立测试使用 presentation.mjs。

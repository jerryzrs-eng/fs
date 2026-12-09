# 复验与接手

先看 [独立结论](REPORT.md)。本目录的 evidence 使用独立 runner 或本机的新观测。evidence/upstream 是从 PR #38 原失败工件重新提取的证据；首次 GTK 环境故障也保留。fixtures/large96-save.json 是两份旧归档中相同的原始输入；fixtures/equipment-before-roster.json 由原失败 trace 的最后一次模型读取通过正式 codec 编码得到，可直接用设置中的导入打开。[原工件与 SHA 索引](evidence/independent-ci/index.json)

## 只核验结果

从报告所在的固定 Git 提交下载 [独立证据包](archives/v033-round2-independent.zip) 及 [摘要](archives/SHA256SUMS)。在同一目录运行以下命令。解包后只需 Python 3，即可根据逐帧数据重算表格，无需安装浏览器。

```sh
sha256sum -c SHA256SUMS
unzip -q v033-round2-independent.zip -d round2
cd round2
sha256sum -c SHA256SUMS
python3 research/v033-round2/summarize.py
```

## 保留原 18 秒断言的最简产品复验

以下以干净的 Ubuntu 24.04 x86-64、Node 22、Python 3.11+ 环境为例。运行固定的故障病例一次即可。脚本校验被测 ZIP、旧工具、96 人输入和 Git head，会生成操作和冷读收据。浏览器依赖按 Playwright 官方方式安装。本地 Debian 13 取 WPE v2215 的原 MiniBrowser 与对应动态库，并通过 WEBKIT_BINARY 显式选择该可执行文件。测试在本机 loopback 提供成品，无需部署。

```sh
git clone https://github.com/jerryzrs-eng/fs.git fs-da
cd fs-da
git fetch origin a5566ce5b84e0937e1c8e326aec9a2ef4fc92393 69cbe47b533dc800a76d87276bfd4cb0baf1589b 2bef967ad241ec2396b1910d8ae3d8a83394270e
git checkout --detach a5566ce5b84e0937e1c8e326aec9a2ef4fc92393
npm ci
npx playwright install --with-deps webkit
export WEBKIT_FORCE_COMPLEX_TEXT=1
python3 scripts/presentation-bench/da-replay.py synthetic ../da-output/synthetic
```

其他固定病例从同一检出运行。每个输出目录使用一次，四个长跑病例在四个独立检出、独立 runner 上执行。soak 对照使用 15 分钟实际经过时间；native、abrupt 使用原驱动内置的独立时限。

```sh
python3 scripts/presentation-bench/da-replay.py native ../da-output/native
python3 scripts/presentation-bench/da-replay.py abrupt ../da-output/abrupt
python3 scripts/presentation-bench/da-replay.py probe ../da-output/probe --mode v2 --minutes 3
python3 scripts/presentation-bench/da-replay.py soak ../da-output/v2-1 --mode v2 --minutes 15
python3 scripts/presentation-bench/da-replay.py soak ../da-output/classic --mode classic --minutes 15
```

[长跑及装备对照工作流](../../.github/workflows/da-v033-round2.yml) · [GTK 与双表现层工作流](../../.github/workflows/da-v033-round2-visibility.yml) · [四台长跑及三组装备对照的 Actions 记录](https://github.com/jerryzrs-eng/fs/actions/runs/48363368362) · [双层全状态比对及首次 GTK 启动](https://github.com/jerryzrs-eng/fs/actions/runs/48364024701) · [独立 GTK 病例](https://github.com/jerryzrs-eng/fs/actions/runs/48364444525)

## 双包复建、最后一次快照、重复生命周期通知

在上一节的 fs-da 目录运行。将 AUDIT 指向已解包的审计目录。生产、QA 的全部文件均与交付物逐字节比较。复验用的源树保持干净，额外探针只观察页面、读取公开诊断和操作现有 UI。

```sh
AUDIT="$(realpath ../round2/research/v033-round2)"
OUT="$(realpath -m ../da-output)"
mkdir -p "$OUT"
git worktree add --detach ../da-source a33e38aa661b3c7935d1f76b0c82053e23c4df48
(cd ../da-source && npm ci && npm run build && npm run build:test-console)
curl -fL https://raw.githubusercontent.com/jerryzrs-eng/fs/13bd168abf8a8de4f074686c954a21d5aac4a599/research/v033-webkit-stability/archives/ridgepost-v0.3.3-webkit-stability-a33e38a.zip -o "$OUT/kit.zip"
python3 "$AUDIT/verify-package.py" "$OUT/kit.zip" . ../da-source
python3 -m zipfile -e delivery/ridgepost-v0.3.3-production.zip "$OUT/prod"
node "$AUDIT/duplicate-lifecycle.mjs" "$OUT/prod" "$AUDIT/fixtures/large96-save.json" "$OUT/duplicates.json"
```

原装备 trace 在上述固定复验包的 equipment-crash/failed-equipment-trace.zip 内，可用 npx playwright show-trace 本地查看。从原 CI ZIP 重建时间线、8 人快照及其单步冷回放使用以下命令。gh 只需公开仓库 Actions 的读权限。Actions 工件如过期，可从 Git 中取得已整理的时间线、冷回放输入，以及 B 固定包内的原始 trace 和内核记录。

```sh
gh api repos/jerryzrs-eng/fs/actions/artifacts/16293403444/zip > "$OUT/failed.zip"
gh api repos/jerryzrs-eng/fs/actions/artifacts/16293742137/zip > "$OUT/classic.zip"
python3 "$AUDIT/review-ci.py" "$OUT/failed.zip" "$OUT/classic.zip" "$OUT/kit.zip" "$OUT/last-state.json" > "$OUT/timeline.json"
node "$AUDIT/last-state.mjs" "$OUT/last-state.json" "$OUT/8-person-save.json" "$OUT/prod" "$OUT/last-state-replay.json"
```

所有独立工件的原始下载摘要记录在 evidence/independent-ci/index.json。import-artifacts.py 可验证原始 Actions ZIP 并提取内容；summarize.py 根据这些已归档文件重算指标。真实 GTK 的驱动和环境配置见 gtk-audio.py、runner-gtk.sh 及工作流；前者基于固定提交内的原驱动只增加对象身份、声音数和隐藏实绘的观测。它在原生视图间切换；窗口内点击来自 X11。

[pinned-drivers](pinned-drivers/sources.json) 保留原合成、导航、强杀、长跑适配以及原生视图驱动原文和来源摘要，可在离线包内查阅。实际复现记录使用固定检出中的依赖和上述命令。

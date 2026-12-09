# 复验协议与原始命令

## 固定输入

```
ARCHIVE=https://raw.githubusercontent.com/jerryzrs-eng/fs/13bd168abf8a8de4f074686c954a21d5aac4a599/research/v033-webkit-stability/archives/ridgepost-v0.3.3-webkit-stability-a33e38a.zip
ARCHIVE_SHA=f8c1166510e39af02bfa7a467b4e9ad77c0f49adb6f4fb060ae524ad84b02368
BUILD_SHA=a33e38aa661b3c7935d1f76b0c82053e23c4df48
PACKAGE_COMMIT=fb24448478185e31b5561c63f62c69e797c2ac4a
SAVE_SHA=794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997
```

下载、解压、校验：

```sh
curl -fL -o ridgepost-v0.3.3-webkit-stability-a33e38a.zip "$ARCHIVE"
sha256sum ridgepost-v0.3.3-webkit-stability-a33e38a.zip
unzip -q ridgepost-v0.3.3-webkit-stability-a33e38a.zip -d package
cd package && sha256sum -c SHA256SUMS
python3 docs/reports/v033-webkit-independent/scripts/verify-evidence.py \
  ridgepost-v0.3.3-webkit-stability-a33e38a.zip --extracted package
```

## 构建源码核对

```sh
git worktree add --detach v033-reverify-src "$BUILD_SHA"
cd v033-reverify-src
npm ci --no-audit --no-fund
npm test
npm run build
python3 scripts/package.py --variant production
python3 scripts/package.py --variant qa
sha256sum delivery/ridgepost-v0.3.3-*.zip
```

`a33e38a` 内未包含最终 ZIP，且审计驱动要求干净工作树，因此生命周期与长跑使用其后的纯打包提交 `fb2444`：

```sh
git worktree add --detach v033-replay-src "$PACKAGE_COMMIT"
cd v033-replay-src && npm ci --no-audit --no-fund
unzip -q -o delivery/ridgepost-v0.3.3-production.zip -d dist
```

## 生命周期回放

```sh
python3 scripts/presentation-bench/da-replay.py synthetic out/synthetic
python3 scripts/presentation-bench/da-replay.py native    out/native
python3 scripts/presentation-bench/da-replay.py abrupt    out/abrupt
# Windows：使用本报告提供的兼容包装替代第三行
python3 docs/reports/v033-webkit-independent/scripts/da-replay-win.py abrupt out/abrupt-win
```

本机第一次 `abrupt` 直接失败于 `signal.SIGKILL` 不存在并留下锁定 IndexedDB 的浏览器进程；这是驱动环境不兼容，已作为环境类问题记录，不计为应用失败。兼容脚本只替换进程树终止方式，其余断言与输入不变。

## 音频、停绘与时钟探针

```sh
# 从包含 node_modules 的回放树运行
cp docs/reports/v033-webkit-independent/scripts/audio-lifecycle-probe.mjs .
AUDIT_BROWSER=chromium node audio-lifecycle-probe.mjs dist out/audio-probe-chromium <96人存档>
node audio-lifecycle-probe.mjs dist out/audio-probe-webkit <96人存档>
```

Windows Playwright WebKit 26.0 不提供 `AudioContext`，探针自动跳过音频断言但仍验证停绘与时钟；Chromium 完成完整的上下文重建断言。

## 15 分钟长跑

```sh
for spec in "v2-1 v2" "v2-2 v2" "v2-3 v2" "classic classic"; do
  set -- $spec
  python3 scripts/presentation-bench/da-replay.py soak "out/soaks/$1" --mode "$2" --minutes 15
done
```

四轮顺序执行，保留失败退出码；未进行“重跑到绿”。

## 限制

- 本机 WebKit 为 Windows 构建，不能复现 Linux WPE 的 `SIGILL` 原生栈。
- 本机没有 Linux cgroup/perf/ftrace 证据，原生进程异常只能引用 B 的归档与 CI 日志。
- 两个故障瞬间的完整 `current` 槽缺失，无法做前后状态差分。

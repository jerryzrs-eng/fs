# v0.3.3 · Linux WebKit 签核补验

固定 PR #38 交付记录 4a563b0f880d04b0443ddbb35d60ca769618b6e7、构建源码 9a08a64dd8d8ae650c910bf2983092bf85f07312。脚本只在临时目录展开 Production ZIP、启动本地 HTTP 服务并建立临时浏览器配置目录。运行需 Linux、Python 3.12、Node、该提交锁定的 Playwright，以及已安装的 WebKit 和系统库。

## 重放本机实验

在干净的 detached 工作树安装 npm 依赖。将 TREE、KIT 和 OUT 指向工作树、审计包、全新的输出路径。三个病例串行使用独立配置目录和浏览器进程。两个三分钟的病例保持相同运行条件，每次导入 96 人、183 房间、3 处火灾及 2 场内部入侵的 schema 6 存档。大存档摘要已写入 run.py。测试从真实 UI 执行操作。

```bash
git -C "$REPO" worktree add --detach "$TREE" 4a563b0f880d04b0443ddbb35d60ca769618b6e7
(cd "$TREE" && npm ci && npx playwright install webkit)
WEBKIT_FORCE_COMPLEX_TEXT=1 python "$KIT/run.py" "$TREE" "$OUT" native synthetic abrupt
```

Linux 系统依赖需由机器提供。标准 Playwright 安装可用自带 WebKit 启动器。本机通过 WEBKIT_BINARY 指向 WPE WebKit 26.0 的隔离运行器，Node 24.22.3，Playwright 1.56.1，Debian 13，2 核配额，8 GiB 内存限额，有 Noto CJK。此次显式设置 WEBKIT_FORCE_COMPLEX_TEXT=1，对齐 Playwright Linux 启动脚本的文字布局选项。前一次审计使用的本机运行器未显式设置这一选项。

- **native** 通过浏览器导航离开游戏的 Service Worker 作用域，到同源只读页读取 IndexedDB，再通过浏览器历史返回。记录 isTrusted、visibility 和 persisted，可区分重载与往返缓存恢复。随后关闭浏览器，从全新进程复用同一配置目录，校验存档、岗位、界面可操作及真实经营时钟继续前进。
- **synthetic** 在同一可见页面派发 pagehide，将简单 JS 求值、资源诊断和画布布局分开读取，再派发 pageshow。独立冷读与 native 相同。脚本和上轮帧率探针均保留各自采样口径，本轮没有包装 canvas.drawImage。
- **abrupt** 从正式 UI 完成装备移交和岗位调动，用正式 codec 解码校验已写入的 current，在固定游戏时钟下记录 SHA-256 和修订号。父进程随后仅强制终止该病例自己创建的进程树。新浏览器读取同一配置目录，先逐项比较已提交收据，再打开游戏、操作界面和观察时钟。此例只覆盖提交完成后的中断。

运行时保留每个 UI 阶段的开始、完成、时钟、事件和错误。结果在各病例的 result.json、run.jsonl 和 cold.jsonl。case.mjs 每一阶段有截止时间；run.py 在超出外层时限时会释放该病例的进程。排查失败时读最后一个 begin 及与之相邻的 end，不把运行中断填成 0。

## 复核 GitHub 的各次运行

下载仓库 Verify shelter 工作流 47054706838 的三份 Playwright 报告附件。ci_compare.py 从 HTML 内嵌的报告读取每个用例的独立结果，再从失败 trace 的网络记录比对页面 HTML 的 SHA-256 和加载的 JS 文件名。

```bash
python "$KIT/ci_compare.py" "$TREE/delivery/ridgepost-v0.3.3-production.zip" "$OUT/ci-comparison.json" \
  15695104708="$SECOND_CLASSIC_ZIP" 15696152795="$THIRD_CLASSIC_ZIP" 15694389883="$GREEN_V2_ZIP"
```

[完整交付卷宗](https://github.com/jerryzrs-eng/fs/pull/38) · [第 2 次 Classic 作业](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144080099201) · [第 3 次 Classic 作业](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144087861765) · [V2 作业](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144080099000)

## 对照先前失败的帧率用例

下列命令沿用此前的临时测试工作树和 #32 采样脚本。先在该工作树的空 dist 目录解开同一份正式包，确保没有其他构建混入，再在相同机器独立运行。两个历史失败的原始分钟样本位于 results/earlier。此前本机 WPE 运行器只补充动态库路径，没有额外设置 WEBKIT_FORCE_COMPLEX_TEXT。
 
```bash
python -m zipfile -e "$TREE/delivery/ridgepost-v0.3.3-production.zip" "$TREE/dist"
BENCH_MINUTES=3 BENCH_MODES=v2 python "$KIT/earlier_bench.py" "$TREE" 4a563b0f880d04b0443ddbb35d60ca769618b6e7 webkit soak "$OUT/earlier-protocol"
```

## 核对结果

第一次合成事件运行把派发 pageshow 到恢复可操作性作为一个 18 秒判定。results/drill/synthetic 的复跑保留同一预算，并在派发、画布就绪、状态读取、打开设置、关闭设置和经营时钟分别记点。重放时使用新的输出目录。任一用例未达到预期时，run.py 会返回非零，仍会执行该病例的独立冷读。

```bash
WEBKIT_FORCE_COMPLEX_TEXT=1 python "$KIT/run.py" "$TREE" "$OUT/drill" synthetic
python "$KIT/verify.py"
```

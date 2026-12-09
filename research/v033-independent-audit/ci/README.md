# 与补验直接相关的 CI 日志

记录来自 Verify shelter 工作流 47054706838。以下文件保留从 Playwright 的 Running tests 行至最终通过数的完整测试输出，去掉了终端颜色码，保留原始 UTC 时间戳、失败点、跳过项和源码行号。安装环境以及上传制品的步骤可在对应的 GitHub 作业查看。

| 作业 | 测试输出 | GitHub 源 | 报告附件 ID |
|---|---|---|---|
| 第 2 次 Linux WebKit / Classic | [59 通过、2 失败、9 跳过](job-144080099201-playwright.log) | [作业 144080099201](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144080099201) | 15695104708 |
| 第 3 次 Linux WebKit / Classic | [60 通过、1 失败、9 跳过](job-144087861765-playwright.log) | [作业 144087861765](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144087861765) | 15696152795 |
| 第 2 次 Linux WebKit / V2 | [61 通过、0 失败、9 跳过](job-144080099000-playwright.log) | [作业 144080099000](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144080099000) | 15694389883 |

附件 SHA-256、逐用例结果、实际入口及失败 trace 的 SHA-256 均在原始对照文件中。既有证据包也保留第 3 次跨房时钟的逐时刻摘录。GitHub 原始 Actions 附件受仓库保留期约束，分支中的测试日志与摘录可独立下载。[ci-comparison.json](../webkit-followup/results/ci-comparison.json) · [失败时钟](../webkit-followup/results/attempt-3-clocks.json)

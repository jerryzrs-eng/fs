# 两个旧 Production 安装的覆盖回归

| 原安装 | 固定来源 | ZIP SHA-256 |
|---|---|---|
| v0.3.2 | #34 随分支保留的正式包，Git blob `0390cddd34ab97ff7be5a17ed7cfbcdb01dcdbd7` | `03eee8a9921b16c5419fdbf7b7ce0ccc08c77f3f39f3a96159f0bfdef8efe7f6` |
| v0.3.2.1 | #35 固定交付，Build `7ac2c4d`，Git blob `11f947a2e6dd2274d006298297fa855db74887e3` | `0ca888f5f586067899698872d68289164a80238bdbd5777ae7197e0a61f75167` |

测试为每个旧版本开启独立的 Chromium 持久浏览器配置。安装实际 Production ZIP 后，从游戏设置导入 schema 5 事故存档，其中已有 9 个房间、7 名居民、5 件装备、3 份医疗包以及 2 起事故。只固定业务时间。每个用例始终沿用原 URL、Service Worker 作用域、浏览器配置和 IndexedDB 数据库。

1. 原文件在磁盘上替换为 v0.3.3 后，新 Worker 完成安装并等待。仍打开的旧标签能读到原入口和完整 schema 5 经营状态。v0.3.2.1 的设置继续显示旧 Build。
2. 关闭旧浏览器进程后以同一配置重新打开。新入口已接管，设置显示 v0.3.3 和实际源码的 Build。完整 State 等于正式解码器对旧存档的迁移结果。主槽字节等于独立编码的 schema 6 结果，备份槽保留升级前主槽的原始字节，修订号只增加一次。
3. 删除源站上该安装目录的所有文件，独立 HTTP 访问返回 404。另一新浏览器进程从新版 Worker 缓存启动。完整 State、IndexedDB 主槽、备份槽及修订号与上次检查相同。

版本和设置导航另在 956×440、740×360 和 440×956 Chromium 触控模拟中验证。Production 的离线资源清单、脚本和样式均剔除了 QA 专用命令与演练。QA 从「设置 → 高级设置 → 测试控制台」打开，外袭演练使用与经营操作隔离的 QA 数据库。iOS Safari 与主屏幕真实升级、缓存驱逐、后台恢复仍按设备清单核验。

从目标源码构建两种产物后执行 `npx playwright test -c playwright.console.config.ts`。该组测试会将设置 Build 与检出的提交对照。

[覆盖、等待激活与断网重开自动化](../../tests/console/update.spec.ts) · [版本、布局与包级隔离](../../tests/console/version.spec.ts) · [WorkBuddy 安装与回退](WORKBUDDY.md)

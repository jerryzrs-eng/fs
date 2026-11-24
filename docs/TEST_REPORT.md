# v0.1.0 验收报告

验收日期为 2026 年 11 月 24 日至 25 日（北京时间）。本次在生产构建上实际打开并操作游戏。模型与存档测试通过 35 项，三个浏览器配置共通过 33 项，另有 3 个不适用的设备组合。TypeScript 类型检查和 Vite 构建通过。

## 测试环境

|环境|分辨率、输入与覆盖范围|通过数|
|---|---|---:|
|桌面 Chromium 141.0.7390.37|1440 × 900 CSS px，键鼠、房间管理、刷新与离线重开|10|
|横屏 Chromium 141.0.7390.37|956 × 440，DPR 3，移动设备触控。通过 Chromium 协议投递连续单指及双指事件|12|
|横屏 WebKit 26.0|956 × 440，DPR 3。使用 Playwright 的 iPhone 15 Pro Max 配置覆盖为 16 Pro Max 的目标视口，验证轻点、面板、镜头按钮、存档和离线启动|11|

主机是 Debian 13 的无头 Linux 环境，配额相当于 2 个 CPU 核心，未暴露硬件 GPU。使用 Node.js 24.22.3、Vitest 4.1.12 和 Playwright 1.56.1。移动配置还覆盖 740 × 360 窄横屏以及 440 × 956 竖屏。桌面配置跳过移动方向切换和双指协议用例，WebKit 跳过需要 Chromium 协议的双指用例。WebKit 的长按拖放走 Playwright 鼠标指针路径，收取、建造使用触摸轻点。

GitHub Actions 在 Ubuntu 24.04 重跑了 35 项模型与存档测试、33 项浏览器用例。Windows Server 2022 从同一份源码执行 `npm ci` 和生产构建，在该系统的桌面 Chromium 中独立通过 10 项键鼠、导入导出、写盘恢复与离线启动用例。两个作业均已通过。[Linux 与 Windows 运行记录](https://github.com/jerryzrs-eng/fs/actions/runs/45459128270)

## 已执行的验收

|场景|检查内容|
|---|---|
|建筑和居民|测试同种同级合并、三联上限、升级触发合并、工位转移、储量和通路。浏览器内从名册招募和调班，长按居民跨房拖放，用建造菜单选址、拆除并检查确认与取消。|
|资源和成长|检查人数与属性影响生产、手动领取一批、库存封顶、经验和建设券、供电优先级，以及断粮断水后的恢复。在浏览器操作升级和加速。|
|事故|用固定随机种子重现加速失火、自然火灾和空房蔓延。浏览器触发加速失败，点击警报定位，调人扑救，验证生产恢复。|
|多层长时间经营|模型测试建至六层、招募 30 人，连续推进八个游戏小时，进行 480 轮一分钟的库存检查并逐房手动收取，检查人物成长、库容和连通。浏览器导入六层、32 人、含三联房的布局，核对渲染及离线重开后的状态。|
|持久化|19 项编解码与 IndexedDB 测试覆盖旧版迁移、数据篡改、无效引用、未来版本、事务回滚和并发写入。真实浏览器内执行手动保存、JSON 导出导入、重新开始、刷新和关闭重开，并主动损坏主档验证自动恢复上一份有效备份。写入失败的回归用例检查一批成品和库存仍在原处，重试成功后立即刷新，核对建设券与批次没有回滚。|
|离线时间|将浏览器时钟推进三天，再次加载并比较库存、血量与工作进度。另用 `pagehide`、`pageshow` 事件模拟挂起和重复唤醒。模型测试推进 30 天，检查消耗上限、单房只保留一批、重复结算及时间倒退。|
|冷启动与安装包|在 `/fs/` 子路径禁用 HTTP 磁盘缓存，通过 Service Worker 完成缓存后关闭页面并停止源站。先从测试进程确认源站已不可达，再开新页面恢复刚建成的前哨。另将交付 ZIP 展开到 Caddy 的 HTTPS 目录并校验回传文件。|

建造后立即刷新及写盘失败后重试这两条路径，还在横屏 Chromium 上各重复 4 次，8 次均通过。模型测试 16 项与存档测试 19 项可分别从测试源文件复核。[模型测试](../tests/sim.test.ts) · [存档测试](../tests/storage.test.ts) · [浏览器经营用例](../tests/browser/shelter.spec.ts) · [浏览器恢复用例](../tests/browser/recovery.spec.ts)

## 帧耗时和实际画面

在同一台主机上逐一打开六层、32 人的总览，关闭 Playwright 跟踪，记录连续 150 个 `requestAnimationFrame` 间隔。平均 FPS 按总经过时间计算，P95 表示 95% 的回调间隔低于表中值。

|环境|平均帧回调/秒|P50（ms）|P95（ms）|
|---|---:|---:|---:|
|桌面 Chromium|60|16.7|16.7|
|横屏 Chromium|60|16.7|16.8|
|横屏 WebKit|20|46|76|

Chromium 在该场景接近 60 FPS。高像素密度的 Linux WebKit 仍低于 60 FPS 目标。这项采样衡量浏览器回调节奏，实际 iPhone 屏幕呈现、连续游玩温升和耗电需要在硬件上测量。

审看截图后调整了横屏山脊比例、控制按钮的位置和六层总览取景，增强了工房灯光和火焰辨识度。游戏载入时将共享插画栅格化，静止镜头复用地形与房间底图。检查了 HUD、居民面板、收取气泡与火警的位置。所有 PNG 均来自生产游戏画布与 HUD，移动截图以 CSS 像素保存。

[手机横屏](screenshots/landscape-webkit.png) · [居民详情](screenshots/resident-webkit.png) · [火警与处置入口](screenshots/fire-webkit.png) · [桌面](screenshots/desktop-chromium.png) · [六层总览](screenshots/six-floors.png)

## 部署校验与复现

交付 ZIP 共 32 个文件，532,244 字节。已逐文件校验 ZIP、`dist/` 以及从本机 HTTPS 取得的内容。首次缓存包括 31 个页面、脚本、美术及清单文件，包内还包含 `sw.js`。校验使用临时测试根证书，核对了首页、Service Worker 和 manifest 的响应类型及缓存头。

SHA-256 `7593e6dcea649032dbe7b1381706e4f7a3dcdeb91b52b436efe4912dfcd0c63a`

```sh
npm ci
npm test
npm run build
npx playwright install --with-deps chromium webkit
SHELTER_SCREENSHOTS=1 SHELTER_FRAME_SAMPLE=1 npm run test:e2e -- --workers=1 --trace off
python scripts/package.py
```

本次运行生成的 [Playwright HTML 报告 ZIP](../delivery/playwright-report-v0.1.0.zip) 解压后，在该目录运行 `python -m http.server 8081`，访问 `http://localhost:8081/` 可逐条查看设备、用时、断言步骤与采样附件。

CI 在 PR 上执行模型、存档、类型、生产构建和浏览器用例，并生成 HTML 报告。下载 ZIP、Windows 本地启动、GitHub Pages 与局域网 Caddy 的 iPhone 安装步骤见 [README](../README.md)。

**真机验收仍待执行。** iPhone 16 Pro Max 的 Safari 与主屏幕独立模式，需要确认灵动岛和 Home Indicator 的实际遮挡、双指及系统手势竞争、锁屏与内存回收后恢复、飞行模式下重开，以及持续游玩帧率。Windows 10/11 本机的 Edge 与 Chrome 人工操作仍待验。后续排期见[路线图](ROADMAP.md)。

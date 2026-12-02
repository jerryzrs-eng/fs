# v0.3.3 入口防御候选版

[验收矩阵、生产实录及数值实验](evidence/v033-defense/README.md) · [Linux / Windows CI](https://github.com/jerryzrs-eng/fs/pull/34/checks)

# v0.3.2 战斗与医疗候选版

[生产实录、截图、存档迁移验收和双包](evidence/v032-survival/README.md) · [Linux / Windows CI](https://github.com/jerryzrs-eng/fs/pull/28/checks)

# v0.3.1 装备候选版

双槽穿戴、移交、库存守恒、schema 4 迁移和两份离线测试包已有专项记录。移动端记录来自浏览器触摸模拟，实机验收由维护者完成。[测试结果、原始截图、帧间隔及下载](evidence/v031-equipment/README.md)

# v0.3.0 冻结版 · 动画兼容性与最终包

维护者已完成人工 RC 验收，#19 合并至集成分支。以下两个包均从干净的 `git archive e43d1e9c9406a1dc61586b7a279f1d8bed3f3716` 按锁文件、生产及 QA 各自的构建模式生成。

|下载|文件数 / 字节数|SHA-256|
|---|---:|---|
|[QA（含测试控制台）](../delivery/ridgepost-v0.3.0-final-qa.zip)|67 / 691938|`f5b9ca0aa96b1519cfd9add4dae227f24b9e10d1125132e45ea4b84e3092d2a2`|
|[Production](../delivery/ridgepost-v0.3.0-final-production.zip)|64 / 683397|`7360972088af6d8a2f69545670b45e02d65318684fd9dbaaf661a4bed75feef9`|

**Windows 启动**　分别解压，在含 index.html 的目录打开 PowerShell。QA 运行 `py -3 -m http.server 8300 --bind 127.0.0.1`，打开 <http://127.0.0.1:8300/>。Production 使用端口 8310。保持同一地址可在下次启动时继续使用存档和本机动画设置。

**复现与修复**　在上一轮 RC 的 Chromium 中模拟减少动画，首页招募后等待 900 ms，模型人数为 7，场景快照仍为 6。原逻辑用停止推进的动画时间安排下一次场景同步。冻结版使用单调时钟安排场景及可观测布局同步，动画时间只控制视觉进度。静态模式从已提交的岗位、训练和事故重绘，关闭途中移动会将居民显示在当前目标岗位。设置支持“开启 / 关闭 / 跟随系统”，首次默认开启；本机偏好独立于经营存档。

**专项验证**　桌面 Chromium、移动 Chromium 与 Linux WebKit 各在 reduce 和 no-preference 环境运行，6 项全部通过。验证真实 Phaser 精灵帧在开启时推进、关闭时保持静止，实际点击招募和派岗后人数及岗位坐标更新，重新载入保留设置，切换系统偏好即时生效。QA 专项通过页面导入旧训练档、点击建造电梯、触发训练室火灾并推进到扑灭和训练完成，全程静态，核对场景房间、居民状态和火焰显示。

**全量及交付核对**　133 项单元与组件测试、TypeScript 检查和独立双构建通过。两个 ZIP 已逐文件与各自构建目录比对，Production 已逐项检查测试台入口、QA 库名和命令标识。Linux 全量浏览器和 Windows Chromium 计数在冻结修复 PR 的验收记录及 Checks 中。WorkBuddy 接续 Windows 11 和 iPhone 独立试玩与预发布准备。[交接步骤](tasks/WORKBUDDY_V030_FINAL.md)

---

# v0.3.0 发布候选版验收

[PR #17](https://github.com/jerryzrs-eng/fs/pull/17) 与 [PR #18](https://github.com/jerryzrs-eng/fs/pull/18) 依次合入 `integration/v0.3.0-population`。两个包的构建源码均为 **`56626a15dd1343c303c9e18a0bb5d5327e8db4aa`**，包含最终交付 `3ec26050f18987b237032bd99f2dd1fcb947f890` 和 `a29798dfdfd955cb94b740f2ff14b440d5e44dc4`。以下是本轮数据。

|本地运行包|文件数 / 字节数|SHA-256|
|---|---:|---|
|[QA（含控制台）](../delivery/ridgepost-v0.3.0-rc-qa.zip)|67 / 691584|`c84e46892074ba287b3e22f5e5084ac9599afda94e26b9044642373c50e69f89`|
|[Production](../delivery/ridgepost-v0.3.0-rc-production.zip)|64 / 683051|`9d7e3b4a790c47532c0489c8f83ebafc6176c5c9217b597c365e9b153f1d59a8`|

**Windows 启动。** 将两个包分别解压。在 QA 的 `index.html` 所在文件夹打开 PowerShell，运行 `py -3 -m http.server 8300 --bind 127.0.0.1`，访问 <http://127.0.0.1:8300/>。Production 同样操作，端口使用 8310。首次启动等待离线资源缓存完成。按 Ctrl+C 关闭服务，下次使用相同地址继续游玩。macOS 和 Linux 可用 `python3` 替代 `py -3`。

## 核验路径

- QA 的七个基础属性均通过真实按钮双击增加、单击减少，核对档案雷达、折叠列表、装备加成和刷新、导出、重置、导入后的值。首页双击只增加一人，床位达到 8/8 后按钮禁用，冷却期结束仍满床时显示原因。原招募面板及另五类 QA 命令随全量回归复验。
- 两个独立打包目录与 ZIP 逐文件比对相同。Production 的 HTML、CSS、JS 和文件名中检查了控制台入口、七个命令标识、调试命令全局对象与 QA 库名。两个解压包放在同一 origin 的两个子目录内，将 QA 建设券改为 708。Chromium 和 WebKit 均在关闭页面、实际停止 HTTP 服务后新开页面，分别恢复了正确的完整存档、场景和控制台可见性。
- 场景验收覆盖同层长按拖放、跨层乘梯及途中改派、生产室及七种训练室动作、头像与性别、火势、灭火器和渐隐。另对两种引擎的真实 Production 包逐次采样精灵帧和乘梯阶段，工作、待机、行走、训练和灭火均检测到同一人物同一片段的多帧变化。短片于 Chromium 956×440 录得，共 14.53 秒，约 0–8 秒可看派岗和乘梯，约 10 秒起可看火焰与烟雾消散。[生产包画布录制 MP4](evidence/v030-rc/residents.mp4) · [逐片段帧名、阶段与原始 RAF 样本](evidence/v030-rc/samples.json)
- 在渲染继续推进时固定经营时钟，派岗后即与纯模型执行同一命令所得的完整 State 深等。前进 60 秒后再次深等，覆盖训练、生产及扑灭事故。返程乘梯时触发生命周期挂起与恢复，模型结算剩余 59 分钟，再刷新。两种引擎均恢复相同的完整模型、八个唯一居民和正确目的房间。上述后台时序为浏览器生命周期模拟，离线冷启动另以实际停服验证。
- 13 个测试文件共 133 项单元及组件测试通过，含存档迁移、损坏回退和 IndexedDB 提交。TypeScript 和双构建通过。Linux 全套桌面、移动 Chromium / WebKit、QA 回归与 Windows 桌面 Chromium 的最终计数记录在联调 PR 的 Checks 和正文。

## 同机性能对照

同一台 Linux 云机使用 Chromium 156.0.8078.79 和 WebKit 26.0，DPR 3、触摸模式。基准为上轮实际交付的 Production ZIP（源码 `ad3e40156026cca70f7b260427998cadd1275175`，SHA-256 `67910c35c982c4afa7308a85b91fcee7616064284b2799ea00edc7aae881cda8`）。每次使用新浏览器上下文，在两个解压包中通过同一存档导入入口载入八名居民、两个楼层、发电和净水工位、两位力量训练者及餐厅火情。随后将同一居民由发电站调往净水站。每组在不带调试查询的生产页面采集连续 90 个原生 RAF 间隔，以最近秩计算 P50 和 P95，时间单位毫秒。逐帧跟踪和视频另行录制。

|环境及 CSS 视口|上一版 P50 / P95|RC P50 / P95|
|---|---:|---:|
|Chromium 956×440|16.7 / 16.7|16.7 / 16.7|
|Chromium 740×360|16.7 / 16.8|16.7 / 16.8|
|Chromium 440×956 旋转锁定|16.7 / 16.8|16.7 / 16.8|
|WebKit 956×440|49 / 67|49 / 72|
|WebKit 740×360|30 / 46|34 / 57|
|WebKit 440×956 旋转锁定|68 / 94|71 / 98|

Chromium 保持约 60 Hz。Linux 软件渲染 WebKit 在三个视口的 P95 分别增加 5、11、4 ms，紧凑横屏差异最大，竖窗旋转时绝对耗时最高。每组为一次短采样。iPhone Safari / 主屏幕模式的持续帧率、温升、内存回收恢复及系统手势仍需人工试玩。

**复验。** 使用锁文件安装依赖，执行 `npm test`、`npm run build` 和 `npm run build:test-console`。执行 `npx playwright test --config playwright.console.config.ts` 和 `npm run test:e2e -- --workers=1`。用 `python scripts/package.py --rc --variant qa`、`python scripts/package.py --rc --variant production` 打包。将上一版和 RC 的 Production ZIP 解压至 HTTP 服务下的不同目录，运行 `node scripts/rc-acceptance.mjs <上一版目录URL/> <RC目录URL/> <证据输出目录>`。可通过 CHROMIUM_BIN、WEBKIT_BIN 指定已安装的可执行文件。

---

# v0.3.0 体验优化 · 双包验收

[PR #16](https://github.com/jerryzrs-eng/fs/pull/16) 的目标是 `integration/v0.3.0-population`。#15 的 `ebc5871` 与表现交付 `c6109c1` 都是打包源码 **`ad3e40156026cca70f7b260427998cadd1275175`** 的祖先。两包使用该源码和同一锁文件。

|下载|文件 / 字节|SHA-256|
|---|---:|---|
|[QA · 测试控制台](../delivery/ridgepost-v0.3.0-qa.zip)|67 / 682115|`a3579f7cbe4bed36cd6822e4ddf86ef00b0dca7ca617d71069464519f594e4ec`|
|[Production · 游玩版](../delivery/ridgepost-v0.3.0-production.zip)|64 / 673709|`67910c35c982c4afa7308a85b91fcee7616064284b2799ea00edc7aae881cda8`|

每个 ZIP 的相对路径、数量和逐文件内容均与对应 dist 目录一致。两个 SW 分别预缓存 66 / 63 项本地文件。两个浏览器均从实际解压包启动，关闭页面、停止 HTTP 服务后重新打开同一地址，校验存档、场景与对应的控制台入口。Windows 解压后，在含 index.html 的目录执行 `py -3 -m http.server 8300 --bind 127.0.0.1` 并打开 http://localhost:8300/；同时测试两包时第二个目录可用端口 8310。

## 功能与平台

- 单元与组件测试 126 项通过。TypeScript、Vite 双构建、同源隔离与真实控制台 UI 两项专项通过。正式包 JS 已核对开发命令、F12 调用和控制台按钮标识；QA 可从设置或快捷按钮操作六类命令。[命令说明](tasks/CONSOLE_V030.md)
- 两种性别、32 种历史 look 映射分别核对。真实 Phaser 管理器按六张图集分别注册 19 种循环，测试检查已解析纹理帧及实际精灵播放状态。雷达与列表使用同次查询，按 SPECIAL 排列，基础上限 10，有效上限 12，装备加成参与有效值。[交付证据与布局截图](https://github.com/jerryzrs-eng/fs/pull/16#issuecomment-7241117320)
- 表现交付提交的 Linux 浏览器回归 92 通过、13 项按平台跳过，Windows 桌面 Chromium 通过。最终包提交的单测、类型、双构建、Linux Chromium / WebKit、Windows Chromium 及全量浏览器日志由 PR 检查按 SHA 保存。[最终检查](https://github.com/jerryzrs-eng/fs/pull/16/checks)

## 六人开局帧间隔

同一台 Linux 云机，956×440、DPR 3、触摸模拟。对 #14 原始 ZIP 与本轮解压包各取连续 120 个 requestAnimationFrame 间隔。只固定模型的 Date.now，保留真实渲染时钟；压力组在每帧回调中增加 18 ms 主线程工作。下表为 P50 / P95，单位毫秒。

|引擎与负载|#14 原包|Production|QA|
|---|---:|---:|---:|
|Chromium 156|16.7 / 16.8|16.7 / 16.7|16.7 / 16.8|
|Linux WebKit 26|49 / 68|54 / 75|50 / 71|
|Linux WebKit 26 加压|56 / 75|60 / 77|未测|

本次普通 WebKit 的 Production P95 增加 7 ms，加压组增加 2 ms。单次短采样不能确定差异全部来自动画。所有采样前后完整 State 深等。跨 3 小时后离线重开，同一引擎、同一组的各包存档逐字段一致。实机 Safari 与主屏幕的持续帧率、温升和安全区仍待人工复验。

---

# v0.3.0 本地包验收与 WorkBuddy 交接

联调目标为 `integration/v0.3.0-population`，正式运行源码合并点为 `f317ab847b1cfaf348ed532d7c90ded1300fabbb`。主题提交来自模型 #11、存档 #12、表现 #13。最终提交对应的 Linux / Windows CI、全量浏览器结果见[联调 PR #14](https://github.com/jerryzrs-eng/fs/pull/14)。

|检查|结果与复验入口|
|---|---|
|P1–P5 人口、救援、解锁与训练|模型、组件、迁移和 IndexedDB 合计 118 项单测通过；TypeScript、Vite 生产构建及 SW 清单生成通过。|
|P6 存档|原始 v0、两个 v1、半程训练 v2、家庭 v3 五个黄金输入都可复验。覆盖设置导入/导出重载、主备恢复和陈旧修订冲突。[样本说明](../tests/fixtures/README.md)|
|P7 表现与生产联动|新增 [生产人口闭环用例](../tests/browser/population-integration.spec.ts)，通过设置导入七人档，在真实控制器下配对、接生、刷新、解锁感知室、成年派岗、领取并再重开。Mock 表现预览另测并发待产、拒绝后重试与拖拽取消。|
|横屏与素材|六间新训练室、六张儿童肖像及六份新姿态图集随包提供。[原创源稿](../src/art/population_v03.py) · [紧凑横屏](screenshots/v03-quarters-pair-740x360.png) · [956 × 440 满床待产](screenshots/v03-birth-full-956x440.png) · [锁定竖屏](screenshots/v03-rotated-portrait-440x956.png)|
|ZIP|611843 字节，58 个文件。路径与内容逐项等于 dist，ZIP SHA-256 为 `bc6c9bcf6784e5dc290f660ae22a0f15f7895453a57f4c1b253880b73816a7e7`。[本地体验包](../delivery/ridgepost-v0.3.0.zip)|
|离线冷启动|SW 内容标识 `00fb96b6ca259221`。在 localhost 的 /fs/ 子路径提供实际解压包，Chromium 141.0.7390.37、Linux WebKit 26.0 均缓存 57 项；关页面、停止服务器、重新打开后，六名居民、schema 3 与场景画布正常恢复。|

WorkBuddy 下周接回存档模块及独立验收。按 [README 的本地启动方法](../README.md)复验同一包的 SHA-256、五档导入和离线重开，分别记录平台和浏览器。iPhone Safari 与主屏幕模式的安全区、实际旋转、锁屏后恢复、飞行模式冷启动及持续帧率须由真机核验。维护者另行安排云端部署和发布。

---

# v0.2.0 实机测试包验收报告

## 交付范围

模型 #3 `09870ba`、存档 #7 `39cdd1c`、表现 #4 `72c49bb` 和横屏主线 `05118f2` 已按原提交历史接入 #5。正式入口使用 Phaser 场景、实际控制器和 IndexedDB。表现预览另有注入控制器的组件测试。

- 装备和训练复用 Controller.act。控制器先把旧状态推进到命令时刻，在副本上执行操作并写入 IndexedDB；事务成功后才替换当前状态、刷新面板和提示玩家。生产入口用例通过真实居民档案穿戴、离线训练、领取、再次打开并卸下，每一步验证持有人或基础力量及个人秒数。
- State.version 与交换信封 schema 均为 2，IndexedDB 数据库继续使用原有库和槽位。v1 信封按原字段投影复验 CRC，raw v0 经 v1 迁移；迁移时补在库手套及零训练秒数。黄金档、主备回退、写失败重试、陈旧修订及三天离线重复恢复均有断言。
- 既有经营回归覆盖建拆与合并、生产收取、招募派工、火警、六层 32 人、双指缩放和离线冷启动。横屏测试覆盖 956 × 440、740 × 360，以及竖屏提示转回原面板。

## WorkBuddy 部署交接

解压 [ridgepost-v0.2.0.zip](../delivery/ridgepost-v0.2.0.zip)，把 ZIP 根目录的全部内容部署到同一静态 HTTPS 路径。Service Worker 的作用域为该目录。更新已有站点时保持来源与路径一致，重新验证 index.html 和 sw.js；首次联网打开完成缓存后，从 Safari 分享菜单添加到主屏幕。详见 [README](../README.md)。

|核对项|结果|
|---|---|
|发布 ZIP|553741 字节，40 个文件，逐文件与 dist 比对一致|
|ZIP SHA-256|`79871cf2f8972765ea0eb5c15b53cbb2370d1b734b53dfb064ef95bfd3a076ef`|
|PWA 内容标识|`4156cb2a0c64ba08`，预缓存清单包含除 sw.js 外的全部 39 个文件|

## 竖屏锁定修复

在 440 × 956 触屏视口模拟方向锁 API 缺失、被拒绝及请求成功后视口仍竖向，三种情况下都直接进入游戏。实际轻触发电站可收取电力，系统转横和转回后可在原设置面板继续操作。截图保留设备坐标方向。[WebKit 锁屏布局](screenshots/locked-landscape-webkit.png)

## 原 v0.2.0 联调平台与结果

2026 年 11 月 25 日，Linux 本机使用锁文件安装后，76/76 项单元测试、独立 TypeScript 检查和 Vite 生产构建通过。完整生产浏览器测试使用一个 worker，63 项通过，6 项因设备能力或输入方式不适用而跳过。Windows Server 2022 的桌面 Chromium 另通过 18 项，5 项移动设备用例跳过。[本机 HTML 报告 ZIP](../delivery/playwright-report-v0.2.0.zip) · [PR #5 最新 Linux 与 Windows 检查](https://github.com/jerryzrs-eng/fs/pull/5/checks)

首次 Linux CI 在 WebKit 冷启动时等待场景超过 8 秒；本机早期两轮也各遇到一次 WebKit 页面关闭，发生在不同用例。将首次场景就绪的等待上限单独设为 25 秒，并在 CI 串行运行浏览器用例。保留原有输入、写盘和恢复断言，以上本机最终统计为完整运行结果。

移动端为 Chromium 触摸模拟和 Linux WebKit。iPhone 16 Pro Max 实机仍需分别验证 Safari 与主屏幕模式的安全区、锁屏恢复、长时间运行及飞行模式冷启动。Windows 结果来自 GitHub 托管运行器。

---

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

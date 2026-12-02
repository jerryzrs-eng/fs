# 生产入口逐字段对照

Linux Chromium 141.0.7390.37 和 Linux WebKit 26.0 各完成 3 个双表现层场景。每个引擎的 45 个检查点均通过完整 State 深比较，同一检查点在两个引擎上也得到相同的存档哈希。交付源码为 `b728cd13c64bec40427991313efd8cfb714bd487`。从 Production 包加载的入口为 `./assets/index-D3-qwwNP.js`，SHA-256 为 `64b7d1e69673c79dbeed1ad3e522229fc436d04f66fb2abb0793d740515e4978`。六个用例在单个测试进程中共用时 3.9 分钟。

| 场景 | 操作和检验 | 检查点 | 原始记录（Chromium / WebKit） |
|---|---|---:|---|
| 建筑与持久化 | 新游戏、生产收取、招募、独立房建造和拆除、宿舍合并与升级、从设置来回切换、导出、刷新、关闭源站后在相同浏览器存储上下文新开页面 | 10 | [Chromium](parity/desktop-chromium-construction.json) · [WebKit](parity/landscape-webkit-construction.json) |
| 人口与训练 | 配对、怀孕、到期接生、成年，七个正式训练岗位完成并分别领取训练 | 15 | [Chromium](parity/desktop-chromium-population.json) · [WebKit](parity/landscape-webkit-population.json) |
| 装备、灾害与医疗 | 手枪、外套订领、穿戴、移交、加速引发火情、灭火，关闭动画下战斗、死亡、增援、撤退、击退入侵、医疗包收取、复活、治疗、模拟休眠三日后恢复 | 20 | [Chromium](parity/desktop-chromium-survival.json) · [WebKit](parity/landscape-webkit-survival.json) |

每个场景使用两个独立浏览器存储上下文，按 Classic、V2 的顺序各完成一轮。每次只打开一个游戏页面，并确认它处于前台。测试从 `1800000000000` 毫秒开始，只替换模型读取的 Date.now；浏览器计时器、RAF、performance.now 和音频时钟按真实时间运行。两边通过同一个生产入口和相同的操作序列执行。对照在每个检查点先等待预期业务效果，再对完整对象深比较，并记录两份经 schema 5 编码的存档 SHA-256。包含随档随机种子、时钟、实体 ID、装备归属、医疗库存、日志和所有嵌套字段。切换时另外逐次断言切换前后的完整 State 和导出文件。

测试用正式规则生成的初始存档，经设置面板导入。家庭、训练和入侵用例分别提供可复现局面。七种训练设施使用完成前一秒的存档，医疗用例从已有生产进度的房间收取。实际战斗回合、灭火、治疗、训练结算和岗位调配均由正式游戏执行。测试只使用 `?qa=1` 的只读快照及屏幕坐标辅助，另断言生产页面没有 QA 控制台。后台通过成对发出的页面生命周期事件模拟，iOS 锁屏和系统中断仍需实机验证。

## 复现

先构建生产产物，运行下列命令。浏览器引擎和系统依赖遵循仓库 Playwright 配置。

```sh
npm ci
npm run build
PRESENTATION_EVIDENCE=1 npx playwright test tests/browser/presentation-parity.spec.ts --project=desktop-chromium --project=landscape-webkit --workers=1
```

首次桌面调试发现工程用例在宿舍升级后点击了视口外的建造点，调整为在可见地块依次验证独立房和联房。七岗位初始供电不足使最远的幸运训练室停在 179/180 秒，补足初始库存后通过。先前源码 `3d44ae2` 的桌面与横屏 Chromium 共 6 个双上下文用例通过。表中六份记录均使用最终 Production 入口。

早期 Linux WebKit 本地依赖预检提示缺少 `libGLESv2.so.2`。使用本机 WPE 启动器后，较早入口 `index-5kmLjSjp.js` 的横屏测试在重开场景、读取初始布局和模拟后台恢复时超时。两份部分检查点保留在 [试跑目录](parity/pilots/)。Linux WebKit 与 Windows Chromium 在最终源码上的整套回归以对应 CI 作业为准。[运行日志](parity/runs.txt)

先前的双页面并行回放在 CI 两轮 WebKit 测试中分别超时于三日后台恢复和孕期开始。各次超时发生在等待业务游标推进阶段。顺序回放把两轮的每个完整快照按标签保存并深比较，另外核实两次入口哈希和标签顺序。最初的顺序版在同一端口保存两个已关闭页面的上下文，本地 WebKit 回到第一个上下文时出现 FetchEvent Load failed。最终用例为两轮分别启动静态源站，每轮先关闭页面、停服并核实 HTTP 连接失败，在原上下文完成离线冷启动后再进入下一轮。[初次错误记录](https://github.com/jerryzrs-eng/fs/actions/runs/46862437665/attempts/1) · [同提交复测记录](https://github.com/jerryzrs-eng/fs/actions/runs/46862437665/attempts/2)

> 历史记录。本报告仅适用于早期候选 ba01882。最终交付判定及较晚完成的稳定性测试见 [正式审计](REPORT.md)。

# v0.3.3 统一集成独立验收

**审计对象是 PR #38 的固定提交 `ba01882c61a742f5b7c4f28bee753dbba2997a38`。** 首人救援、正常复活、经营收据、入口数值和双表现层的定向验收均通过。该提交的 GitHub Actions 留有一项 Linux WebKit / V2 失败。本机按相同项目及表现模式单独复跑该用例 3/3 通过。发布判定须保留这一项差异。[候选提交](https://github.com/jerryzrs-eng/fs/commit/ba01882c61a742f5b7c4f28bee753dbba2997a38) · [CI 失败任务](https://github.com/jerryzrs-eng/fs/actions/runs/47011318516/job/143929624208)

## 对象和运行环境

| 对象 | 完整提交 | 本次用途 |
|---|---|---|
| PR #38 统一候选 | ba01882c61a742f5b7c4f28bee753dbba2997a38 | detached 工作树从锁文件安装、重新构建 Production、运行原始模型与浏览器 |
| PR #36 | a81e881a92107ad7b3a680c7f52d203c2e5eca87 | 预注册的控制样本、占房坏例、归档对照 |
| PR #34 防御 | 9182d7eba3eee76d3717deb805e812dcfc2d5173 | 单独编译正式模型，验证自然调度和连续来袭 |
| PR #35 经营 | c73fc6df148d1cf83972395ce46f4fd41259ee49 | 单独编译，核对同班组、同库容的生产与医疗收据 |
| PR #32 表现层 | 2bef967ad241ec2396b1910d8ae3d8a83394270e | 独立工作树重建，schema 5 性能对照 |

Debian 13 x86_64，内核 6.18.64，2 核配额、8 GiB 内存限额，Node 24.22.3，Playwright 1.56.1。Linux WPE WebKit 26.0 和 Chromium 141.0.7390.37 均使用本地 Production。#38 入口 JS 的 SHA-256 为 `02947e7772d4c372659c6baf0d239fbbe099cbe68b3814fba82fecb446524902`，与该次远端性能 CI 的原始记录一致。#32 入口为 `64b7d1e69673c79dbeed1ad3e522229fc436d04f66fb2abb0793d740515e4978`。[候选构建](evidence/unified/build.json) · [对照构建](evidence/reference/build.json)

## 最高优先级 · 首人救援通过

| 同一存档的操作 | 统一候选的实际结果 |
|---|---|
| 冷打开全灭 8/8 床、83 券、电站完成且被占据的档 | UI 无可执行的紧急救援。只读资格与正式 Action 均拒绝，手领/批领拒绝，居民、资源、批次和种子保持原值。 |
| 敌群尚在电站时存档退出、重开及离线一天 | 正式离线时钟冻结敌群。占房恢复后仍拒绝提前救援。 |
| 让敌群按正式路线离开 | 持有 83 券、电站仍待领。已有可兑现的常规恢复路径，依然拒绝紧急救援。 |
| 领取时向 IndexedDB 注入写盘失败，再重试 | 失败后仍为 83 券且进度为 1。重试后为 91 券、进度为 0。再次收取无收益。 |
| 两个真实浏览器页竞争复活不同居民 | 只有一个事务提交。败方重载，第三页冷开读到 **1 券、1 名活人**。Chromium 与 WebKit 都通过。 |
| 已领取的建设券被其他合法操作花掉 | 另一分支用 49 券建电梯，余额从 91 降至 42。此时重新评估为可救回首人，救援后余额 0，拒绝第二次救援。 |
| 两客户端竞争批领、常规复活、紧急救援 | 三种操作各自通过写入失败回滚、同修订争用、冷读及重复拒绝。此组使用正式存储实现与 fake-indexeddb。 |

电站待领的 **8 券属于生产批次**。另有独立用例验证 55 券现金加待领 35 券外袭奖金足以常规复活，以及仅有装备且无法立即兑现时仍可救援。旧 #36 隔离组合在相同输入上有 3 个救援断言失败，直接点击曾错误复活 p8 并把余额扣至 0。#38 的相同 13 组断言全部通过。[可导入存档](evidence/unified/model/occupied-save.json) · [候选模型结果](evidence/unified/model/model-tests.json) · [负对照](evidence/negative-control/model-tests.json) · [Chromium 冷读](evidence/unified/chromium-rescue.json) · [WebKit 冷读](evidence/unified/webkit-rescue.json)

## 防御与经营通过

- #34 和 #38 的入口依次为 2/4/6 岗、100/200/350 耐久、300/900 券升级。历史人口 10、600 秒保护/冷却、每 60 正式前台秒 12% 抽取、1–3 敌、敌方 16 HP 和 2–4 伤害均相同。8/10/96 人各两种子，先离线 1 天，再在线 2,400 秒，#38 的逐阶段时间线与 #34 完全相同。8 人未触发，10 与 96 人四局各两波。[自然时间线](evidence/unified/model/natural.json)
- 36 个两守卫时机样本及 21 组三连袭（63 波）逐行匹配 #36 归档。双敌的破门时刻为 40/50/65 秒。延迟治疗可以改变结局，全程无干预时升级门体仍会损失守卫。覆盖空门、无药、已受伤、跨房、内部事故并发、增援及连续阵亡。允许小前哨以空岗或两岗运行。相关源码差异为提交后命中观察等接线；样本没有显示经济或战斗语义漂移，因此沿用先前长期研究。[时机差异](evidence/unified/model/timing-diff.json) · [连续波差异](evidence/unified/model/stress-diff.json)
- #35 和 #38 在 12 组生产及医疗收据中逐项一致，包括实际入库、券、进度和居民经验。固定班组的 0.125、1、8 及完整入库均得 10 券，完全满库得 0 券。满库批领保留批次，医疗包只占用医疗库容。外袭领奖与收取一座电站交换先后顺序，都从 83 到 126 券；满装备仓的余件保留，重试不会再发现金；资源耗尽后各库存非负。[对照收据](evidence/economy-control/receipts.json) · [候选收据](evidence/unified/model/receipts.json) · [九项沿用断言](evidence/unified/model/prior-contract.json)

生产构建和 289 项单元/组件测试通过。独立工作树运行项目自带的六个定向浏览器测试文件，Chromium 与 WebKit 合计 25 项通过、7 项按设备或专用录像条件跳过。独立双页救援另在两种引擎实际执行。[本地测试清单](evidence/unified/browser-suite.log)

## Classic/V2、音频及画面

独立浏览器读取实际导入的 schema 6。将主音量和四条混音总线设为 37/21/48/60/70，切换 Classic/V2、三档画质、重载后配置均保留。每次切换都与之前的完整经营 State 深比较，包括 RNG、居民、装备、日志和外袭。已绘制居民的两槽与正式 holderId 一致。使用损坏图集的负向测试触发真实 V2 资源失败，切回 Classic 后可继续招募。两次页面挂起/恢复各只启动一次背景音乐，未重复发送业务声效或 raid commit，两种引擎均通过。

同一敌群从入口 r1 攻门、交战，随后转移至电站 r4。持续比较正式 advance 的完整 State、实际发布的 raid commit，以及画布中 gate HP、phase、roomId、targetId、敌人 ID/HP 与可见性。截图可见地表守门、开门、敌群进入前哨和转移提示。候选自带的路线/撤离测试另检查真实升降井与敌群清场。[WebKit 状态和逐帧观测](evidence/unified/webkit-presentation.json) · [Chromium 状态和逐帧观测](evidence/unified/chromium-presentation.json) · [转移截图](evidence/unified/webkit-raid-4-1800000044000.png)

## 可复现问题、必须关闭的验收项与实机清单

**远端 CI 的红灯尚需关闭。** 失败的是 Linux WebKit / V2 的“居民行为状态机与七维训练”用例。第 104 行已定位到居民 p9 的按钮，点击在等待元素可见、启用及稳定时耗尽 65 秒用例预算。trace 未记录点击完成，不能据此判断渲染器、输入或共享运行器哪一方是根因。独立工作树沿用 V2 环境变量、原 CI 路径、单 worker 运行 3 次，均通过。trace 和测试源码还显示，测试加载 population-preview.html?qa=1，使用内存打包的 population-harness，跳过附加 presentation 参数的公共启动函数。在新浏览器上下文中默认 Classic，因此作业标签本身不足以证明 V2 覆盖。另在临时测试副本显式请求 V2，并等待至少一名人物使用 modular 图集，再执行原动作序列，3/3 通过。建议补齐原 CI 用例的模式选择和断言。建议维护者在相同 SHA 的原 CI 作业复验，保留失败 trace，再依据结果决定修代码还是测试。当前没有可确认必须修改的经营或救援规则。[远端日志摘录](evidence/unified/ci-webkit-v2.txt) · [Trace 摘录](evidence/unified/ci-trace-excerpt.json) · [本地原路径复跑](evidence/unified/ci-local-replay/browser-suite.json) · [显式 V2 复跑](evidence/unified/ci-explicit-v2/browser-suite.json)

iPhone 尚需实机验证真实锁屏及系统回收后的冷启动、电话/耳机切换的音路、横屏与锁竖屏触控安全区，以及高人口持续运行时的热降频。Linux WebKit 的慢帧和已出现的 CI 红灯保留为独立事项。未合并、未部署，Business 的工作分支保持原样。

[验收清单](CHECKLIST.md) · [历史复跑说明](HISTORICAL-REPRODUCE.md)

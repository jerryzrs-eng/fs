# 岚谷前哨 v0.3.3 统一集成独立验收

**首人救援、经济、防御和定向双表现层功能验收通过。发布签核暂缓。** 本机 96 人 V2 长跑两次均未完整通过，一次页面崩溃，一次在挂起后超时。另有一项 PR #38 的 Linux WebKit 浏览器作业失败。错误发生在可见页面的 V2 跨房回放，测试在 8 秒内未读到目标经营时刻。同一正式包在本机按原用例连续两次通过。末节给出必须关闭的事项和可留至 iPhone 的项目。[PR #38](https://github.com/jerryzrs-eng/fs/pull/38) · [失败作业](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144087861765) · [原始状态](evidence/shipped/current-ci.json)

## 验收的是哪一份游戏

| 对象 | 固定提交 | 用途 |
|---|---|---|
| PR #38 集成交付 | 4a563b0f880d04b0443ddbb35d60ca769618b6e7 | 冻结的归档、最终测试与实施说明 |
| Production / QA 构建源码 | 9a08a64dd8d8ae650c910bf2983092bf85f07312 | 从锁文件重建，两种 ZIP 解开后逐文件一致 |
| PR #36 | a81e881a92107ad7b3a680c7f52d203c2e5eca87 | 负对照、预选时机与连续外袭样本 |
| PR #34 | 9182d7eba3eee76d3717deb805e812dcfc2d5173 | 正式外袭模型、自然调度对照 |
| PR #35 | c73fc6df148d1cf83972395ce46f4fd41259ee49 | 生产及医疗收据对照 |
| PR #32 | 2bef967ad241ec2396b1910d8ae3d8a83394270e | schema 5 同机表现性能基准 |

两个 #38 提交在 src、public、入口、依赖锁文件及 Vite 构建配置上无差异。Production ZIP 的 SHA-256 为 `5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182`，QA 为 `a8aaf13f5ba27c68c937d9660e45baed91c7e08b91ec9787e20c3f392931f9be`。独立重建分别匹配全部 146、149 个文件。以下浏览器验收直接运行解包的 Production，其入口 JS 摘要为 `6083ff23721952874a442327b1371fcdc18f0983b77e772cb27f67df35c0236e`。[逐包校验](evidence/shipped/package-checks.json)

本机为 Debian 13 x86_64、内核 6.18.64、2 核配额、8 GiB 内存限额。Node 24.22.3、npm 11.19.1、Playwright 1.56.1、Chromium 141.0.7390.37、Linux WPE WebKit 26.0。项目单元和组件测试 27 个文件、289 项全通过。最终 SHA 的 15 项 GitHub 作业中 14 项通过，包括 Windows、构建、归档和性能。[本机环境](evidence/shipped/build.json) · [单元结果](evidence/shipped/unit.log) · [CI 清单](evidence/shipped/current-ci.json)

## 最高优先级 · 全灭占房与正常复活

夹具为全灭 8 人、床位 8/8、余额 83、复活费用 90、电站满进度。**电站的 8 券属于生产奖励**。另以独立场景验证真正的外袭战果现金及满仓装备。旧 #36 隔离组合在同一占房档上错误放行首人救援，13 组独立模型断言中有 3 组失败。正式包对应 13 组全部通过，另通过 #36 的 9 项合同回归。[可导入存档](evidence/shipped/model/occupied-save.json) · [正式模型](evidence/shipped/model/model-tests.json) · [负对照](evidence/negative-control/model-tests.json) · [迁移及领奖等九项](evidence/shipped/model/prior-contract.json)

| 输入或操作 | 正式结果 |
|---|---|
| 敌群正在电站交战，检查救援资格，直接救援、手领或批领 | 拒绝操作，余额 83，全员仍亡，批次保留。提示可在撤离后筹券。 |
| 占房退出并冷开，或跨日离线后恢复 | 敌群按正式规则冻结，仍有正常筹券路径，救援资格保持关闭。 |
| 敌群按合法路径离开 | 可领取电站，未领前余额仍为 83，仍不能提前救援。 |
| 领取时注入 IndexedDB 写盘失败 | 余额和批次原样保留。重试后到 91 券、批次消耗。重复领取不能增加收益。 |
| 两页分别复活不同居民，再以第三页冷启动 | 仅一笔 90 券支出成立，存档中 **1 名存活、1 券、0 个该电站待领批次**。Chromium、WebKit 结果一致。 |
| 改走另一条合法分支，领取后花 49 券建电梯 | 余额 42，常规复活失败，此时可触发首人救援，救援后余额 0，第二次遭拒。 |
| 待领外袭奖金 / 仅有不可立即兑现的装备 | 55 券现金加 35 券可领奖时拒绝紧急救援。满仓且仅有装备、无法筹够复活金时允许救首人。 |

两种浏览器均使用真实同源 IndexedDB、一次配额错误注入、跨页竞争和第三页冷读。模型层另分别覆盖批领、常规复活、首人救援三种动作的失败回滚、同修订写入争用与重试。[Chromium 流水](evidence/shipped/chromium-rescue.json) · [WebKit 流水](evidence/shipped/webkit-rescue.json)

## 防御与经济

| 核对项 | 结果 |
|---|---|
| 入口与敌强 | 三级容量 2/4/6，耐久 100/200/350，升级费用 300/900。历史人口 10 开启，保护/冷却 600 秒，每 60 前台秒抽取 12%，敌群 1–3 人，单敌 16 HP、2–4 伤害。与 #34 一致。 |
| 自然来袭 | 8、10、96 人各两个固定种子，先离线一天再前台 2,400 秒，逐阶段记录与 #34 相同。8 人不触发，其余四局各两波。 |
| 延迟响应、无医疗或无人驻守、跨房与连续来袭 | 36 个反应时机样本和 21 组三连袭（63 波）逐行匹配 #36 归档。双敌破门 40/50/65 秒。有两名已伤守卫、玩家第 55 秒介入时，一级门 4 局中 2 胜、合计损失 6 人，二三级门均 4 胜、零阵亡。全程不干预时，三级门同样仅 2 胜且合计阵亡 6 人。样本支持保留治疗、增援反应时间与可选岗位；小前哨可用空岗或两岗。 |
| 正入库奖励 | 与 #35 核对 12 个收据，含实际入库、券、进度和经验。固定班组完全满库得 0 券；实际入库 0.125、1、8 及完整批次均得 10 券。满库智能批领保留批次，医疗容量独立。 |
| 生产与外袭账目 | 收批次与领奖对调顺序，余额均从 83 到 126。满装备仓可先领现金，腾位后取回剩余装备，重试不会再发现金。预览后敌群进房，正式行动拒绝收取并保留批次。四项资源耗尽后均为 0。 |

以上使用固定正式源码及真实 Action。自然调度、收据、时机和逐波观测均通过对照，故沿用 #36 的长期研究，未扩展至 192 条 90 天经营模拟。[自然时间线](evidence/shipped/model/natural.json) · [时机结果](evidence/shipped/model/timing.json) · [连续波差异](evidence/shipped/model/stress-diff.json) · [#35 收据](evidence/economy-control/receipts.json) · [集成收据](evidence/shipped/model/receipts.json)

## Classic / V2 与音频

在最终 Production 导入 schema 6，固定经营时钟，逐字段比较完整 State，包括居民、物品、余额、日志、经营时钟、随机种子与外袭。两引擎切换两种表现层和三档画质并重载均通过。已绘制人物两槽与模型装备持有人一致。主音量和四条总线的 37/21/48/60/70 在切换和刷新后保留。两次合成挂起均释放音频声部和场景块；每次恢复只增加一次背景音乐启动，业务声音和 raid commit 无重复。破坏 V2 人物图集后，实际触发资源故障，切回 Classic 仍能正常招募。[Chromium 独立断言](evidence/shipped/chromium-presentation.json) · [WebKit 独立断言](evidence/shipped/webkit-presentation.json)

在四个外袭时刻核对源模型、已提交事件和画面诊断。门 HP、阶段、房间、目标、敌人 ID/HP 与可见性匹配。实拍画面从地表攻门进入入口接战，随后显示目标电站并切换为电站交战。项目的跨层路线、守卫交战、修复、领奖和三级门整段回放在本机 WebKit 两次通过。[攻门](evidence/shipped/webkit-raid-30-1800000030000.png) · [转移](evidence/shipped/webkit-raid-4-1800000044000.png) · [入房](evidence/shipped/webkit-raid-4-1800000048000.png) · [本机回放](evidence/shipped/parity-replay/local.log)

## Linux WebKit 性能与稳定性

同机完整矩阵按 8/32/64/96 人、Classic/V2、三档画质、静止/高频移动镜头进行配对。逐格表保留样本数、P50、P95、超过 50 ms 的比例、进程树 PSS、私有内存和场景缓存。高人口最高画质加测两个 9 秒窗口。统计使用真实画布绘制间隔。[完整性能表](tables/PERFORMANCE.md) · [96 组同机配对指标](tables/paired.csv)

同机 WebKit 的 96 人高档快速移动合并 3 秒、9 秒、9 秒三个独立窗口。Classic 的 P50/P95 从 #32 的 112/175 ms 变为 115/196 ms；V2 从 95/163 ms 变为 99/153 ms。正式包两种模式在这一负载下的全部采样间隔均超过 50 ms。两个引擎各 12 个 V2 矩阵组合在切回 Classic 后候选视觉缓存都归零。[高档复测](tables/PERFORMANCE.md)

交付包归档的异机 Linux WebKit 原始数据复算如下。96 人、V2、均衡画质、带外袭预警的 15 分钟运行观察到 16,350 个绘制间隔，P50 为 51 ms，P95 为 70 ms，52.44% 超过 50 ms。96 人、740×360、DPR 3 的高画质外袭相机移动窗口 P95 为 140 ms。15 分钟后切回 Classic 时视觉缓存为 0，共享音频 PCM 约 10.68 MiB，进程树 PSS 为 1,206 MiB。固定 #32 远端 15 分钟为 P50/P95 61/86 ms、96.30% 超过 50 ms。两次远端工作负载与 runner 独立，跨版本差值以同机配对表为准。高人口场景慢帧值得追踪。PSS 本身不能定位应用内存泄漏。[归档 CI 长跑](evidence/shipped/archive-ci/linux-webkit-soak.json.gz) · [归档 CI 短窗](evidence/shipped/archive-ci/linux-webkit-matrix.json.gz) · [长跑统计](tables/soak.csv) · [#32 远端原始记录](https://github.com/jerryzrs-eng/fs/actions/runs/46912314972)

在正式包 96 人、均衡画质下，两种模式都在合成 pagehide 后读到 0 个场景块、0 个声部。pageshow 后 3 秒分别采到 Classic 70 个、V2 54 个实绘间隔。[同机后台恢复](evidence/shipped/wake/linux-webkit-matrix.json.gz)

早期集成提交 ba01882c61a742f5b7c4f28bee753dbba2997a38 在本机两个 3 分钟 WebKit 运行的尾段触发看门狗，15 分钟尝试只保存了前三个完整窗口并出现页面崩溃。从那版到正式构建有两处渲染文件变动。所有早期失败保存在独立目录，最终包的恢复与长跑另行记录。[早期运行日志](evidence/unified/series-runs.log) · [早期长跑日志](evidence/unified/long15-run.log)

## 当前必须关闭的事项与可留待真机的项目

1. **关闭 Linux WebKit 红灯后再签核发布。** 作业名为 landscape-webkit / classic，实际失败步骤是用例内部的第二次回放“v2 · 抵达相邻房间 1”。原始 trace 显示页面可见，时钟已从 1,800,000,054,000 改为 1,800,000,058,000。前三次快照仍为入口 r1 前往电站 r4、剩 4 秒；约 980 ms 发起的下一次快照未记录返回。8,001 ms 后断言超时。该任务 60 项通过、9 项跳过、1 项失败。同包本地两次原路径回放通过。需在同版 CI 环境重跑并保留每次失败 trace，区分页面长时间无响应、前台结算未提交和浏览器进程异常。现有观察不足以指认外袭寻路或存档错误。[远端失败](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/job/144087861765) · [原始 Trace 附件](https://github.com/jerryzrs-eng/fs/actions/runs/47054706838/artifacts/15696152795) · [时钟与快照证据](evidence/shipped/ci-trace.json) · [任务日志](evidence/shipped/ci-failure.txt)
2. **定位本机 96 人 V2 WebKit 页面崩溃。** 在最终包、956×440、DPR 2、183 房间合成档上单独运行，真实时钟与换装、派岗、画质/镜头操作均启用。第一次尝试保存第一个完整分钟后收到 page crashed / Target crashed，未进入末尾的挂起步骤。同条件第二次保存了全部 3 个分钟窗口（3,986 个绘制间隔，P50/P95 为 42/64 ms），随后已派发 pagehide，读取挂起后快照没有返回，6 分钟的病例看门狗终止浏览器。此轮未发出 pageshow，无法判定长跑后恢复的结果。两个独立短窗中的 96 人恢复均成功。宿主容器在首次崩溃及第二次等待期间的 cgroup OOM kill 计数均为 0。归档 CI 的 15 分钟使用另一份含外袭预警的档，两次测试的负载和运行环境分别记录。发布前需用同一存档与操作核对支持的 WebKit 环境，辨别浏览器或应用一侧的触发条件。两处失败现阶段没有共同根因的证据。[可导入的 96 人存档](evidence/shipped/large96-save.json) · [本机原始样本](evidence/shipped/paired-v2/linux-webkit-soak.json.gz) · [错误日志](evidence/shipped/paired-v2.log) · [容器观测](evidence/shipped/local-crash-host.json) · [同条件复跑及最后完成步骤](evidence/shipped/paired-v2-repeat/linux-webkit-soak.json.gz) · [挂起后的宿主观测](evidence/shipped/post-hide-host.json)
3. **iPhone 实机范围。** 原生横屏与锁竖屏的安全区和多点输入、锁屏及系统回收后的冷启动、来电/耳机音路切换、96 人时持续热降频及耗电。记录设备、iOS、画质、时长与样本 SHA，再决定真机默认档位。
4. 本轮没有发现需要变更门体配置、敌强、正入库发券、常规复活或首人救援资格的证据。

[独立验收清单](CHECKLIST.md) · [复验命令](REPRODUCE.md)

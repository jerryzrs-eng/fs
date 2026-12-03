# v0.4 废土外勤表现接入

Classic 已在居民档案提供时限、随身医疗包、整备费用和派遣入口，在前哨入口列出全部行程。居民档案可以读取外勤日志、查看伤亡和行囊、召回、接回遗体和清点归队。当物资未完全入库时，可腾出空间后打开同一行程重试。[Classic 实现](../src/ui/exploration.ts)

| Presentation V2 的读写点 | 模型接口与时序 |
| --- | --- |
| 派遣准备 | 从 game 调用 dispatchQuote(state,residentId,durationSeconds,kits)，读取 reason、cost、maxKits、equipment、damage、hp/maxHP 和有效属性。时限从 EXPLORATION.durations 取得，单位为秒。提交 dispatchExpedition，携带同一名居民 ID、时限和医疗包数量。 |
| 地图、名册与岗位 | expedition-presence 的 isAway(state,residentId) 覆盖离开入口至返所前的所有阶段。隐藏外勤人物的基地精灵，禁止将其空 roomId 解释为在入口待命。名册保留其身份、亲属和床位。归队到门后恢复基地人物，即使行囊仍待清点。 |
| 旅途详情 | expeditionList(state) 返回全部未结清行程；expeditionStatus(state,tripId) 包含独立 ID、residentId、phase、生命、已用时长、可返回用时、当前敌人、行囊和日志。exploring、encounter、combat 的 etaSeconds 表示现在召回所需时间；returning 为预计抵达还需的秒数。dead 为接回所需时间。 |
| 召回、接回、清点 | 向 controller.act 发送 recallExpedition、recoverExpedition 或 claimExpedition，并带 tripId。dead 成年人可接回遗体，抵达后仍需通过现有复活流程处理。领取后从最新快照读取库存和剩余物资。同一居民须结清上次行程后才能重新派遣。 |
| 前端通知 | 监听 window 的 ridgepost:expedition-commit，其 detail 为 tripId、residentId、previousPhase、phase、time。阶段字段可为空。只有提交成功后播放提示。恢复、离线返回、读档和切换表现层时，用当前快照重建旅途状态。可丢弃中间帧，模型会继续推进。 |

Codex 2 可接入地表路线、探索角色、环境音、遭遇和战斗动画。时钟、伤害、搜获、随行用药和返程资格由正式模型决定。合入 V2 时保留设置、旋转触控和动画关闭模式。复验时选用生产 PWA，从居民档案派遣、召回，断网重开，观察原居民与装备归队、领取后行程关闭；另用阵亡行程验证接回与复活。[浏览器用例](../tests/browser/exploration.spec.ts) · [早期探索与外袭研究 PR #25](https://github.com/jerryzrs-eng/fs/pull/25)

## 第二阶段 Classic 和 V2 接入差异

- 派遣报价增加 `homeKits` 与可空的 `post`，含房间名、在岗人数、是否生产或训练。准备面板显示已锁定的武器伤害、服装、出发后基地余药和到期后的返程耗时。在生产房只剩这一人时提示停产，训练房提示离岗会清除本轮未领进度。
- 抵达后的 `expeditionStatus(...).intake` 给出此次可入库的 credits、kits、items 以及 partial、blocked。在途时为 null。券、药和装备可各自部分到账。空行囊可办理归队。报价随库存变动，确认后展示已提交的最新状态。
- 玩家点召回后先显示预计耗时，可继续探索或确认。只在确认时发送 recallExpedition 和 tripId。阵亡时显示遗体、原装备与余药的归属。新地点仍通过既有行程日志显示，不需要新的持久字段或场景时钟。
- 固定组合现已直接运行首人救援的 13 个跨版本用例。表现层从正式报价读取资格、原因和现在的钱包。[正式恢复用例](../tests/schema7-integration.test.ts)

## Codex（B）正式接入点

| 时机 | 查询、Action 或已提交事件 |
| --- | --- |
| 准备与出发 | 居民详情调用 `dispatchQuote`，由 `Controller.act({type:'dispatchExpedition',residentId,durationSeconds,kits})` 提交。提交事件的 `previousPhase=null, phase=exploring` 表示已出发，可以隐藏基地演员。 |
| 外勤名册与详情 | `expeditionList`、`expeditionStatus` 提供原居民 ID、阶段、事件日志（最新在前）、elapsedSeconds、etaSeconds、hp、maxHP、kits、装备和行囊。进度刷新从已发布的 State 读数。每帧无需发送 Action。 |
| 地表锚点 | 从入口房间调用 `surfaceAnchors(gate,slot)`。threshold 为门槛，approach 和 arrival 为接近点、地表到达点。沿用同一世界坐标变换。岗位、寻路及伤害结算均由模型管理。 |
| 返程和抵达 | 主动召回发送 `recallExpedition`；预警或关闭动画不影响模型时钟。进入 returning 表示已折返，进入 arrived 表示到家。刚出门即召回可直接到达，离线跨多个阶段可只收到最终快照。归队者在入口待命，参与防御需要正式指派。 |
| 接回遗体 | dead 阶段显示随身装备和接回选项；`recoverExpedition` 的 dead → returning 表示接回已开始，hp=0 的 arrived 表示遗体已到家。刷新后可从阶段和当前 hp 重建界面。基地治疗和常规复活读取 `careStatus`。 |
| 战利品 | arrived 的 `intake` 是当前入库预览。提交 `claimExpedition` 后，成功的 Result.expeditionReceipt 与对应 `ridgepost:expedition-commit` 的 detail.receipt 含 tripId、residentId、实收 credits/kits、实际创建的 items（id、kind），以及 remaining 的 credits/kits/loot。部分入库时行程继续为 arrived。彻底清点后 phase=null。音效或到账提示选择一次通知来源，避免重复播报。 |
| 首人救援 | `shelterPresence` 区分总名册、在家、外出与各自生还者；床位仍用 `populationStatus`。死亡详情以 `emergencyRescueStatus(state,residentId)` 和 `careStatus` 报价，在返程、抵达、奖励清点、批领、复活和外袭变化后从最新状态重读。在外幸存者始终计入资格判断。 |

通过 Controller 串行执行的指令在 IndexedDB 成功后才发布回执或成功事件。写盘失败、余额变化导致拒绝、过期窗口竞争时，以失败结果或恢复屏为准。重新载入、导入和切换表现层时先读取快照，不重播历史提示。退出前后的离线跨度可合并不同阶段，日志保留模型给出的事件时刻。版本页脚读取构建注入的版本和短 SHA，QA 工具经「设置 → 高级设置 → 测试控制台」进入。

[隔离输入、回归矩阵与最终集成步骤](V040_INTEGRATION_PREP.md) · [控制器](../src/main.ts) · [真实生产入口用例](../tests/browser/exploration.spec.ts)

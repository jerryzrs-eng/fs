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

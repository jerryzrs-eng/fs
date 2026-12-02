# v0.3.3 入口防御接入手册

## Codex 2 · Presentation V2

从控制器获取当前已发布快照。新开、恢复、导入、切换表现层时，先用查询重建画面。Classic 的最小接线位于 `src/ui/defense.ts`、`panels.ts` 和 `shell.ts`。

| 查询或命令 | 用途 |
| --- | --- |
| `entranceStatus(state)` | 从 `src/systems/entrance.ts` 读取入口房间、等级、正式驻守 ID、参战资格、驻守容量、待分配新人 ID 和接待魅力。入口处画面位置不能推导参战名单。 |
| `entranceUpgradeQuote(state)` | 返回本级和下一级容量、耐久、费用、升级阻止原因。把展示报价的等级带入 `controller.act({type:'upgrade',roomId,expectedLevel})`。 |
| `gateDefenseStatus(state)` | 从 `src/systems/raids.ts` 读取警报阶段、剩余秒数、门体 HP、满耐久、预计突破用时、当前/下一房间、访问记录、敌群 ID 及 HP、守卫和死亡名单、结局、待领战果。时间单位为模型秒。和平时 phase 为 idle。 |
| `raidRoute(state)` | 当前连通图上通往下一未访问目标的房间 ID 序列。moving 时第一个实际目标取 targetId。施工与事故会改变可走路径，按最新快照重新定位。 |
| `controller.act({type:'assign',residentId,roomId})` | 派岗、支援或撤岗（roomId 为空）。换装、治疗、复活继续调用装备及医疗 Action。以返回的 Result 和刷新后的快照为准。 |
| `controller.act({type:'claimRaidReward',raidId})` | 部分领取后保留未领取项；仓库满时可以先领券，下次再领装备。战利品 ID 和当前外袭 ID 可以不同。 |

`window` 上的 `ridgepost:raid-commit` 是单次已提交快照变化通知，detail 类型见 `src/systems/raid-events.ts`。用 raidId、previousPhase、phase 触发预警、破门与离场，用 roomId、targetId 定位；enemyHits 和 residentHits 是本次更新后的生命，deadIds 是新增阵亡名单。快进一次可跨过多个模型步骤。初次挂载或在导入后直接显示查询状态，无须补播旧音效。静音和关闭动作时依然刷新门体、敌群、房间占用与警报。交战帧、门动画播放完成与声音回调无需向模型发送命令。

阶段转换依次为 warning、breaching、combat；守卫撤离或阵亡后，幸存敌人可在 moving 和 combat 间反复切换。战后 resolved 回报结局，下一模型秒进入 idle。根据查询的 hp/maxHp 绘制当前门体，战后恢复立即生效。外袭和其他房间事故各自保留，警报入口可跳转到对应房间。

## Codex 3 · 候选数值与重放

配置入口为 `src/config/balance.ts` 的 ENTRANCE_LEVELS、RAID。用同一 `createGame(startMs)`、seed、人员、装备、敌数和输入序列，分别升至三个等级。由 `startRaid(state,count)` 注入同一波敌人，逐秒调用 `advance(state,state.lastTick+1000)`。记录首次预警、破门、敌群逐层位置、伤亡与终局，以及同一时刻的库存和接待等待。验证离线时显式传 true。每个候选组单独记录参数、随机种子、入口人员及装备和渲染以外的操作时间轴。[对照组与采样指标](V033_ENTRANCE_TEST_PLAN.md)

QA 控制台提供触发外袭、指定人数、推进到可达阶段、设定攻门耐久、查看路径及准备满仓待领战果。阶段推进使用正式模拟，当前敌群可能在抵达下一阶段前已被击退，此时命令返回原因并保留原快照。正式模型奖励研究应使用实战掉落，面板生成战果用于检验部分领取和重复领取。

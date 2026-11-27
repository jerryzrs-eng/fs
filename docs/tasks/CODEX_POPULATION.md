# Codex · v0.3.0 人口模型与集成

**输入与开工**　维护者确认设计并合入 main 后，从[分支表](../MULTI_AGENT.md)记录的共同 SHA 开模型主题。输入为[字段、状态转移与 P1–P7](../POPULATION_V03.md)、[表现签名](../PRESENTATION_API.md)与[黄金输入](../../tests/fixtures/README.md)。

1. 在 core/types、config/balance 发布 v3 类型、Action、七种训练目标与人口门槛的独立提交，把 SHA 交两方。createGame、招募、出生三个入口按契约设初值；将生命周期与亲属查询从 game 导出，构造失败须保留种子及 nextId。
2. 在原 systems 内处理配对、换岗/拆并、容量、成年与救援。clock 保留整秒、180 秒、4 小时与真实到期边界；metrics、attributes、layout、incidents、game 按目标属性、占用与资格取值。交付 P1–P5 纯模型用例及固定种子/时钟，包括最后一床冲突和旧力量房。
3. 在联调分支按[模块归属](../MODULE_OWNERSHIP.md)接入 codec 和界面，检查拒绝/提交后的状态引用、生产图集和离线清单。与 WorkBuddy 走 P6–P7。PR 附提交清单、npm test/build、生产 e2e 与人工验证入口；等人工合并。

## 本轮模型交付

共同基线 7ba4889，公共接口提交 `a126a0639a8cfacc8aa40f2fa2131bb74ce3f7ba`。Antigravity 从 game 导入 lifeStatus、pairReason、populationStatus、buildingUnlock、trainingStatus；装备与训练 Action 使用原入口。主题审查见[模型 PR #11](https://github.com/jerryzrs-eng/fs/pull/11)。

独立复验：`npx vitest run tests/population.test.ts tests/growth.test.ts tests/sim.test.ts`；模型类型检查用 `npx tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution Bundler --skipLibCheck src/systems/game.ts tests/population.test.ts`。跨分支的 codec、房型映射与生产入口由联调分支验收。

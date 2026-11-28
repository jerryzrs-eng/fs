# 模块归属与修改范围

三方均可阅读全库。下表沿用 v0.2 的目录边界，约定 v0.3 的默认写入人，使同时工作的分支可以直接按路径拆分。任务交接或人员替换时，在 PR 记录实际承接人。

|写入路径|负责人|允许修改与协作边界|
|---|---|---|
|`src/core/types.ts`、`src/config/balance.ts`、`src/systems/`|Codex|维护 State、Action、Result、Controller、查询签名、数值与纯规则。发布接口变更示例给另两方。|
|`src/main.ts`、`index.html`|Codex 集成|维护控制器注入、生命周期和持久化提交顺序。UI 若需新宿主节点，描述角色和选择器，由集成人接线。|
|`src/ui/`、`src/scenes/`、`src/input/`|Antigravity Carbon|面板、导航、镜头、手势、动画及显示格式。选择和拖动只发送控制器命令。|
|`src/art/`、`public/assets/`|Antigravity Carbon|新房型使用独立源稿和本地资源名，保留旧图集、帧名及锚点。|
|`src/storage/`|WorkBuddy|处理版本化读写、校验、迁移、主备快照。规则验证引用模型查询，新增持久字段与 Codex 核对。|
|`tests/`|按任务分文件|Codex 负责编号 P1–P5 的模型用例，Antigravity Carbon 负责人口/训练面板组件测试，WorkBuddy 维护 fixtures、存档、端到端与跨版本联调测试。改已有公共测试先说明真实行为变化。|
|`docs/`、`AGENTS.md`、`README.md`、`CHANGELOG.md`|按主题|各方更新自己任务的说明。共享设计、路线图、版本记录和入口索引由 Codex 整合，验收报告由 WorkBuddy 汇总。|
|`.github/workflows/`、`scripts/`、`delivery/`、根目录工程配置及其余 `public/`|Codex 集成|发行、PWA、依赖和 CI。工作流、发布包或图标确需变动时单列影响与验证。|

新增文件落在对应责任目录。确需跨区动手时，在任务 PR 指明文件、原因及归还时间，受影响方可以继续做其余文件。任何调用方发现现有契约不足，都走 [接口变更与集成流程](MULTI_AGENT.md)，保留可信的旧存档与独立失败用例。

本轮联合基准（v2 黄金档、预览与对应断言）由 Codex 随设计提交，合并后样本归 WorkBuddy 维护。公共查询与 Action 由 Codex 发布签名，WorkBuddy 固定历史 reader，Carbon 维护图集、房型映射与 UI 调用点。三方的具体输入、输出和 PR 顺序见[当前协作入口](MULTI_AGENT.md)。

## v0.3.0 本轮交接

共同基线为 PR #10 的 merge commit `7ba4889f5bce4e50f03433d2088ffbce5f065986`。Codex 暂领 Git 协作、核心模型、src/storage、迁移测试和最终联调。存档使用独立 save 主题分支及 PR。Antigravity Carbon 独立交付 view 分支。下周 WorkBuddy 恢复后归还存档模块和部署职责，由其在独立环境复验黄金档、主备恢复及本地测试包。云端部署另按维护者安排执行。

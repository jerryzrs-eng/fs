# Codex · 居民成长模型与集成

**完成条件**：从相同起点运行现场、短时后台和长时离线用例，基础 S、装备持有人、单轮领奖数和 lastTick 均符合 [v0.2 协议](../GROWTH_V02.md)。交付源码、模型测试和联调 PR。

1. 按 [分支约定](../MULTI_AGENT.md) 从共同基线建立模型分支。阅读 types、balance、game、metrics、clock、layout、people、incidents。将拟新增的类型、查询签名和拒绝场景与两方核对，提供“在库 S4”“佩戴 S6”“停电半程”输入输出。
2. 在 [归属路径](../MODULE_OWNERSHIP.md) 增加 State v2、装备默认值、训练房、三个命令和两个查询。createGame 与 makeResident 都要给出初值。逐项审查奖励、加速、恢复、火灾和招募的属性读取。更新 roomStatus 对训练房的可读输出。
3. 在 assign、merge、demolish 三个入口处理个人练习进度，并覆盖单秒及分段离线时钟。为模型新增独立测试文件。用两个居民争同一件手套、未领取时换岗、邻房自动合并、停电后恢复、满级与重复领取、离线三天后重复唤醒覆盖边界。
4. 告知 WorkBuddy 新类型所在 SHA，向 Antigravity 交付从 game 导入的查询。在联调分支检查 Kind 的完整映射、场景加载、codec 旧档读取、main 的命令提交顺序及视图刷新。联调前后记录运行时版本、schema 与构建产物。

模型分支可以先跑纯规则用例。依赖其他方的存档或房型映射时，在 draft PR 明列缺口。完整联调通过类型检查、单测、生产构建及浏览器验收后才向 main 提交发布 PR。

# v0.3.3 集成来源与边界

统一分支从 #34 的固定交付提交直接分出。其 State、schema 6 编解码、CAS 写入、外袭进度和战果队列提供唯一业务基线。旧开发线按文件和调用点迁移。

|来源|固定 SHA|与 #34 的共同祖先|采用内容|
|---|---|---|---|
|[#32](https://github.com/jerryzrs-eng/fs/pull/32)|`2bef967ad241ec2396b1910d8ae3d8a83394270e`|`5e42f6f0e65841e1fee6e222d0fe795ae10b8cb7`|可选人物、场景及音频适配|
|[#34](https://github.com/jerryzrs-eng/fs/pull/34)|`9182d7eba3eee76d3717deb805e812dcfc2d5173`|`9182d7eba3eee76d3717deb805e812dcfc2d5173`|完整防御基线|
|[#35](https://github.com/jerryzrs-eng/fs/pull/35)|`c73fc6df148d1cf83972395ce46f4fd41259ee49`|`cd093c6b48e720bcaaee424a11986732387b10c8`|经营动作、恢复资格、发布及 QA 工具|
|[#36](https://github.com/jerryzrs-eng/fs/pull/36)|`a81e881a92107ad7b3a680c7f52d203c2e5eca87`|`9182d7eba3eee76d3717deb805e812dcfc2d5173`|90 天实验、配置结论和救援断言|

## 并行修改图

表中显示相对三线共同祖先，各分支共同修改的运行时代码与构建配置。每列按 Git 实际路径差异计算。#36 的研究文件仅作为依据。

|路径|#34|#32|#35|
|---|---|---|---|
|`.github/workflows/verify.yml`|修改|修改|—|
|`package.json`|修改|—|修改|
|`src/core/types.ts`|修改|—|修改|
|`src/main.ts`|修改|修改|修改|
|`src/systems/clock.ts`|修改|修改|—|
|`src/systems/combat.ts`|修改|修改|—|
|`src/systems/game.ts`|修改|—|修改|
|`src/systems/incidents.ts`|修改|修改|—|
|`src/ui/panels.ts`|修改|修改|修改|
|`src/ui/survival.ts`|—|修改|修改|
|`src/ui/test-console.ts`|修改|—|修改|

## 资源与源码凭据

Presentation V2 的原构建源码为 `b728cd13c64bec40427991313efd8cfb714bd487`，经营修复原构建源码为 `7ac2c4d76e9a018673bc1ad80b4bfe062efe8102`。以下为从指定 Git 对象实际读取的交付包 SHA-256。

|来源|包|SHA-256|
|---|---|---|
|2bef967|ridgepost-v0.3.2-presentation-v2-production.zip|`0d3c1f84680506086dddca4044a39135a6dcf12cd0a64bbe11c5764387fcbe31`|
|2bef967|ridgepost-v0.3.2-presentation-v2-qa.zip|`dab000206efa22c1240a61d8c1deb0b1f0553c98a5f9317cf7d5b6482c679aea`|
|c73fc6d|ridgepost-v0.3.2.1-production.zip|`0ca888f5f586067899698872d68289164a80238bdbd5777ae7197e0a61f75167`|
|c73fc6d|ridgepost-v0.3.2.1-qa.zip|`fe09d7d931d224ccc39b749433fde02e7d6151844954a3fa0334d66d8f52b401`|

## 业务及表现接线

- 单一业务控制器串行处理时间和操作。已展示的事务反馈取自成功的存档写入，外袭沿用 #34 的逐步落盘、CAS 修订和迁移行为。切换表现层只改变设备偏好和渲染资源。
- 正式入口、门体和敌群读取 gate、raid 和实际房间拓扑；地表锚点只在场景坐标中存在。音频时钟与渲染模式独立，离线恢复重建观察基线。
- 在具有相同源站、路径和浏览器配置的测试安装上核验旧 Service Worker 被新版接替，并保留旧库的存档。生产与 QA 采用不同存储库。

## 数值取舍

从 #36 的原始 campaigns.json.gz 复算：192 条 90 天轨迹共 7,842 波。筛选正式经济 A、固定敌人强度且开启自然袭击，132 条轨迹在第 90 天的累计启动数合计 5,580 波。两名低血量守卫、第 55 秒治疗的独立实验在三级门分别记录 58、9、0 人次阵亡。10 人基地、三级门的两人与六人常驻方案平均生产券分别为 61,141.67 和 17,477。保留 #34 的门体等级、驻守容量、耐久、价格、敌人强度与自然来袭频率，以及 #35 的正入库发券规则。[研究方法、原始数据与统计](https://github.com/jerryzrs-eng/fs/tree/a81e881a92107ad7b3a680c7f52d203c2e5eca87/research/defense-balance)

## 版本边界

PR #28 仍开放并等待人工验收。原四个输入 PR 和主分支各自保留。撤回整套候选前先导出 schema 6 存档；已有 schema 6 写入的数据库需使用兼容读器。

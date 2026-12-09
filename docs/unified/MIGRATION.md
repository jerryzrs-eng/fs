# Schema 6 迁移与恢复

v0.3.3 沿用 #34 的编码器、IndexedDB 存储协议和业务时间定义。Production 使用原 `ridgepost-shelter` 库，QA 使用 `ridgepost-shelter-test-console`。经营修复、混音偏好和渲染选项不扩展 schema。

|输入|实际检查|
|---|---|
|raw 0、schema 1 和 2|原始档、启动档、事故和训练样本均可经原迁移链进入版本 6。房间和居民 ID、时间游标、随机种子留存。|
|schema 3 和 4|家庭和装备样本恢复后，完整规范存档二次编码与首轮结果逐字节一致。既有测试另校验亲属、穿戴实例和所有权。|
|schema 5|医疗战斗样本和拥挤入口样本保留正式工位与待分配规则。新增活动外袭为空、战果队列为空，按 #34 初始化冷却。|
|schema 6|在同一种子下，一份存档每步重新编解码，另一份持续运行。预警、攻门、交战、移动及结束全部经历，逐步比较完整 State。|
|损坏与并发|校验原代 CRC 与输入约束。损坏时读取备份；高于当前的格式直接拒绝；两个写入者通过 revision 比较保护进度。外袭途中、领奖和设施岗位的失败事务有独立测试。|

从仓库根目录执行 `node scripts/check-unified-migrations.mjs /tmp/migrations.json`。逐档记录输入、规范输出 SHA-256 和五个外袭阶段的快照指纹。原安装覆盖须保持同一域名、端口、路径和浏览器配置，另通过两个实际旧 ZIP 的 Service Worker 更新测试核验。[原始迁移记录](../evidence/unified/migrations.json) · [存储协议](../ARCHITECTURE.md) · [覆盖更新与回退](WORKBUDDY.md)

# 实际 Production 包的逐字段对照

Linux Chromium 141 和 WebKit 26 各以相同初始存档、随机种子、业务时钟和操作序列分别回放 Classic 与 V2。每个检查点首先验证业务效果，随后对完整 State 深比较并记录规范化 schema 6 存档的两个 SHA-256。最新八个场景在单进程依次执行，耗时 6.3 分钟。每种引擎 66 个检查点均相等；相同检查点的标签、业务时间、种子和存档哈希在两个引擎之间也全部吻合。

|操作|每个引擎的检查点|原始记录|
|---|---:|---|
|生产收取、招募、建造合并、拆除、升级、切换、离线冷启动|10|[Chromium](evidence/parity/desktop-chromium-construction.json) · [WebKit](evidence/parity/landscape-webkit-construction.json)|
|配对、接生、成年和七维训练|15|[Chromium](evidence/parity/desktop-chromium-population.json) · [WebKit](evidence/parity/landscape-webkit-population.json)|
|装备、火灾、生物入侵、增援撤退、死亡、医疗复活及挂起恢复|20|[Chromium](evidence/parity/desktop-chromium-survival.json) · [WebKit](evidence/parity/landscape-webkit-survival.json)|
|外袭预警、门体受损、破门、跨房/跨层、守卫接战、修复、领取战果、入口升级|21|[Chromium](evidence/parity/desktop-chromium-defense.json) · [WebKit](evidence/parity/landscape-webkit-defense.json)|

回放使用从交付 ZIP 解压的目录。每种表现每次使用独立源站和浏览器上下文，保持单一游戏页面处于前台。只控制经营时钟，使用真实浏览器 RAF、音频和输入事件。在离线阶段停止源站，在原上下文新建页面。八份记录的入口指纹均为 `6083ff23721952874a442327b1371fcdc18f0983b77e772cb27f67df35c0236e`。

另在固定时钟下连续进行 12 轮 Classic → V2 → Classic，比较全 State、IndexedDB 修订号、每个房间的屏幕位置、缩放、画质、动画、混音、画布、输入监听器及计时器注册数量。切回 Classic 时仅可选视觉缓存清零，正在运行的共享混音器仍在播放。[切换原始数据](../evidence/unified/switches.json) · [离线冷启动与全资源字节核验](../evidence/unified/archives.json)

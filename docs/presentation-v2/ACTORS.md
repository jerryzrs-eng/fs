# 居民渲染接入与验证

入口仍使用同一 ShelterScene。每个居民的 Sprite 在 Phaser 的 Canvas 渲染回调中读取已选中的帧；脚底使用原世界坐标，外观、镜像和电梯缩放均在同一父容器变换下绘制。点击、拖动、调派、血量、岗位和动画是否暂停沿用正式入口。关闭人物模块可用 `?presentation=v2&disablePresentation=actors`。只关闭动作条可用 `?presentation=v2&actorCache=off`。

## 取材和装备映射

[#27 固定提交](https://github.com/jerryzrs-eng/fs/tree/7869df763d2aaa7bdb3355fef9abad8bdd8420dc/candidates/character-renderer) 的 25 个成人动作中选入 22 个，保留动作源的四列姿势与主副握点。原图集负责配对、孕期和儿童等专用动作。成人死亡使用倒地动作，死亡后不持械。稳定外观直接取 `queryPortraitIndex`；旧档仍按原规则组合性别与外观，不增加存档字段。已提交物品的 `holderId` 决定穿戴者。

|正式物品|V2 表现|
|---|---|
|工作手套|独立手套替换手掌，沿用主副腕点|
|勘探夹克|coat-surveyor 图层随躯干倾斜|
|岚谷巡守披风|coat-night 图层随躯干倾斜|
|信标短铳|wp-switchback，单手握点 (22,23)|
|弧光巡守铳|wp-coil-vine，副握点 (40,13)|
|长明辉光器|wp-drum-caster，副握点 (39,16)|

以上五个衣片/武器图形来自 [#24 固定提交](https://github.com/jerryzrs-eng/fs/tree/746c930c0bed81fa934959a69d669e82e10c2a85/candidates)，由 #27 整理为可裁剪原稿。脸、头发、躯干及工具同样回溯至 #27。新手套路径在 [筛选生成器](../../src/art/presentation_actors.py) 中。运行 `python src/art/presentation_actors.py` 可从已取回的 #27 Git 对象重建 SVG 和索引。分发的 SVG 也可直接逐片编辑。逻辑框 80×72、脚底 (40,66)，方向不进入缓存键。随手持工具工作时，正式武器收纳在躯干后方，乘梯保留同一脚底。

## 策略和释放

#27 比较了完整旧图集、实时分层、头身组合、四帧动作条。头身组合在 WebKit 的 96 个不同外观样本产生频繁淘汰。候选采用旧图集兼容路径、实时分层及动作条三种方式。真实同屏的稳定组合持续 400 ms 后才准入动作条，每帧最多烘焙两条。时间门槛属于候选参数，仍需设备复验。超过预算时各离散组合共用一个实时分层画布，最近两秒使用的动作条受保护。每条占 `80 × 72 × 4 帧 × 4 字节 × DPR²`，上限 48 条、8 MiB。DPR 2 下可同时驻留 22 条，DPR 3 为 10 条。切画质、停用、后台挂起和销毁场景释放源表面、动作条和工作表面。异步加载携带代次，过时结果不能重新安装。

## 生产入口实验

`node scripts/presentation-bench/actors.mjs dist` 在两个 Linux 引擎上通过正式设置页导入同一 schema 5 存档。32 人场景包含多层生产、训练、三处火灾与两处入侵；测试固定模型时间，保持视觉时钟、浏览器 RAF 和 Phaser 循环运行。在 956×440、DPR 2 下，每个方案预热 1.2 秒、取样约 3.2 秒；记录量为实际绘制游戏画面的间隔。每组检查可见居民与存档的装备归属、渲染路径及切回 Classic 后的资源计数，并逐字段核对 State。另阻断图集请求，验证仍有画面和可用的经典居民。

32 人生产入口结果（毫秒）如下。实验时同一云机同时进行回归和压力测试；WebKit 样本数较少。

|引擎|路径|绘制间隔数|P50|P95|P99|大于 50 ms|动作条数|
|---|---|---:|---:|---:|---:|---:|---:|
|chromium|实时分层|44|66.6|133.2|250.1|56.8%|0|
|chromium|混合|130|16.7|50|83.4|3.1%|22|
|chromium|阻断 SVG 后回退|113|16.7|66.6|83.3|6.2%|0|
|webkit|实时分层|6|366|544|544|100.0%|0|
|webkit|混合|10|303|403|403|100.0%|22|
|webkit|阻断 SVG 后回退|11|265|435|435|100.0%|0|

六组回到 Classic 后，人物拥有的纹理数与估算字节数均归零；逐字段状态相等。在这一固定工作集，两种引擎的混合路径绘制间隔 P95 均较短。其收益大小随并行负载及可见动作数变化。

[逐帧原始数据与构建 SHA-256](../evidence/presentation-v2/actors/observations.json) · [高并发复测](../evidence/presentation-v2/actors/concurrent-load.json) · [Chromium 实际战斗近景](../evidence/presentation-v2/actors/chromium-equipped.png) · [WebKit 实际战斗近景](../evidence/presentation-v2/actors/webkit-equipped.png)。首次 WebKit 启动因系统 ldconfig 未登记私有 libGLES 失败，使用已安装的 WPE runner 与私有共享库恢复。首轮 Chromium 使用 Playwright 合成时钟，该轮数据单独保留。[首次启动记录](../evidence/presentation-v2/actors/first-webkit-launch.log) · [合成时钟样本](../evidence/presentation-v2/actors/clock-shim-first-run.json)

## 96 人投影密度复测

保留按人物实际投影密度选取源图、临时表面和动作条的调整。在画质上限内，以世界镜头缩放 × 输出 DPR 估算每个角色逻辑像素在屏幕上的物理像素数。1× 档从低向高在 1.1 以上退出，从高向低到 0.85 以下进入；2× 档对应 2.1 / 1.85。超过该范围恢复当前画质上限。装载新密度时继续显示旧表面，解码完成后一次换入源图并释放旧源图、动作条和临时画布。

复现命令为 `node scripts/presentation-bench/actors.mjs dist docs/evidence/presentation-v2/actors/lod projection`。每个引擎顺序为固定密度 A、投影密度 B、B、A，每轮用新浏览器页面导入同一 96 人存档。独立关闭参数为 `?presentation=v2&actorLod=off`。窗体 956×440，世界画布 CSS 956×330；所有八次均校验其 backing store 为 2868×990。模型时钟固定，镜头外观独立计时。每次 B 均在回收测试前以正式设置和房间定位靠近已装备居民，并验证居民实际使用 3× 源纹理。

|引擎及顺序|静止绘制数|静止 P50 / P95 / P99，ms|平移绘制数|平移 P50 / P95 / P99，ms|动作条|人物表面字节|
|---|---:|---|---:|---|---:|---:|
|chromium A|7|400 / 533.3 / 533.3|211|266.6 / 800 / 1066.7|10|10,851,840|
|chromium B|33|83.3 / 183.3 / 216.7|214|166.6 / 333.3 / 550|25|2,588,160|
|chromium B|83|33.3 / 66.8 / 483.3|221|83.4 / 866.7 / 1333.2|25|2,588,160|
|chromium A|26|100 / 216.6 / 400|216|100 / 233.3 / 366.7|10|10,851,840|
|webkit A|11|178 / 783 / 783|10|277 / 2379 / 2379|10|10,851,840|
|webkit B|41|51 / 266 / 343|22|79 / 109 / 112|25|2,588,160|
|webkit B|40|62 / 121 / 244|14|94 / 245 / 245|25|2,588,160|
|webkit A|27|104 / 174 / 192|21|121 / 149 / 170|10|10,851,840|

四次成对比较的静止 P50 都下降。远景从 3× 降至 1× 后，动作条可容纳本次 25 种组合，人物表面估算从 10,851,840 降至 2,588,160 字节。该收益支持在 V2 内默认采用投影选择。快速平移的 P95 在两组比较中变差；云机与其他浏览器检查共享资源，极端 WebKit 样本仅含 10 个平移绘制间隔。本轮不以这些数据判定移动帧率或 iPhone 热功耗达标。换密度期间的短暂重叠峰值和浏览器内部分配仍需独立观测。若设备出现清晰度或贴图抖动，先关闭 actorLod，保留姿势、装配和动作缓存。

[逐帧样本、角色资源统计和构建指纹](../evidence/presentation-v2/actors/lod/projection.json) · [Chromium 近景](../evidence/presentation-v2/actors/lod/chromium-equipped.png) · [WebKit 近景](../evidence/presentation-v2/actors/lod/webkit-equipped.png)

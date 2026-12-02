# 场景美术选择与实际入口验证

#24 固定提交为 `746c930c0bed81fa934959a69d669e82e10c2a85`。从其干净归档执行 `python -B candidates/future-art/source/generate.py`，检查索引中的每幅 SVG、字节数、物理尺寸与图集行列。98 项设计共 158 个 SVG、935,925 字节，重建后索引及 SVG 逐字节一致。生成入口分别调用武器、服装、居民、敌人和地点生成器。武器持握相对 48×54 逻辑格，人物及服装相对 32×54 逻辑格，共同绕脚底中心翻转。人物选择记录见[人物适配报告](ACTORS.md)。

## 进入游戏的环境资产

| 正式显示 | 固定源稿与改绘 | 运行资源 |
| --- | --- | --- |
| 辉尘蛾及警报面板缩略图 | 选 #24 烛帆蛾的翅形、分件和骨架。根据 #28 辉尘蛾色板添加带光翼脉，保留正式种名。镜像统一面向守卫，保留四列，从五行中选择待机、攻击、受击和倒地，64×48 裁为 64×44。 | glowMoth-anim.svg、glowMoth.svg |
| 医疗室、医疗包 | 保留 #28 的药柜、病床、心电监护与叶形标记，采用 #24 locations.py 的凹槽仪表、抽屉及铭牌绘法添加双表氧气调节器、治疗车及库存标签。 | medbay.svg、medicalKit.svg |
| 装备仓库 | 保留 #28 原装备陈列，根据 #24 仓储箱铭牌和手推工具的颜色与线形添加箱号和收货车。 | storageRoom.svg |

#24 中的另外七种变异生物、六种人形敌人、六个未来设施和六个废土场景均未启用。两个正式房间继续使用 240×116 的原坐标和合并房间的裁边。正式规则仍引用 schema 5 的房间、医疗包和敌人 ID。

重建命令为 `python -B src/art/v2-environment/generate.py`。输入包含 #28 已入库的正式 SVG 和选自 #24 的原始 `fauna-sailmoth.svg`，后者的 Git blob 为 `40dbcc305baa88606f38b6adfc3919161a79eab1`。引入艺术品的阶段提交为 `7f73ecc`，回退与挂起修复为 `3d44ae2`，敌人初始站位修复为 `cc0ba08`。五个输出文件共 55,057 字节，重新生成后 SHA-256 全部一致。源稿只随开发仓库交付。


## 生成物校验

| 文件 | SVG 字节 | SHA-256 |
| --- | ---: | --- |
| glowMoth-anim.svg | 10,172 | `18869a6c5474789963af9e5e746365dd2f62e3bbbb701d0fb678ecb0ca3647c3` |
| glowMoth.svg | 2,105 | `9b8559b1645223ef2f941ca0aaddfbc1ad482892e287bf8f234c3614a07cd036` |
| medbay.svg | 15,436 | `0698ee3fab8cb336e5119964ef846e1be7286985f215886c0cb812ddc7dd6641` |
| medicalKit.svg | 1,416 | `d8dfefc60cda7989f262bd359410ecbd9550fa2f06d2217c39f8d14172b49782` |
| storageRoom.svg | 25,928 | `0d2fbe81cf35ae13503537f19a4e1fd9a1707b054824b7fd1cb2ff473932d984` |

## 真实入口和缓存

Production 在设置中导入 `tests/fixtures/saves/survival-v5.json`。其中装备仓库和医务室均已建造，火情和含辉尘蛾的战斗同时存在。对 Chromium 141.0.7390.37 与 Linux WebKit 26.0 使用 956×440、DPR 2；打开首页后固定业务时钟，再经正式设置导入。两者初始均为零张候选场景纹理。均衡画质解码三张共 1,611,776 B，省电画质共 402,944 B。派发 pagehide 后归零，pageshow 后恢复。切回 Classic 再次归零，切回 V2 按当前画质重新加载，全量 State 始终与导入存档相等。单设备三档画质只保留当前档，最大三张、3,626,496 B。此计数只覆盖显式 RGBA 画布。后台生命周期事件由测试派发，锁屏和系统驱逐留给 iPhone 人工验收。

Chromium 单独阻断蛾图集后，房间两张纹理共 890,880 B，场景按正式旧图集显示敌人。再阻断仓库面板缩略图，确认图片返回原正式地址且实际解码成功。连同导入、挂起、恢复和切换，这次测试的页面异常为零。单张坏图仅在生命周期重建后重试。禁用环境候选入口为 `?presentation=v2&disablePresentation=art`。

- [Chromium 读数](../evidence/presentation-v2/art/chromium.json) · [失败注入](../evidence/presentation-v2/art/chromium-failure.json) · [实拍](../evidence/presentation-v2/art/chromium-battle.png)
- [Linux WebKit 读数](../evidence/presentation-v2/art/webkit.json) · [首次恢复异常截图](../evidence/presentation-v2/art/webkit-first-frame-before-fix.png) · [修复后实拍](../evidence/presentation-v2/art/webkit-battle.png)

初次启动 WebKit 时，Playwright 的系统库检查未识别本环境私有 libGLESv2；下载包的 MiniBrowser 启动器还覆盖了 LD_LIBRARY_PATH。使用包含 WebKit 自身依赖及环境私有依赖的启动环境后继续验证。初次并行运行中一次冷启动超过 30 秒，后续在场景就绪后固定时钟，允许 90 秒加载。审看恢复截图发现敌人刚创建的第一帧可能停留在房间左上方。将房内固定站位移到构造时初始化后复测。机型、内存归属和复现条件以各份采样记录为准。

在仓库根目录构建并静态提供 Production 后可执行以下命令。WebKit 使用默认 Playwright 安装；自定义 MiniBrowser 启动器可用 WEBKIT_BINARY 指定。

```sh
node scripts/presentation-bench/environment-art.mjs chromium http://localhost:4173 /tmp/ridgepost-art
node scripts/presentation-bench/environment-art.mjs chromium http://localhost:4173 /tmp/ridgepost-art failure
node scripts/presentation-bench/environment-art.mjs webkit http://localhost:4173 /tmp/ridgepost-art
```

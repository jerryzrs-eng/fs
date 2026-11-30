# v0.3.0 移动端渲染画质验收

## 基线与测试包

岚谷前哨桌面人工签收基线为 `integration/v0.3.0-population` 的 `33f3071`。WorkBuddy 部署台账记录该集成版已上线，核查时 `main` 仍在 `7ba4889`，无 v0.3.0 Git 标签。对照组直接解压冻结 Production ZIP，SHA-256 为 `7360972088af6d8a2f69545670b45e02d65318684fd9dbaaf661a4bed75feef9`。候选包使用 `abc88c8` 的运行时代码。[部署记录](https://github.com/jerryzrs-eng/fs/blob/77873a4/docs/DEPLOYMENTS.md) · [冻结签收](../tasks/WORKBUDDY_V030_FINAL.md)

| 候选包 | ZIP 条目数 | SHA-256 |
| --- | ---: | --- |
| [Production](../../delivery/ridgepost-v0.3.0-render-quality-production.zip) | 64 | `dd4e047b439e4d97892b88a0d7ac0f67d2904e7ec1dba9da1fbeeb933b53aab1` |
| [QA](../../delivery/ridgepost-v0.3.0-render-quality-qa.zip) | 67 | `e0ff0db5291e9889bb71d814a140c3d3cf469a57caf851c6c36542758746a3f6` |

两个 ZIP 的路径集合及每个文件的字节均已和对应构建目录核对。在测试 HTTPS 来源分别解压到 `/production/` 和 `/qa/` 即可打开。用独立测试来源可以保留现网设备存档，QA 内可用测试台准备场景。

## 为何 HUD 清晰而剖面模糊

在 Linux Chromium 156 的 DPR 3 触屏环境中，956×440 的页面为 HUD 和底栏预留空间后，Phaser 的可玩区域为 **956×330 CSS px**。冻结包把 480×232 的房间绘到一张 956×330 的 RenderTexture，再按 1∶1 复制到 956×330 的主画布。居民直接绘到同一主画布，每帧只有 48×81 个源像素。浏览器最后将整张场景图合成到物理屏幕。缩小到 0.5734 倍时，宽 240 的发电站仅分到约 138 个横向样本，HUD 的字形则直接在设备分辨率下排印。

优化后高清档把相同房间绘到约 413 个横向样本。主画布和静态缓存均按设备目标分辨率分配，静态缓存仍以 1∶1 复制。两个世界容器保留同一连续镜头缩放，外层在绘制时把逻辑坐标换成 backing pixels。原有抗锯齿、线性纹理插值和浮点位置继续工作。竖屏锁定时，实测应用的二维变换矩阵为 `matrix(0, 1, -1, 0, 0, 0)`，主画布的屏幕包围盒交换宽高，旋转轴的长度都为 1。[原始绘制尺寸及镜头](before-956-440-small.json) · [高清档绘制记录](after-956-440-small.json) · [锁竖屏记录](after-440-956-small.json)

| 页面视口（CSS px） | 逻辑场景（CSS px） | 基线 / 省电 1× | 均衡 2× | 高清 3× |
| --- | --- | --- | --- | --- |
| 956×440 | 956×330 | 956×330 | 1912×660 | 2868×990 |
| 740×360 | 740×250 | 740×250 | 1480×500 | 2220×750 |
| 440×956 锁竖屏 | 956×330 | 956×330 | 1912×660 | 2868×990 |

表中尺寸适用于设备 DPR 3。设置 → 渲染画质默认选中均衡，每一轴按 CSS 尺寸乘以 `min(档位, devicePixelRatio)` 后向下取整。切档直接调整现有画布和下一次静态合成，保留当前视角、手势识别器、动画与控制器。偏好使用本来源的 localStorage，键为 `ridgepost.quality`。同源 QA 与 Production 共享画质偏好，保有独立的经营数据库。

房间、居民、设备和文字沿用原稿。DPR 3 设备上，普通房间栅格为 720×348，居民图集为 384×3402，每帧 96×162，脚底锚点及 32×54 的逻辑人物尺寸保留。按设备能力一次生成并共用一套图集，切档只改变渲染目标，可以避免重新解码和图集重复驻留。不可变纹理使用普通 Phaser Texture，省去可编辑 CanvasTexture 的整幅 ImageData 副本。2×/3× 表面占用的像素数分别是 1× 的 4 倍和 9 倍。镜头在极大放大时仍能达到源纹理的采样上限。

## 画质原图

使用同一初始存档、时钟、动画关闭、视口 956×440、设备 DPR 3，在系统 Chromium 156.0.8078.79 抓取 2868×1320 原始 PNG。两次拍摄逐项比对了镜头、房间坐标、居民坐标及帧名。局部图经逐像素验证与整图中对应矩形一致。

| 游戏缩放 | 冻结版原图 | 高清档原图 | 冻结版局部 | 高清档局部 |
| --- | --- | --- | --- | --- |
| 0.5734× | [缩小前](before-956-440-small.png) | [缩小后](after-956-440-small.png) | [发电站和居民](before-956-440-small-detail.png) | [发电站和居民](after-956-440-small-detail.png) |
| 1.2703× | [放大前](before-956-440-large.png) | [放大后](after-956-440-large.png) | [发电站和居民](before-956-440-large-detail.png) | [发电站和居民](after-956-440-large-detail.png) |

左侧为冻结版，右侧为高清档。两侧都是从原图坐标 (711, 552) 开始的 414×201 像素。

![相同缩小镜头下的发电站、工人、风机和产量文字对照](generator-comparison.png)

## 性能与内存

使用两个 CPU 核配额的 Linux 云机，设备 DPR 固定为 3。每个视口和档位都启动新的浏览器进程，导入相同的 8 人、8 个房间、2 层存档。保持发电、净水、力量训练和餐厅火灾，将一名居民跨层调岗。冻结经营时钟以便复现火情，Phaser 动画与电梯按真实时间行进。缩小和放大各测一轮。

下表单位为毫秒，每格依次为 P50 / P95。计时点是主画布每帧复制静态缓存的实际 drawImage 调用。每组采集至少 90 个相邻帧间隔，按最近秩计算。测试页开启场景诊断，主表各组按顺序运行。

| 引擎 | 视口 | 游戏缩放 | 冻结包 1× | 省电 | 均衡 | 高清 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Chromium | 956×440 | 0.700 | 16.7 / 17.7 | 16.7 / 17.4 | 16.7 / 18.1 | 16.7 / 18.1 |
| Chromium | 956×440 | 1.041 | 16.7 / 17.5 | 16.7 / 17.1 | 16.7 / 17.3 | 16.7 / 18.8 |
| Chromium | 740×360 | 0.530 | 16.7 / 17.2 | 16.7 / 17.3 | 16.7 / 17.5 | 16.7 / 23.8 |
| Chromium | 740×360 | 0.789 | 16.7 / 17.1 | 16.7 / 19.5 | 16.7 / 17.9 | 16.7 / 18.2 |
| Chromium | 440×956 | 0.700 | 16.7 / 17.4 | 16.7 / 17.6 | 16.7 / 17.5 | 16.7 / 17.3 |
| Chromium | 440×956 | 1.041 | 16.7 / 17.4 | 16.7 / 17.7 | 16.7 / 17 | 16.7 / 17.5 |
| WebKit | 956×440 | 0.700 | 81 / 167 | 85 / 146 | 118 / 698 | 105 / 176 |
| WebKit | 956×440 | 1.041 | 74 / 98 | 97 / 126 | 125 / 194 | 112 / 169 |
| WebKit | 740×360 | 0.530 | 47 / 66 | 48 / 85 | 59 / 81 | 69 / 92 |
| WebKit | 740×360 | 0.789 | 46 / 69 | 42 / 82 | 56 / 76 | 69 / 94 |
| WebKit | 440×956 | 0.700 | 99 / 130 | 75 / 99 | 149 / 231 | 101 / 141 |
| WebKit | 440×956 | 1.041 | 100 / 134 | 76 / 108 | 86 / 160 | 105 / 193 |

所有 Chromium 组的中位帧间隔均为 16.7 ms。Linux WebKit 的耗时随镜头和视口明显波动，在 956×440 缩小场景首次测得均衡 P95 为 698 ms。用相同条件重新启动浏览器两次，均衡 P50 / P95 分别为 85 / 123 和 115 / 150 ms。首轮长尾保留在主表，实际手机端的持续帧率需要单独测量。原始帧间隔、实际像素和观测到的动画状态均保存在各组 JSON 中。[Chromium 基线](chromium-baseline.json) · [Chromium 三档](chromium-tiers.json) · [WebKit 基线](webkit-baseline.json) · [WebKit 三档](webkit-tiers.json) · [均衡复测 2](webkit-balanced-repeat-2.json) · [均衡复测 3](webkit-balanced-repeat-3.json)

在 956×330 的逻辑场景中，按每像素 RGBA 4 字节计算，主画布与静态缓存两张表面的理论合计为 2.4 / 9.6 / 21.7 MiB。下表是 956×440 缩小场景实际采样结束时的浏览器进程树 PSS，单位为 MiB，包含浏览器、页面、美术、合成与共享内存的比例份额。

| 引擎 | 冻结包 | 省电 | 均衡 | 高清 |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 373 | 402 | 424 | 460 |
| WebKit | 660 | 761 | 795 | 870 |

两个引擎各保持同一页面超过 10 分钟，每分钟切档并反向跨层派岗。每个引擎完成 11 次取样，8 名居民、8 个房间和火情持续存在，均未报告页面错误或崩溃。Chromium 的后 3 次高清样本均为 480 MiB。WebKit 第一次和最后一次省电样本从 824 增至 947 MiB，结束时内存仍偏高。本轮不足以确认长期内存已稳定。长跑期间两个引擎有并行负载，性能比较使用上面的串行样本。iOS 上的进程内存、温升和前后台回收待实机复验。[Chromium 连续记录](chromium-soak.json) · [WebKit 连续记录](webkit-soak.json)

## 功能验证与实机交接

解压包在同一来源的两个子目录完成在线缓存后，关闭页面和 HTTP 服务器，用全新页面离线冷启动。在 Chromium 141 和 Linux WebKit 26 上，QA 仍是 4789 建设券，Production 仍是 460，完整 State 与断网前一致。两个离线入口均绘出 2220×750 高清画布。[离线实测](offline.json)

Linux CI 完成 133 个单元测试、4 个 QA 控制台测试，以及桌面 Chromium、移动 Chromium、移动 WebKit 的 122 个浏览器用例，13 项按平台条件跳过。Windows Chromium 通过 36 项，9 项按平台跳过。包括三档切换、设备 DPR 1/2/3、同一画布与镜头保留、逐字段存档比较、原生布局与旋转布局的轻点/长按拖动、Chromium 双触点缩放、房间像素取样、动画三模式与场景同步、六层 32 人及离线恢复。Linux 云机一次额外的本地并行运行与长跑同时进行，出现两个超时及一项帧间隔阈值失败，后续全套验收使用上述串行 CI 结果。[已通过的 Linux / Windows 检查](https://github.com/jerryzrs-eng/fs/actions/runs/46340529434)

iPhone 16 Pro Max 的移动 Safari 和主屏幕独立模式需由人工签收。建议先在 956×440 总览连续缩小两次，在三档之间切换并对照上面的发电站和居民，再锁定竖屏复查采集、长按跨层调人和双指缩放。机身温升、持续流畅度、内存压力下切后台恢复以及 Safari 工具栏伸缩应记录在实机验收结果中。

## 复现

1. 执行 `npm ci`、`npm test`、`npm run build`、`npm run build:test-console`，安装 Playwright Chromium 与 WebKit。
2. 用 `python scripts/package.py --variant production --label render-quality` 和 `python scripts/package.py --variant qa --label render-quality` 打包。
3. 在两个本地静态来源提供冻结 Production 包与候选 Production 包。依次运行 `node scripts/render-quality-capture.mjs BASE_URL before OUT` 与 `node scripts/render-quality-capture.mjs CANDIDATE_URL after OUT`。可用 `CHROMIUM_BIN` 指定系统 Chromium。
4. 运行 `node scripts/render-quality-bench.mjs URL OUT EXPERIMENT ENGINE`。对冻结包使用 `baseline`，对候选包使用 `tiers` 或 `soak`。引擎取 `chromium` 或 `webkit`。比较帧间隔时让两组按顺序独占主机。Linux 测量浏览器进程树 PSS。
5. 运行 `npm run test:e2e -- --workers=1` 及 `npx playwright test --config playwright.console.config.ts`。新增画质回归从正常设置入口验证切档。

# 岚谷前哨 · 人物装配室

独立实验目录，基于 v0.3.1 集成提交 `4a5f20f6339ca25584d47c4d4e3744cb8c68a35e`。成年角色由共享的矢量部件和关键姿势组合，新增衣物或武器只增加部件与持握元数据。实验压力台在 Phaser 3.90 的 Canvas renderer 上运行。

## 本地启动

在解压后的 `character-renderer/` 目录执行下列命令，然后打开 <http://127.0.0.1:3127/>。ZIP 包含实验所需的脚本、图集和 Phaser，可断开外网运行。ES 模块和资源索引通过本地 HTTP 读取。

```sh
python -m http.server 3127 --bind 127.0.0.1
```

| 入口 | 验收方式 |
|---|---|
| [人物装配室](index.html) | 选预设、肤色、头发、服装、防护层和武器，逐帧检查两种方案或两档源纹理；JSON 文件或文本都可还原外观。 |
| [人群压力台](stress.html) | 在四层十六间房中选择 8/16/32/64/96 人，比较相同与不同外观、变更风暴、静止帧和镜头外裁剪。点击测量可查看分位数。 |
| [资源校验](validate.html) | 检查裁片、透明像素、主副握点、动作映射、越界、非法帧以及两类特殊体型。 |
| [连续动作录像](evidence/actions.mp4) | 约 12 秒、960×420，展示日常、生产、训练、四类持械和反馈收势。 |
| [对照及移动性能报告](PERFORMANCE.md) | 双引擎完整矩阵、三分钟压力测试、冷启动、内存实测和方案选择。 |
| [动作契约与正式接入任务书](INTEGRATION.md) | 格式版本、原点、握点、图层顺序、回退、装备归属和接线顺序。 |

## 基线审查

正式场景在 `src/scenes/world.ts` 的 `preload/create` 加载六张 128×1134 的 SVG。每张含 4 列、21 行，每格 32×54。它按设备选择 2× 或 3× 栅格源，用普通 Canvas 表面建立不可变 Phaser texture，再去除原矢量纹理。画质设置另控制主画布与静态背景渲染目标。居民位于动态前景，底部中心定位，镜头外可隐藏；静态房间只在背景变脏时重画。表现时钟在后台暂停、尊重减弱动效，基线模型同步与逐帧动画各有频率。

基线含待机、行走、通用工作、配对、七维训练、餐厅、净水、守卫、灭火、孕期专用行、儿童专用行、混合避险行。具体帧序和 FPS 见 `src/scenes/chamber.ts` 的 `ANIM_SPECS`。正式持械叠层是 48×54，底部中心与居民对齐；有待机、行走和收起帧。查到的基线素材未提供医疗室、成人倒地、各类出招或完整转身图集。

PR #24 的 30 把武器共用源稿握点 (22,23)，每把已有库存图及待机/行走/收起表。30 套服装的原穿戴层只有待机和移动。12 套新增外观原有 6 行，分别对应两行成品、两行基础、两行前景；实际动作仍为两种。本实验提取其衣片、武器本体、身份头饰，重新绑定共享动作。六套基线外观分别提供头发、五官和调色输入，保留原风格的大头比例、描边和有限色阶。儿童及孕期直接调用已验收的专用帧。

## 工程与复现

- [可编辑原稿](source/plates.json) 保存提取后的逐件路径；[部件生成器](source/build_parts.py) 加入原创手臂、手部、下装、鞋靴、工具、防护和特效，打成一张有透明间隔的共享图集。当前为 162 个非空裁片。单次输出 `assets/parts.svg` 和 `catalog.json` 即覆盖 18 个成年预设、30 套衣物、30 件武器。
- [动作源](actions.js) 定义 25 种成人动作，每种四个关键姿势。[绘制模块](renderer.js) 实现关节目标、局部动作和缓存。原版基准的六张图集以及四种房间图来自 v0.3.1。PR #24 的取材提交为 `746c930c0bed81fa934959a69d669e82e10c2a85`，取材映射见 [导入脚本](source/import_sources.py)。
- Phaser 来自项目锁定的 npm 包，分发文件在 `vendor/`，附 MIT 许可。ZIP 运行时无需 npm。系统字体沿用浏览器设置。
- [编辑器截图](evidence/editor.png) · [动作截图](evidence/actions.png) · [96 人截图](evidence/crowd.png)

重建图集仅需 Python 标准库。在仓库中用锁文件安装开发依赖后，可运行 Playwright 测试。启动上文的本地服务，在另一个终端从此目录执行以下命令。若使用预配置的 Linux WebKit，可通过 `WEBKIT_BINARY` 指定 Playwright 兼容启动器。

```sh
python source/build_parts.py
node tests/validate.mjs
node tests/pixels.mjs
node tests/interfaces.mjs
node tests/bench.mjs
node tests/matched.mjs
node tests/evidence.mjs
python source/package.py /tmp/ridgepost-character-renderer.zip
```

`tests/bench.mjs` 包含两个各三分钟的长跑。采集 Linux 进程内存时在另一终端运行 `python tests/memory.py <bench.mjs进程号>`。录像脚本使用本机 FFmpeg。重新取材才需要包含上述两个 Git 提交的检出、v0.3.1 的源码和锁定的 Phaser 包；普通离线重建从包内的可编辑原稿开始。

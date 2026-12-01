# 岚谷前哨 · 场景观测站

在 12 层、588 个已占网格上观察 96 名居民、设备、火情和交战。实验室提供实时指标、可拖动和缩放的剖面、逐步施工及逐帧数据导出。真实 v0.3.1 构建和模拟实验室可在离线包中分别运行。

## 本地启动

解压后进入 `scene-renderer`，运行以下命令。只需 Python 3 与支持 ES 模块的浏览器。

```sh
python3 serve.py
```

打开 [场景实验室](http://127.0.0.1:8186/)。[原版 A](http://127.0.0.1:8187/?qa=1) 使用独立的回环端口及独立浏览器存储。可在原版设置页导入 `tests/small-save.json` 或 `tests/max-save.json`。自动基准固定测试时钟，避免现实日期改变导入后的场景。若端口已占用，可指定 `--port` 与 `--baseline-port`。

在实验台选择规模、楼层、人口与负载。小屏可点击“设置”。“全景”适合查看所有楼层，“单步施工”会将镜头移至变更处。“导出原始数据”下载最近 360 个绘制帧、字段顺序、镜头与实验设置。动画选项控制装饰与姿态，路径位置及模拟快照继续更新。竖屏会旋转成横向剖面，测量记录中仍保留物理视口尺寸。

- [原版架构审查与失效契约](ARCHITECTURE.md)
- [双引擎实测、异常和移动端预算](PERFORMANCE.md)
- [分阶段正式接入任务书及 iPhone 验收](INTEGRATION.md)
- [全景原图](evidence/overview.png) · [中景原图](evidence/middle.png) · [近景原图](evidence/near.png) · [96 人连续录像](evidence/mixed-96.webm)
- [逐帧数据](results/) · [测试主机](results/environment.json) · [逐文件来源](sources.json)

## 如何选择对照

|入口|绘制内容|
|---|---|
|原版 A，独立端口|从稳定提交构建的完整 Phaser 游戏。设置、渲染、存档导入与原版 QA 入口均可使用。|
|实验台 A′|复现视口尺寸的静态底图及其相机失效策略，使用与 B/C/D 相同的候选人物、事故和交互提示。|
|实验台 B|每个房间实例一张静态表面，镜头移动复用。|
|实验台 C|每层每四格一块静态表面，跨块房间按块边界裁入。|
|实验台 D|在分块基础上加入行索引、居民路径包围盒、三级 LOD、每帧生成配额和可切换的自适应预算。|

实验室独立生成表现快照。五个原始布局全部由稳定版建造、拆除、升级、合并及编解码检查生成。模拟施工与战斗只改变实验状态。任意人口与楼层截取的组合可超过该截面床位，适合做纯绘制压测。

## 复现

在稳定仓库根目录安装锁定依赖。普通离线浏览无需 Node、Git 或外网。浏览器自动化依赖 Playwright 1.56.1 及对应的 Chromium / Linux WebKit。`WEBKIT_BINARY` 可指向兼容的 WebKit 启动器。生成脚本所用的三个 Git 对象见来源清单。

```sh
npm ci
npm test
npm run build
node candidates/scene-renderer/tests/fixtures.mjs
node candidates/scene-renderer/tests/topology.mjs
cd candidates/scene-renderer
python3 tests/pack_baseline.py ../../dist
python3 tests/provenance.py
node tests/checks.mjs
python3 serve.py --port 3131 --baseline-port 3130
```

保留服务，在另一终端从候选目录依次执行。正式版实验和候选实验应串行运行，并使用空闲主机。默认每个引擎的长跑持续至少 180 秒。调整 `SOAK_SECONDS` 会更改可比较的观测窗口。

```sh
node tests/official.mjs http://127.0.0.1:3130
node tests/bench.mjs
node tests/density.mjs
node tests/memory-probe.mjs
node tests/functional.mjs
node tests/evidence.mjs
python3 tests/report.py
node tests/offline.mjs
python3 package.py /tmp/ridgepost-scene-renderer.zip
cd /tmp && sha256sum -c ridgepost-scene-renderer.zip.sha256
```

`tests/bench.mjs chromium` 可单测一个引擎。`results/*.json.gz` 为 UTF-8 JSON 的 gzip 压缩，`columns` 对应每条 `rows` 的下标。每次运行写回相应引擎的数据。保留交付样本时请在独立副本复现。实验室无远程字体、CDN、部署脚本或预缓存注册。独立原版包保留稳定发行的 73 个原始文件及其授权声明。

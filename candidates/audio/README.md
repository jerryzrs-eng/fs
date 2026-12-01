# 岚谷前哨 · 音频实验室

从 v0.3.1 集成提交 `4a5f20f6339ca25584d47c4d4e3744cb8c68a35e` 独立开发。59 个候选音频事件对应 82 个可直接播放的音频文件。环境机械声、近身动作、经营提示与配乐均由本目录的声部和乐谱合成。

## 试听

解压测试包，在包含本 README 的目录执行以下命令。浏览器打开 <http://127.0.0.1:3000/index.html>，选择一条声音并点「试听」。运行包已包含编译后的 JavaScript 和音频。

```sh
python -m http.server 3000 --bind 127.0.0.1
```

- [音频实验室](index.html) 可以逐版本试听、看峰值包络、调节四路分类及总音量。用「多房间」搭配镜头滑杆听衰减。「并发压力」用同一设备样本填充通道，再插入高优先级警报。状态栏显示实例、节点、解码缓存、节流和抢占计数。
- [值班演示](demo.html) 约 36 秒。0 秒启动设施，6 秒电梯换班，12 秒起火，14 秒开始扑救，19 秒进入交战并切换配乐，28 秒胜利、回到日常音乐。可以跳段、暂停和移动镜头。模拟时钟独立运行，音频不可用时也可以观看。
- 在实验室点「准备离线试听」可保存实验室、演示与声音。首次成功保存需要在可信 HTTPS 或本机 localhost 下访问。独立测试包在本机提供 HTTP 服务时，直接读取本机文件也可完成全程试听。

## 声音设计与来源

低频风井与温和的往复机械脉冲勾勒地下空间，水滴、搪瓷、织物和软底靴提供近景。UI 使用短促木键，建设券用泛音较亮的金属敲击，人物里程碑用较长的簧片与钟声回应。战斗分为动作前导、接触瞬态与短尾音；手铳突出单次脉冲，步枪使用成对短脉冲，重型投射器先起振、再落入低频。三种近战分别使用擦刃、钝击与木杖的双接触声。不同版本通过确定性种子改变材质扰动和时值。

| 配乐 | 场景 | 编排 | 循环长度 |
|---|---|---|---:|
| 换班铃下 | 日常 | 92 BPM，四拍，木键切分与温暖低音 | 41.74 s |
| 闸口红灯 | 战斗 | 116 BPM，四拍，短音脉冲与错位鼓点 | 33.10 s |
| 盐路里程碑 | 探索 | 78 BPM，五拍，气声主句与稀疏脚鼓 | 61.54 s |
| 夜班留灯 | 地下夜班 | 62 BPM，三拍，长衰减钟音与缓起和声 | 46.45 s |

音频作者为本项目本轮 Codex 开发者。全部波形由数学振荡、滤波噪声、包络和自编音序产生，外部录音、采样包、SoundFont 及第三方旋律用量为零。NumPy、SciPy 与 FFmpeg 仅用于生成和测试，ZIP 中只分发工程文本与生成结果。演示的机房、净水间、餐厅、电梯、居民、火焰、徽记与应用图标来自本仓 v0.3.1；瓦脊獾来自本项目 PR #24 的 `746c930`。这些图像沿用项目原有权利，本次仅复制演示所需文件。

## 工程与再生成

| 入口 | 用途 |
|---|---|
| [synth.py](source/synth.py) | 采样率、噪声、共鸣、包络、混音、编码与指标 |
| [foley.py](source/foley.py) | 设施、环境、武器、受击等材质、声部、时序 |
| [score.py](source/score.py) | 四首乐曲的和声根音、节拍、旋律问答、配器，以及提示音音序 |
| [catalog.json](catalog.json) | 完整的事件、变体、音轨、优先级、冷却、时长、字节、峰值、RMS、波形 |
| [manager.ts](manager.ts) | 无游戏依赖的 TypeScript 混音与资源管理器 |
| [接口与接入指南](INTEGRATION.md) | 播放契约、监听位置、失败处理和集成边界 |
| [兼容性与质量报告](QA.md) | 浏览器实测、格式、负载、预算、iPhone 验收步骤 |

在仓库根目录用 `npm ci` 安装锁定的 TypeScript 与 Playwright。以下命令在 `candidates/audio` 内执行。生成器使用 Python 3、NumPy、SciPy 与 FFmpeg，预览时只需要静态服务器。

```sh
python -B source/generate.py
../../node_modules/.bin/tsc manager.ts --strict --skipLibCheck --target ES2020 --module ES2020 --outDir runtime
python source/offline.py
python -B tests/measure.py
node tests/verify.mjs
node tests/codecs.mjs
python source/package.py /tmp/ridgepost-audio.zip
```

浏览器测试使用项目锁定的 Playwright Chromium 和 WebKit。可用 `WEBKIT_BINARY` 指向配好运行库的 Playwright WebKit 启动器。离线版本号来自页面、运行时代码、美术和音频内容；编辑后重新运行 `source/offline.py`。

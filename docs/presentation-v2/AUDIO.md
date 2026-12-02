# Production 入口音频接入与验收

## 资源与时序

引自 [PR #26 固定源稿](https://github.com/jerryzrs-eng/fs/tree/71eeaa7c2cf745bbb8e369b613957369ff5b57a4/candidates/audio)。`public/assets/audio/<文件名>` 对应该提交的 `candidates/audio/assets/<同名文件>`，44 个文件逐字节核对通过，共 3,134,972 字节。配方位于同一提交的 `source/score.py`、`foley.py`、`synth.py` 与 `generate.py`。36 个接入事件的目录保留格式、变体、优先级、节流及实际时长。删去了实验室波形预览字段、探索音乐和未开放内容。音频随 Production 离线清单保存压缩文件，首次手势解锁后按需解码。

- 房间建造、升级、拆除、收取、招募、接生、训练领取、订领、穿脱、转移、治疗、复活由成功提交的动作触发。医疗包收取使用经营收取音，医疗室有单独环境音。跨楼层调派以提交的起讫楼层触发电梯起动，同层调派触发脚步。触点点击音只表达输入反馈。
- 已供电且可见的设施按距视口中心的距离选择最多两个环境声源。镜头更新修改现有声源的增益。火灾与入侵开始、解除和成年从前后两次已落盘的快照读取。经营动作中加速失火使用火警音。
- 真实战斗回合可选输出每次命中的双方 ID。输出属于当前待写入事务；事务失败时整批丢弃。每个成功事务只交付一次，攻击与命中在声音总线中节流。战斗音乐按当前入侵集合切换，最后一场入侵结束时恢复日常音乐。动画和 Phaser 更新频率不参与声音判定。
- 导入、重开和离线恢复建立静默游标。切换表现层或静音时，关闭旧 AudioContext 并取消在途请求。前后台转换保留设备混音偏好。`?presentation=v2&disablePresentation=audio` 可单独回退音频；Classic 保留基线声音行为。
- PR #26 管理器增加设备解锁、解码计时和事件计数，后台释放解码缓存。上限为 12 个声部、4 个并发解码和 32 MiB 缓冲预留。生产适配器隔离了生命周期切换前后的异步请求。持续声源首次恢复失败时使用一个音频定时器，每次重新进入运行态最多尝试三次；业务时钟停住时也可以恢复。

## 实测

`tests/browser/presentation-audio.spec.ts` 从 Production 入口启动同一冻结时刻的新游戏，经设置、招募、导入和模式切换操作。IndexedDB 写入失败后招募成功音计数为零，恢复写入后一次成功。导入一份带入侵的 schema 5 存档时直接进入战斗音乐，历史警报和招募没有重播。关闭动画后推进真实模型一个战斗回合，居民攻击、敌人受击、入侵解除反馈各一次。模拟 pagehide/pageshow 过程中应用缓存清零，回到前台后恢复日常音乐。另一个独立用例移除 AudioContext，招募仍能提交。

专项通过 HTTP 提供 Production 模式的编译产物，以 Date.now 固定模型时钟，保留浏览器的原生音频时钟与 performance.now。离线安装与冷启动使用独立的完整 Production 离线包回归。

首次 Chromium 实验暴露了恢复事务与同 URL 解码竞争。上下文已显示 running，声部为零。修复后，将唤醒快照对齐与替换整个场景分开处理，延迟请求按场景代次失效。[失败原始结果](../evidence/presentation-v2/audio/resume-pre-fix.json)

Linux WebKit 在初始导航阶段报告已有临时用户激活。GitHub Actions 在 3d44ae2 的四个失败任务中都记录了首次手势前预期 locked、实际 running，涉及 Chromium 与 WebKit。cc0ba08 修正了启动路径，仅在后续用户切换表现层或解除静音时继承当前手势。使用 Production 构建重测，三个 Linux 项目的两项专项全部通过。[CI 原始日志](https://github.com/jerryzrs-eng/fs/actions/runs/46813106910) · [WebKit 首次解锁异常计数](../evidence/presentation-v2/audio/webkit-startup-pre-fix.json)

| Linux 浏览器 | Production 专项 | 初始化混音图 | 首次取样累计解码 | 恢复后的音乐 |
| --- | --- | ---: | ---: | --- |
| Chromium 141.0.7390.37，桌面 1440 × 900 | 2/2 通过 | 182 ms | 1,196 ms / 4 次 | music.daily |
| Chromium 141.0.7390.37，横屏 956 × 440，DPR 3 | 2/2 通过 | 960 ms | 747 ms / 4 次 | music.daily |
| WebKit 26.0，横屏 956 × 440，DPR 3 | 2/2 通过 | 456 ms | 4,614 ms / 4 次 | music.daily |

每项为共享 Linux 云机上的一次端到端样本，采样期间有其他浏览器并行运行。解码耗时是各任务耗时之和，可含重叠。胜利时 Chromium 和 WebKit 记录的已解码缓存分别为 15,613,256 和 15,613,228 字节，挂起和切回 Classic 后三组均为零。[桌面原始计数](../evidence/presentation-v2/audio/desktop-chromium.json) · [横屏原始计数](../evidence/presentation-v2/audio/landscape-chromium.json) · [WebKit 原始计数](../evidence/presentation-v2/audio/landscape-webkit.json)

iPhone Safari 与独立主屏幕实例需分别人工检查首次点按、锁屏恢复、来电、Siri、蓝牙路由变化、循环接缝、混音平衡和耗电。Linux 自动化派发生命周期事件仅覆盖浏览器路径。

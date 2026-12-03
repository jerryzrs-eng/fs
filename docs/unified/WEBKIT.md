# WebKit 房间标牌与移动镜头

#32 最后一轮使用 96 人、740×360、DPR 3 的快速镜头。V2 绘制间隔 P95 在 Linux Chromium、Windows Chromium、Linux WebKit 分别为 33.4、33.4、134 毫秒。Linux WebKit 15 分钟长跑 P95 为 86 毫秒，96.30% 超过 50 毫秒；切回 Classic 后候选缓存归零，进程树 PSS 为 1108 MiB。[#32 最终五份原始采样](https://github.com/jerryzrs-eng/fs/actions/runs/46912314972)

v0.3.3 的收取气泡首次可见时才分配 Canvas。纹理内存诊断按实际 backing 尺寸计算。一个额外实验让同样式、同文本的房间标牌复用纹理。在同一摄像机及缩放下，对 13 个可见房间标题逐像素比对，Chromium 和 WebKit 各自的开启/关闭两轮均一致。[逐引擎像素与 ABBA 原始记录](evidence/room-captions/)

|96 人、DPR 3、WebKit 移动窗口|可见纹理计数|普通基地 P95 ms|攻门场景 P95 ms|
|---|---:|---:|---:|
|A1 原有标牌|446|233|348|
|B1 共享标牌|178|573|384|
|B2 共享标牌|178|3611|325|
|A2 原有标牌|446|193|91|

以上为共享开发机的四个短窗口；B2 的长暂停按原值保留。纹理计数下降 268 个，移动 P95 没有稳定收益。因此统一包保留按需创建气泡，默认关闭共享标牌；复验可使用 `?presentation=v2&roomCaptions=on`。三平台正式数据另在隔离 runner 上从实际交付包采集。

v0.3.3 两种模式共用音频。静音、挂起或退出时释放相应音频资源；正常切回 Classic 时仍在播放的 PCM 单独计入 sharedAudioBytes。对照可观测视觉缓存 candidateCacheBytes、主画布、浏览器 heap 与进程 PSS 时，各自按原始指标解释。

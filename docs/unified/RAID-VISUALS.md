# 地表入口与外袭实录

两段录像均来自交付的 Production ZIP，设置显示 Build 9a08a64，入口 JS 的 SHA-256 为 `6083ff23721952874a442327b1371fcdc18f0983b77e772cb27f67df35c0236e`。

- **带原声的连续外袭。** 同一浏览器会话从正式 Canvas 与限幅器的输出分别取视频、音频轨，合为 VP8 + 双声道 48 kHz Opus。模型按真实经过时间推进。种子 1975 的正式前台调度产生两名敌人。录到日常音乐、预警、接近、攻门、破门、房内战斗、恢复、领取战果和恢复日常音乐。末次采样有 51 次播放、零失败，九次攻门撞击、一次破门。文件只重封装以便拖动进度，保留连续两轨。[带原声 WebM](evidence/raid/surface-raid-mix.webm) · [入口、存档及混音计数](evidence/raid/recorded-mix.json)
- **包含设置与操作界面的连续录像。** 956×440 Linux Chromium，片长 163.84 秒。保留建成三级入口、导入布局、完整预警与各层画面。此文件记录屏幕画面。模型时间线上，第 30 秒进入攻门，第 40 秒门体被突破，第 80 秒进入地下守卫所在房间，第 90 秒结算，第 91 秒活动外袭清空。录制用例最终断言门体正常、可见敌人归零、页面异常为零。[整页 WebM](evidence/raid/surface-raid.webm) · [逐次采样](evidence/raid/timeline.json)
- **同一视角对照。** 门后混凝土入口、坡道护栏和敌群前后层均在现有入口坐标的相机空间内绘制。Lv.1/2/3 各自显示正式 100/200/350 耐久。外袭测试另外覆盖关闭动画、更换表现、竖井中段和撤离清理。[一级](evidence/raid/surface-gate-lv1.png) · [二级](evidence/raid/surface-gate-lv2.png) · [三级](evidence/raid/surface-gate-lv3.png) · [门体受损](evidence/raid/gate-damage.png) · [跨层](evidence/raid/cross-floor.png) · [交战](evidence/raid/guards.png)

美术源稿用脚本生成入口与敌人图集。正式寻路与门体等级来自 schema 6，镜头缩放、视觉插值、音频播放和资源清理都不写入模型。[入口源稿](../../src/art/raid-entrance.py) · [角色源稿](../../src/art/raid-raider.py) · [渲染器](../../src/scenes/raid-presentation.ts)

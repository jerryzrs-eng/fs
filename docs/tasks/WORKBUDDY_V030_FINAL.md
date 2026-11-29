# WorkBuddy · v0.3.0 冻结版独立验收与预发布交接

## 功能冻结签收 · 2026-11-30

维护者已完成人工游玩验收，确认动画设置和场景同步正常，未发现其他问题。v0.3.0 功能范围正式冻结。[PR #20](https://github.com/jerryzrs-eng/fs/pull/20) 以双亲合并提交 `37582bbd12815c0d52051d537dedfb6dfed8bde2` 进入人口集成分支，合并内容与通过 Linux、Windows CI 的 PR 最终提交逐文件一致。[CI 记录](https://github.com/jerryzrs-eng/fs/actions/runs/46277832579)

Production 构建源码为 `e43d1e9c9406a1dc61586b7a279f1d8bed3f3716`，交付文件 SHA-256 为 `7360972088af6d8a2f69545670b45e02d65318684fd9dbaaf661a4bed75feef9`。WorkBuddy 接续独立验收；预发布部署另待授权。线上版本为 v0.2.0。[冻结包下载](https://github.com/jerryzrs-eng/fs/raw/37582bbd12815c0d52051d537dedfb6dfed8bde2/delivery/ridgepost-v0.3.0-final-production.zip)

人工已验收上轮 RC。最终源码为 `e43d1e9c9406a1dc61586b7a279f1d8bed3f3716`，本次只调整场景刷新和本机动画偏好。取用名称带 `-final-` 的包，文件摘要与 Windows 本地启动命令见[最终验收报告](../TEST_REPORT.md)。

## 独立试玩

1. 用新的浏览器配置分别打开 QA 和 Production。Windows 11 在“辅助功能 → 视觉效果”关闭系统动画后，从首页打开设置。首次进入应选中“开启”，发电、训练、行走和乘梯仍应有连续画面。
2. 选择“关闭”并刷新，在首页招募、派岗和建造。逐次核对人口、可点击的人物、实际楼层和房间。调动途中切到“关闭”，居民应抵达目的岗；重新开启后应由当前岗位继续播放。QA 触发火情并推进时间，火势、事故解除和训练完成应反映在画面及档案中。
3. 选择“跟随系统”，在操作系统切换动画设置，确认游戏无需重载即可响应。刷新再查已选项；再选“开启”，复查系统减少动画时仍然播放。记录 Windows 版本、浏览器版本、系统开关、游戏选项和复现步骤。
4. iPhone Safari 与主屏幕安装模式分别复验横屏、锁竖屏、切后台与离线重开。先在 QA 调整建设券，再在同源 Production 查看原值。Production 设置与首页应均无测试台入口。
5. 对照上一轮已验收的 RC 做存档迁移、导出再导入。动画偏好保存在当前浏览器来源的 localStorage，QA 与 Production 的经营存档继续分库。更换域名、端口或浏览器配置会获得独立的偏好。

## 预发布部署交接

收到预发布环境授权后，将两个 ZIP 原样解压至独立测试 HTTPS 来源下的两个目录（例如 /qa/ 和 /production/）。使用与线上 v0.2.0 不同的来源，以隔离 Production 的 IndexedDB。保留完整目录结构，按相对路径提供 index.html、manifest、sw.js 和所有 assets。HTML 和 sw.js 走可重新验证的缓存策略，JS、CSS、JSON 与 SVG 使用正确的 MIME 类型。

分别首次联网载入，确认各自的 Service Worker scope 与安装目录一致，缓存就绪后关闭页面、断网重开。记录预发布 URL、包摘要、源码 SHA、浏览器/设备、迁移与离线结果及遗留问题，再交维护者决定发布。当前交接范围止于候选文件和部署说明，线上仍运行 v0.2.0。

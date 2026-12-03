# 岚谷前哨 · v0.3.3 统一集成候选版

统一候选在同一份 schema 6 存档上提供 Classic 和 Presentation V2。首次进入使用 Classic，打开「设置 → 表现层 → 游戏表现」可切换。两种模式都有经营与战斗音频。历史人口达到 10 后，留意地表预警，调派守卫、治疗伤员，击退后到入口领取战果。[完整交付、录像及报告](docs/unified/DELIVERY.md) · [基线与规则来源](docs/unified/INTEGRATION.md) · [覆盖升级和设备验收](docs/unified/WORKBUDDY.md)

一款横屏游玩的单机地下避难所经营游戏。六名居民在山谷下面接手了发电站、餐厅和净水站。你可以拖动人手安排班次，手动收取资源，用建设券向两侧和深处扩建。停电会影响工房，加速可能引发需要调人处理的火情。游戏采用原创插画、简体中文界面和设备本地存档。

![岚谷前哨在手机横屏 WebKit 中的实际画面](docs/screenshots/landscape-webkit.png)

## 开始游玩

下载并解压 v0.3.3 [Production 游玩包](delivery/ridgepost-v0.3.3-production.zip)或带独立存档库的 [QA 测试包](delivery/ridgepost-v0.3.3-qa.zip)。QA 的测试控制台位于「设置 → 高级设置」。两个包分别解压到独立目录。在含 `index.html` 的目录运行下列命令，打开 [http://localhost:8300/](http://localhost:8300/)。Windows 可将 `python3` 换成 `py`。保持同一个端口即可继续本次本地进度。进入设置看到「离线资源已就绪」后，可停止服务并在同一浏览器重新打开该地址。

```sh
python3 -m http.server 8300 --bind 127.0.0.1
```

收到生物入侵警报后打开受灾房间，查看敌群生命，调入成年守卫或撤回伤员。居民在房内自动使用所持武器或徒手应战。历史人口达到 10 人后可建医疗室，安排高智力居民生产医疗包，领取后在居民档案进行治疗。阵亡居民可使用建设券复活。要从交战现场开始试玩，可运行 `node tests/fixtures/fresh-save.mjs survival-v5 > survival-now.json` 并在设置中导入。

历史在册人口达到 8 人后，可在「建造」中选择装备仓库。建成后从仓库订领武器或服装，点物品查看属性并选择成年居民。已穿戴的物品可以直接移交，满仓时也能办理。旧档中穿着工作手套的居民会保留手套和力量加成。要直接体验装备调配，可运行 `node tests/fixtures/fresh-save.mjs equipment-v4 > equipment-now.json`，通过测试来源的设置导入。

体验人口成长时，把两位可配对的成年人派到同一居住区并开始配对。保持前台有电、无火 60 秒后进入孕期，3 小时后有空床即可接生，儿童再过 3 小时成年。想直接体验待产、亲属和最后一床竞争，可从源码执行 `node tests/fixtures/fresh-save.mjs family-v3 > family-now.json`，在独立本地测试档通过设置导入。[验证与实机待测项](docs/TEST_REPORT.md)

**从源码运行。** 使用 Node.js 22 LTS 或 24 LTS 与 npm。测试 PR 时先检出对应开发分支。

```sh
npm ci
npm run dev
```

打开终端显示的本机地址。正式包使用 Phaser 3.90.0、TypeScript 5.8.3、Vite 6.4.6，依赖锁定在 `package-lock.json`。验证生产版本及离线启动时执行以下命令，打开 `http://localhost:4173/`。

```sh
npm run build
npm run preview
```

## 第一轮操作

1. 点击发电站的闪电气泡领取第一批电力和建设券。每间工房最多保留一批成品。
2. 长按居民，拖到有空位的房间。也可以点「居民」打开档案并选「调动或解除分配」。力量适合发电、敏捷适合供餐、感知适合净水。点击 HUD 中的物资可对照产能、消耗和储备线。
3. 点「建造」，选择设施，再点地层上的加号。同层同种同级的相邻工房会合并。要向下扩建，先在已有电梯下方建一节电梯。
4. 有空床时在名册点「招募」。点房间可管理人员、收取、升级或尝试加速。收到火警时点警报前往失火房间，调入居民支援。
5. 单指拖动空地平移，双指捏合或滚轮缩放。「总览」将已建基地收入视野。左上角三步引导可以关闭，在设置的操作手册中可重新开启。

## iPhone 安装与更新

1. 选择一个从手机可以访问的 HTTPS 地址，把 ZIP 的**内容**放在该地址对应目录。站点根目录或 `/fs/` 等带结尾斜杠的子目录均可。保留文件名和相对路径，JavaScript、SVG 和 manifest 需以对应文件类型返回。
2. 在 iPhone Safari 打开游戏，横屏后进入右上角设置，等待「离线资源已就绪」。
3. 从 Safari 的分享菜单选「添加到主屏幕」。出现选项时开启「作为网页 App 打开」。从新增图标联网启动一次，在设置确认缓存状态。再开启飞行模式，关闭并重开游戏，收取一次并检查库存。菜单位置随 iOS 版本而异。[Apple 安装说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios)
4. 更新时在**同一地址**替换完整构建，给 `sw.js` 和 `index.html` 使用重新验证缓存策略。联网打开一次，关闭该站点各窗口后再打开，新构建会接管缓存。跨设备、跨域名或切换到独立主屏幕实例时，可用设置中的 JSON 导出、导入转移进度。

触屏设备始终以横向布局进入游戏。若系统锁定竖屏，游戏会将画面顺时针旋转 90°，横握手机即可直接操作；系统切到横屏后自动恢复原生横向布局，保留当前面板。

### 两种静态部署方式

**GitHub Pages。** 仓库已准备手动发布工作流。合并后，在仓库 Settings → Pages 确认账号方案支持该私有仓库，并选 GitHub Actions 为来源。在 Actions 中手动运行 **Deploy iPhone test site**，打开部署任务输出的 HTTPS 链接。发布前选择适合个人使用的站点可见性。PR 的验证流程仅生成构建与测试产物。

**仅在自己的局域网试装。** 电脑与手机连同一网络，可用免费的 Caddy 提供受信任的本地 HTTPS。将 ZIP 解到 `dist/`，在它旁边新建 `Caddyfile`。把示例 IP 换成电脑的实际局域网地址。

```caddyfile
{
    auto_https disable_redirects
    skip_install_trust
}
https://192.168.1.20:8443 {
    tls internal
    root * ./dist
    header /sw.js Cache-Control "no-cache"
    header /index.html Cache-Control "no-cache"
    header /manifest.webmanifest Content-Type application/manifest+json
    file_server
}
```

在该目录执行 `caddy run --config Caddyfile`，允许同一局域网设备访问 8443 端口。运行 `caddy environ` 可查看 `caddy.AppDataDir`，把其下 `pki/authorities/local/root.crt` 公共根证书传到自己的 iPhone，安装描述文件后，到「设置 → 通用 → 关于本机 → 证书信任设置」启用信任。用 Safari 打开示例 HTTPS 地址并按上方步骤安装。该服务器只发送静态文件，设备完成缓存后可以离线游玩。

## 存档

建造、收取和调人等操作会先写入 IndexedDB，再显示成功反馈。前台每 15 秒自动保存，切换后台也建立检查点。设置里可手动保存、导出、导入或重新开始。导入与重开需要在面板里确认。主档损坏时尝试上一份有效备份，跨标签页写入冲突时可导出当前窗口或载入较新进度。清理网站数据会清除该实例的本地存档，长期记录可另存一份 JSON。离线消耗限于 180 秒，工作限于 4 小时，每房只保留一批。

## 验证与打包

```sh
npm test
npm run build
npx playwright install --with-deps chromium webkit
npm run test:e2e
```

Windows 可用 `npx playwright install chromium webkit` 安装浏览器。Playwright 会启动生产预览。设置环境变量 `SHELTER_SCREENSHOTS=1` 可重新采集截图，设置 `SHELTER_FRAME_SAMPLE=1` 会在六层场景采集帧回调。测试后的 `dist/` 即可部署，使用 Python 3 执行 `python scripts/package.py --variant production` 可重新生成 Production ZIP；QA 构建使用 `npm run build:test-console` 后执行 `python scripts/package.py --variant qa`。构建与游玩使用已提交的美术文件。Python 绘图脚本供编辑源稿时使用。

|进一步阅读|内容|
|---|---|
|[玩法设计](docs/GAME_DESIGN.md)|原作调研、建筑、七维属性、公式、事故与离线规则|
|[架构](docs/ARCHITECTURE.md)|模块接口、输入、生命周期、校验和迁移|
|[测试报告](docs/TEST_REPORT.md)|实际运行环境、结果、截图、设备覆盖范围|
|[路线图](docs/ROADMAP.md)|当前交付、已知限制与后续优先级|
|[更新记录](CHANGELOG.md)|版本变更|
|[多 Agent 开发入口](docs/MULTI_AGENT.md)|模块归属、接口、测试样本与三份独立任务书|
|[协作约定](AGENTS.md)|后续开发、分支及验收要求|

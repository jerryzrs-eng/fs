# v0.3.3 云端临时测试部署 · 独立验证记录

本目录记录 2026-12-10 对原临时测试链接的原址覆盖部署。当前线上仅用于维护者 iPhone 实机验收，**不是正式发布签核**。

## 交付身份

| 项目 | 值 |
|---|---|
| 访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 版本 / Build | v0.3.3 · QA / Build `a33e38a` |
| PR / 采证 | #38 / `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393` |
| 构建源码 | `a33e38aa661b3c7935d1f76b0c82053e23c4df48` |
| 打包提交 | `fb24448478185e31b5561c63f62c69e797c2ac4a` |
| Production ZIP SHA-256 | `137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d` |
| QA ZIP SHA-256 | `9d68c9d0990ca0f4f4d23d24e85e8107c63b7f7029bfe0b4f210d458d5dddbea` |
| 入口 bundle | `assets/index-Bm0XsEgE.js` |
| SW 缓存标识 | `ridgepost:<scope>:25b47116f1e0057c` |
| 存档 schema | 6（升级前为 5，旧包无法回读） |

部署目录沿用原发布目录，未新建站点；`.wbapp_*.genie` 与应用登记保持原样。旧静态资源保留，最后替换 `index.html` 与 `sw.js`。线上入口、JS/CSS、测试控制台脚本和 `sw.js` 的 SHA-256 均与原 ZIP 内容一致。部署前维护者已确认升级前存档已备份。

## 线上验证结果

`evidence/live-smoke.json` 为 Playwright 在公开链接上的实际运行结果；`scripts/live-deploy-smoke.mjs` 为可复现脚本（需 `playwright` 与 `?qa=1`）。

- 设置页底部：`岚谷前哨 | v0.3.3 · QA | Build a33e38a`。
- 全新浏览器配置默认 `classic`；`?presentation=v2` 或在设置中选择 Presentation V2 可切换。
- 一级设置页无测试控制台入口；`设置 → 高级设置 → 测试控制台` 可打开，19 类 QA 动作可用。
- 地表入口房间存在；测试控制台可触发外袭并生成敌人；三级门体配置为 100/200/350 耐久、2/4/6 驻守位，升级入口存在且控制台可设定门体耐久。
- 首次手势后音频上下文为 `running`（Chromium 实测）；Windows Playwright WebKit 不暴露 `AudioContext`，iPhone 原生音频需在真机验收。
- 日志页「智能领取」批次面板可用。
- 独立浏览器配置导入 schema 5 存档后，状态版本与导出信封均为 schema 6；无 console/pageerror。

## 96 人口测试存档

- 文件：`fixtures/large96-save.json`
- SHA-256：`794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997`
- 信封：schema 6、96 名居民；用于 iPhone 上的 96 人场景压力与音频/后台验收。

导入步骤（**会替换当前槽位，先导出原档**）：

1. 在原链接打开游戏，进入 `设置 → 本地存档 → 导出 JSON`，保存当前经营档。
2. 仍在该页点 `导入 JSON`，选择 `large96-save.json`，在确认页点 `确认导入`。
3. 导入后进入 `设置 → 高级设置 → 测试控制台`，可用「外部入侵」区的按钮触发外袭、推进阶段、设定门体耐久。
4. 验收结束后重新导入第 1 步导出的 JSON 恢复原经营档；或使用独立浏览器配置/主屏幕实例测试，避免与正常经营槽位混用。

## 回滚

- 同一包内切回 Classic：`设置 → 本地存档 → 游戏表现 → Classic`；也可用 `?disablePresentation=actors,scene,effects,art` 分项关闭，音频可用静音或 `disablePresentation=audio`。
- 回退整个安装：先导出当前 schema 6 进度，再按 `docs/unified/WORKBUDDY.md` 的 Worker 接管步骤还原 v0.3.2.1 QA 包（构建源码 `7ac2c4d7`，QA ZIP SHA-256 `fe09d7d931d224ccc39b749433fde02e7d6151844954a3fa0334d66d8f52b401`）。旧包只能读 schema 5；**返回 schema 5 必须使用升级前导出的存档**。
- 升级后如需回到 v0.3.3，用升级后导出的 schema 6 JSON 重新导入。

## 已知限制

- CI 22 项中 21 项通过；Linux WebKit V2 装备回放失败伴随 `WPEWebProcess SIGILL`，根因未定，不能归因于装备业务逻辑，也不能视为已消失。
- iPhone 真机的锁屏/前后台、系统音频中断、发热、电耗与持续帧率仍待维护者签署。

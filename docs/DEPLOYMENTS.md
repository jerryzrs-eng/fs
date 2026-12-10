# 部署记录 · DEPLOYMENTS

> 本文件由 WorkBuddy 维护，是「岚谷前哨」云端部署的唯一权威记录。任何 Agent 无需读取 WorkBuddy 历史聊天，即可从此文件确认当前线上版本、部署状态与可回滚来源。
>
> 每次完成云端预发布（staging）或正式部署（production）后，按时间倒序追加一条记录。登记顺序优先使用 GitHub Deployments API；若当前凭据不支持，则以本文件为准。**严禁在本文件或提交中写入 API Key、访问令牌等敏感凭据。**

## 当前线上状态

| 环境 | 线上版本 | 源码 Commit SHA | 存档 schema | 访问地址 |
|---|---|---|---|---|
| production（临时测试环境） | v0.3.3 WebKit 稳定性候选（QA 包） | `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393`（构建源码 `a33e38aa661b3c7935d1f76b0c82053e23c4df48`） | 6 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |

> 说明：v0.3.3（PR #38）已按原址覆盖临时测试链接，默认服务 QA 包（含测试台）。设置页显示 `v0.3.3 · QA / Build a33e38a`，QA 控制台位于设置 → 高级设置 → 测试控制台。本次仅用于维护者 iPhone 实机验收，**不代表正式发布签核**：CI 21/22 通过，Linux WPEWebProcess SIGILL 尚未定因。main 仍为 `9b8df34`，未合并 v0.3.x；v0.3.2.1 回滚包与升级前存档备份由维护者留存。

## 部署历史（倒序）

### v0.3.3 WebKit 稳定性候选（当前线上）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.3（State.version=6，信封 schema=6；Classic 默认 / Presentation V2 可选） |
| 部署环境 | production（临时测试环境；默认 QA 包，含测试控制台） |
| 源码 Commit SHA | 最终采证 `a5566ce5b84e0937e1c8e326aec9a2ef4fc92393`；实际构建源码 `a33e38aa661b3c7935d1f76b0c82053e23c4df48`；交付打包提交 `fb24448478185e31b5561c63f62c69e797c2ac4a` |
| 构建产物 SHA-256 | Production ZIP `137417781fa8eac4fbf29bffd2ece8a6fb174adc580bc48e0eb2a439520e9e0d`；QA ZIP `9d68c9d0990ca0f4f4d23d24e85e8107c63b7f7029bfe0b4f210d458d5dddbea`（两者均已本地下载校验 OK） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-12-10 16:22（GMT+8） |
| 部署状态 | live（覆盖 v0.3.2.1；仅临时测试/实机验收，非正式发布） |
| 验收结果 | 线上资源哈希与交付包逐字节一致：入口 `index-Bm0XsEgE.js`、SW `25b47116f1e0057c`；Playwright 冒烟通过：设置页 `v0.3.3 · QA / Build a33e38a`、默认 Classic、V2 可选、一级设置无控制台而高级设置含控制台、地表入口/外袭/三级门体配置/音频 running/智能领取入口、独立配置中 schema 5→6 迁移且导出信封 schema=6；无 console/pageerror。详见 `docs/reports/v033-deploy/` |
| 上一个可回滚版本 | v0.3.2.1 economy-recovery QA `c73fc6d`（schema 5，升级后同源代码不可逆；仅在有升级前导出备份时可回退，回滚包见 `docs/reports/v033-deploy/README.md`） |

### v0.3.2.1 · economy-recovery（已下线，被 v0.3.3 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.2.1 · 智能批领、紧急救援、版本标识及 QA 导航（State.version=5，信封 schema=5） |
| 部署环境 | production（临时测试环境；默认 QA 包） |
| 源码 Commit SHA | 最终交付 `c73fc6df148d1cf83972395ce46f4fd41259ee49`；构建源码 `7ac2c4d76e9a018673bc1ad80b4bfe062efe8102` |
| 构建产物 SHA-256 | Production ZIP `0ca888f5f586067899698872d68289164a80238bdbd5777ae7197e0a61f75167`；QA ZIP `fe09d7d931d224ccc39b749433fde02e7d6151844954a3fa0334d66d8f52b401` |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-12-02 20:06（GMT+8） |
| 部署状态 | live（当前线上；原 v0.3.2 survival 被覆盖） |
| 验收结果 | 独立核验通过：CI（run `46860099716`）verify + windows-chromium 均 success；冒烟通过 version=5、设置页显示 v0.3.2.1 + Build 7ac2c4d + QA 标识、一级设置页无控制台入口（已移至高级设置）、bundle `index-BOjlTNtV.js`、SW `95b98aad797f7ae0`、无 console/pageerror |
| 上一个可回滚版本 | v0.3.2 survival QA `cd093c6`（同 schema 5，可回滚；旧包已留存） |

### v0.3.2 · survival（已下线，被 v0.3.2.1 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.2 · 房内生物入侵、伤亡与医疗（package.json `0.3.2`，State.version=5，信封 schema=5） |
| 部署环境 | production（预发布版上线正式链接） |
| 源码 Commit SHA | 最终交付 `cd093c6b48e720bcaaee424a11986732387b10c8`；游戏构建源码 `5e42f6f0e65841e1fee6e222d0fe795ae10b8cb7` |
| 构建产物 SHA-256 | Production ZIP `03eee8a9921b16c5419fdbf7b7ce0ccc08c77f3f39f3a96159f0bfdef8efe7f6`（85 文件）；QA ZIP `3a3fa85cc461571bd66e12a964a8f5faeafd46eed837250718ca4dea0fb02f89`（88 文件） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-12-02 07:16（GMT+8） |
| 部署状态 | superseded（2026-12-02 已被 v0.3.2.1 覆盖下线） |
| 验收结果 | 独立核验通过：CI（run `46719583691`）绿；4→5 迁移经 `migrateV4`；战斗/医疗 58 项专项测试通过；无 QA 控制台 |
| 上一个可回滚版本 | v0.3.1 equipment `14b3462`（schema 4；schema 5 档无法被其读取） |

### v0.3.1 · equipment（已下线，被 v0.3.2 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.1 · 装备仓库与居民双槽调配（package.json `0.3.1`，State.version=4，信封 schema=4） |
| 部署环境 | production（预发布版上线正式链接） |
| 源码 Commit SHA | `14b3462044bc1dd1da7fd0c73089ed4c8097af96`（`feat/v0.3.1-equipment-codex`，基于 #22 `2df1164`） |
| 构建产物 SHA-256 | Production ZIP `b9528b0519672f792ac3cf58dd4853453584358a563ff30cd10f47f9a9a1c9fe`（73 文件） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-12-01 09:05（GMT+8） |
| 部署状态 | superseded（2026-12-02 已被 v0.3.2 覆盖下线） |
| 验收结果 | 独立核验通过：CI（run `46540274047`）绿；无 QA 控制台；冒烟通过 |
| 上一个可回滚版本 | v0.3.0 render-quality `2df1164`（schema 3；schema 4 档无法被其读取） |

### v0.3.0 · render-quality（已下线，被 v0.3.1 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.0 · 移动端高清渲染（package.json `0.3.0`，State.version=3，信封 schema=3） |
| 部署环境 | production（预发布版上线正式链接） |
| 源码 Commit SHA | `2df11648bd2fa4186822535387b75fc8f222d4fb`（`feat/v0.3.0-render-quality`，基于 `33f3071`） |
| 构建产物 SHA-256 | Production ZIP `dd4e047b439e4d97892b88a0d7ac0f67d2904e7ec1dba9da1fbeeb933b53aab1`（64 文件） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-11-30 11:55（GMT+8） |
| 部署状态 | superseded（2026-12-01 已被 v0.3.1 覆盖下线） |
| 验收结果 | 独立核验通过：CI（run `46345597864`）绿；无 QA 控制台；冒烟通过 |
| 上一个可回滚版本 | v0.3.0 `33f3071`（同 schema 3，可回滚） |

### v0.3.0 · production（已下线，被 render-quality 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.0（package.json `0.3.0`，State.version=3，信封 schema=3） |
| 部署环境 | production（预发布版上线正式链接） |
| 源码 Commit SHA | 构建源码 `e43d1e9c9406a1dc61586b7a279f1d8bed3f3716`；验收基线 `33f30711fd463eb83ba7cfcb67909a8e24c3a851`（`integration/v0.3.0-population`） |
| 构建产物 SHA-256 | Production ZIP `7360972088af6d8a2f69545670b45e02d65318684fd9dbaaf661a4bed75feef9`（64 文件 / 683397 B） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-11-30 09:22（GMT+8） |
| 部署状态 | superseded（2026-11-30 已被 render-quality 覆盖下线） |
| 验收结果 | 独立核验通过：CI（run `46277832579`）Linux 133/133 单测、Windows 33 过/9 跳、0 失败；Production 包无 QA 控制台；冒烟通过 |
| 上一个可回滚版本 | v0.2.0（`9b8df34`；注意 schema 3 档无法被 v0.2.0 读取） |

### v0.2.0 · production（已下线）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.2.0（State.version=2，信封 schema=2） |
| 部署环境 | production（正式） |
| 源码 Commit SHA | `9b8df34006c1c9fab7e00d11a897e9bf9140ad1e`（main，含横屏锁定修复 `3b45202`） |
| 构建产物 SHA-256 | `79871cf2f8972765ea0eb5c15b53cbb2370d1b734b53dfb064ef95bfd3a076ef`（`delivery/ridgepost-v0.2.0.zip`） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-11-25（首次 e2b4bb9c）；2026-11-26 00:30 更新至 `9b8df34` |
| 部署状态 | superseded（2026-11-30 已被 v0.3.0 覆盖下线） |
| 验收结果 | 冒烟通过：version=2、gear 在库、canvas 渲染、Service Worker 注册、v1→v2 导入迁移成功 |
| 上一个可回滚版本 | v0.1.0（`fc350c2`；schema 2 档无法被 v0.1.0 读取） |

### v0.1.0 · production（已下线，被 v0.2.0 覆盖）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.1.0（State.version=1，信封 schema=1） |
| 部署环境 | production（正式） |
| 源码 Commit SHA | `fc350c2f6a9a0f021a992ff6b3c2e4d468616004`（main） |
| 构建产物 SHA-256 | `7593e6dcea649032dbe7b1381706e4f7a3dcdeb91b52b436efe4912dfcd0c63a`（`delivery/ridgepost-v0.1.0.zip`） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-11-25 07:47（GMT+8） |
| 部署状态 | superseded（已被 v0.2.0 覆盖） |
| 验收结果 | 构建哈希与仓库 ZIP 一致；index/JS/SVG/sw.js/manifest 均 200，Chromium 打开正常渲染 |
| 上一个可回滚版本 | 无（首个版本） |

# 部署记录 · DEPLOYMENTS

> 本文件由 WorkBuddy 维护，是「岚谷前哨」云端部署的唯一权威记录。任何 Agent 无需读取 WorkBuddy 历史聊天，即可从此文件确认当前线上版本、部署状态与可回滚来源。
>
> 每次完成云端预发布（staging）或正式部署（production）后，按时间倒序追加一条记录。登记顺序优先使用 GitHub Deployments API；若当前凭据不支持，则以本文件为准。**严禁在本文件或提交中写入 API Key、访问令牌等敏感凭据。**

## 当前线上状态

| 环境 | 线上版本 | 源码 Commit SHA | 存档 schema | 访问地址 |
|---|---|---|---|---|
| production（正式） | v0.2.0 | `9b8df34006c1c9fab7e00d11a897e9bf9140ad1e` | 2 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| staging（预发布） | v0.3.0 | `33f30711fd463eb83ba7cfcb67909a8e24c3a851` | 3 | 待部署（另开工作区后登记） |

## 部署历史（倒序）

### v0.3.0 · staging（预发布，待部署）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.3.0（package.json `0.3.0`，State.version=3，信封 schema=3） |
| 部署环境 | staging（预发布） |
| 源码 Commit SHA | 构建源码 `e43d1e9c9406a1dc61586b7a279f1d8bed3f3716`；验收基线 `33f30711fd463eb83ba7cfcb67909a8e24c3a851`（`integration/v0.3.0-population`） |
| 构建产物 SHA-256 | Production ZIP `7360972088af6d8a2f69545670b45e02d65318684fd9dbaaf661a4bed75feef9`（64 文件 / 683397 B） |
| 云端访问地址 | 待部署 |
| 部署时间 | 待部署 |
| 部署状态 | pending（已通过独立核验，等待隔离环境授权） |
| 验收结果 | 独立核验通过：CI（run `46277832579`）Linux 133/133 单测、Windows 33 过/9 跳、0 失败；Production 包无 QA 控制台；支持 v0.2.0（schema 2）旧档迁移 |
| 上一个可回滚版本 | v0.2.0（`9b8df34`；注意 schema 3 档无法被 v0.2.0 读取） |

### v0.2.0 · production（当前线上）

| 字段 | 值 |
|---|---|
| 游戏版本号 | v0.2.0（State.version=2，信封 schema=2） |
| 部署环境 | production（正式） |
| 源码 Commit SHA | `9b8df34006c1c9fab7e00d11a897e9bf9140ad1e`（main，含横屏锁定修复 `3b45202`） |
| 构建产物 SHA-256 | `79871cf2f8972765ea0eb5c15b53cbb2370d1b734b53dfb064ef95bfd3a076ef`（`delivery/ridgepost-v0.2.0.zip`） |
| 云端访问地址 | `https://ridgepost-shelter.app.workbuddy.host/?sharecode=ERLL7QYFVL` |
| 部署时间 | 2026-11-25（首次 e2b4bb9c）；2026-11-26 00:30 更新至 `9b8df34` |
| 部署状态 | live（当前线上） |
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

# v0.3.2.1 覆盖交付

构建源码 `7ac2c4d76e9a018673bc1ad80b4bfe062efe8102`。设置底部显示 Build 7ac2c4d，QA 另标明 QA。

|包|SHA-256|离线预缓存文件|
|---|---|---:|
|[production](../../../delivery/ridgepost-v0.3.2.1-production.zip)|`0ca888f5f586067899698872d68289164a80238bdbd5777ae7197e0a61f75167`|84|
|[qa](../../../delivery/ridgepost-v0.3.2.1-qa.zip)|`fe09d7d931d224ccc39b749433fde02e7d6151844954a3fa0334d66d8f52b401`|87|

## WorkBuddy 覆盖与回滚

沿用现有临时测试链接、协议、主机、端口和子路径。Production 与 QA 各自覆盖原同类型目录，保留同源 IndexedDB 数据。更新前可从设置导出备份，同时留存原包。先放置新哈希静态资源，再替换 index.html 和 sw.js；发布过渡期间保留上一版哈希资源。等待新缓存安装完成，关闭该地址所有旧标签和已打开的 PWA 窗口，再打开原链接。进入设置核对版本、Build、离线就绪提示与原居民。

回滚时在同一路径覆盖原 v0.3.2 对应类型包，重复上述窗口关闭与重开流程。无需清除站点数据；紧急时可导入之前导出的同类存档。旧包没有设置底部版本信息。

## 构建与验收

产品版本只在 package.json 的 gameVersion 维护，独立于 npm 的三段式包版本。Vite 把产品版本、本次 Git 提交前七位和构建类型注入运行代码。git archive 使用 export-subst 携带原始提交，脱离 Git 工作目录也可构建。相同源码与锁文件可复现；新提交会得到新 Build。

在构建源码执行 npm ci、npm test、npm run build、npm run build:test-console，再分别执行 python scripts/package.py --variant production 和 --variant qa。使用 npx playwright test -c playwright.console.config.ts 验证版本、控制台与覆盖升级。

[横屏设置](settings-956.png) · [窄横屏设置](settings-740.png) · [锁竖屏设置](settings-360.png) · [QA 设置](qa-settings-956.png) · [高级设置](advanced-956.png) · [测试控制台](console-956.png)。截图为触控 Chromium 模拟。QA 控制台关闭或按 Escape 返回高级设置，从该页可返回一级设置。

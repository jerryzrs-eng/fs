# 证据索引

- `lifecycle/synthetic/`：原始 96 人档的合成 pagehide/pageshow 恢复；`run.jsonl` 含每阶段 begin/end 与恢复后快照。
- `lifecycle/native/`：真实导航离开并返回；可信生命周期事件、离页读档、返回后可玩性。
- `lifecycle/abrupt-win/`：Windows 兼容强杀后的独立进程冷读；`before-interruption.json` 与 `cold.jsonl` 的 SHA 完全一致。
- `probes/audio-probe-chromium/`：AudioContext 创建/关闭/重建、隐藏停绘、时钟恢复的完整探针结果。
- `probes/audio-probe-webkit/`：WebKit 隐藏停绘与时钟恢复；记录本机无 AudioContext 的环境限制。
- `soaks/`：三轮 15 分钟 WebKit V2 与一轮 Classic 对照的原始 JSON.GZ / 日志。
- `equipment/`：同一装备回放用例在候选 V2、Classic、V2 关闭人物模块三种配置下的独立日志与退出码。
- `upstream-failure/`：B 归档中的装备失败 trace 时间线、四组对照退出码、内核 SIGILL/SIGSEGV 原始记录；仅作引用，不替代本轮独立运行。

所有 JSONL 均为逐事件追加，失败不会被后续重跑覆盖。

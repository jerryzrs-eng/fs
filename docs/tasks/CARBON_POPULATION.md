# Antigravity Carbon · v0.3.0 横屏人口与训练

**输入与开工**　人工确认并合入规划后，从[共同基线](../MULTI_AGENT.md)建 view 分支。用[查询表](../PRESENTATION_API.md)与[测试预览数据](../../tests/fixtures/population-preview.json)先搭状态，收到 Codex 类型 SHA 后接真实查询。

1. 在 ui、scenes、input 现有名册、档案和房间详情加入配对、取消、待产/扩床、接生、儿童到期与亲属显示。按 lifeStatus/pairReason 呈现拒绝。用 Controller.act 发命令，提交失败保留选择；避免动画结束触发出生或切岗。
2. 建造面板按 populationStatus/buildingUnlock 显示人口门槛，七种训练房复用同一组件。用 trainingStatus.stat 驱动目标属性、待领和房间标签。维护 src/art 与 public/assets 的原创房间、儿童及避险姿态；核对合并帧、脚底锚点与离线资源。
3. 交付组件测试、两个横屏尺寸和锁竖屏截图，记录热区、滚动、安全区、拖动取消、孕妇遇火及写盘失败后的按钮状态。分别演示 Mock 和生产入口，按 P4、P5、P7 验收。PR 附资产来源、查询 SHA 和测试命令，缺口交 Codex/WorkBuddy。

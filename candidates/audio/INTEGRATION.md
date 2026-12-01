# 候选事件与接入指南

管理器只接收表现事件、声音源位置和视口。它的构造、播放和销毁都没有游戏模块依赖。正式接入时，由主线选择事件归属，在用户操作成功提交、战斗模型已发出结果或设施进入可见范围之后调用。命令执行、存档和结算均可在声音禁用时照常完成。

## 第一次启用

主线可从候选目录选择管理器与审定资源，建立自己的 URL 映射。加载目录时处理异常，让启动继续。将 `unlock()` 直接绑定于真实用户点击；若需要首次点击就发声，可提前异步准备 catalog，待用户点击时创建上下文。界面设置由宿主保存，调用 `volume` 和 `mute` 恢复即可。

```ts
import { AudioManager, type Catalog } from './manager.js'

export function wireSound(catalog: Catalog, base: URL, enableButton: HTMLButtonElement) {
  const audio = new AudioManager(catalog, base)
  enableButton.addEventListener('click', () => { void audio.unlock() })
  return audio
}

// 已确认经营动作成功的显示层
void audio.play('room.collect', { x: roomCenterX })

// 场景进入、镜头移动及离开
void audio.play('ambient.power', { owner: 'room/17', x: roomCenterX })
audio.view(cameraCenterX, viewportWidthInWorldUnits)
audio.stop('room/17')

// 演示用战斗事件
void audio.play('weapon.rifle', { x: residentX })
void audio.play('enemy.hit', { x: targetX })
void audio.play('music.combat')
```

`base` 是带末尾斜线的静态资源根 URL，`catalog.json` 的 `files[].url` 相对此地址。所有音源为 24 kHz 单声道，默认浏览器上下文按输出采样率解码。任意未解锁、无资源、上下文中断、请求过期、超出预算或播放失败的事件可以静默跳过。`play` 返回异步布尔值；此结果只用于诊断。

## 事件映射

| 触发 | 候选事件 |
|---|---|
| 基础交互 | `ui.click`、`ui.confirm`、`ui.cancel`、`ui.fail` |
| 房间经营 | `room.build`、`room.remove`、`room.upgrade`、`room.collect` |
| 物品归属、建设券 | `equipment.equip/remove/transfer`、`voucher.gain/spend` |
| 居民与训练 | `resident.recruit/birth/adult/heal/revive`、`training.complete` |
| 行走与机械 | `resident.step`、`training.rep`、`lift.start/arrive/open/close` |
| 设施持续运行 | `ambient.shelter/power/water/kitchen/lift/machine/medical` |
| 攻击与反馈 | `resident.attack/hit/death`、`weapon.blade/maul/staff/pistol/rifle/heavy`、`enemy.attack/hit`、`mutant.call` |
| 事故和告警 | `room.fire.start/end`、`fire.suppress`、`alarm.invasion/raid/power/food/water` |
| 战斗结果与配乐 | `combat.start/win/lose`、`music.daily/combat/explore/quiet` |

表中的斜线用于并列后缀，如 `lift.open`。索引保留所有完整键。当前 `room.fire.end` 是通用事故解除音；未来模型可将其他解除事件映射到此音。一个攻击动作选徒手或对应武器事件，命中由结果事件另行触发。应避免在多个订阅方重复播放同一结果。

## 时序、并发与生命周期

- `play(event, {owner?, x?, variant?, offset?})` 按需取样。变体下标从 0 开始，缺省从该事件的版本中抽取并避开紧邻重复。循环的同一 owner 和同一事件幂等；不同房间使用不同 owner，可共用同一已解码 buffer。BGM 保留 `music` 作为 owner。
- `volume('master' | 'BGM' | 'Ambient' | 'SFX' | 'UI', 0..1)` 平滑调节；`mute(true/false)` 保留各推子原值。两首音乐切换默认交叉淡化 650 ms。`pauseMusic()` 保存音轨位置，`resumeMusic()` 在该位置恢复。
- 四个分类总线、总增益和压缩器在首次启用时建立。每个实际播放实例持有一个一次性 BufferSource 和一个 Gain；自然结束或停止后解绑并断开。镜头更新只修改现有 Gain。节点计数含这六个常驻节点，不含浏览器自有的 destination。
- 默认 12 个实例，淡出中的声音也占位。满载时高优先级事件可令最低优先级的旧实例在 14 ms 内淡出，等待释放后再播放。相同优先级满载时丢弃新事件，单次音效按事件键进行全局节流，防止一群居民同时放大同一个瞬态。节流值与优先级可在目录中审定。
- `view(center, width)` 接收同一世界坐标系中的中心与可见宽度。横向距离在 0.2 个可见宽度以内保持原增益，随后二次衰减，到 1.45 个宽度时静音。UI 和无位置音源不参与。变焦传入变化后的可见世界宽度；宿主只需在镜头变化时调用。大规模房间应仅给附近房间建立持续声源，离开邻域用 `stop(owner)` 收声。
- 最多并行加载 4 个文件，最多接受 16 个待起播请求；同 URL 共用请求。缓存默认 32 MiB，按上下文采样率预留单声道解码空间，再按实际 buffer 校正。空闲缓存按最近使用顺序淘汰。正在播放的样本保留到引用解除；遇到不足以容纳新声音的预算会跳过此次播放。
- `stop(owner)` 也取消尚未完成的起播。`stopAll()` 可立即清场，`release()` 释放空闲样本、取消在途读取，`dispose()` 关闭上下文和生命周期监听。普通音乐切换直接用 `play`。暂停全局用 `suspend()`，用户主动继续用 `unlock()`。
- 实验室的 SW 由用户选择离线保存后才注册，缓存名单仅含本候选目录的运行文件。主线集成时自行审定资源子集与离线策略。

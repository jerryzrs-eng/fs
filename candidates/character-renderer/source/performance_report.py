"""Render review tables from the checked-in browser measurements."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def read(key):return json.loads((root/'tests'/(key+'.json')).read_text())
rows={k:read(k)['runs'] for k in ('chromium','webkit')}
cold=read('interfaces')
matched=read('matched')
def pick(e,mode,tag,d=2):
    return next(r for r in rows[e] if r['mode']==mode and r['label']==tag and r['dpr']==d)
def table(cols,body):
    return '\n'.join(['| '+' | '.join(cols)+' |','|'+'---|'*len(cols)]+['| '+' | '.join(map(str,r))+' |' for r in body])
def mib(n):return f'{n/1048576:.2f}'
out=['''# 渲染对照与移动端预算

**采用共享部件，按可见工作集选择缓存。** 对只有六个基础预设、使用共同动作的 96 人场景，D 把每帧角色及背景的屏幕 blit 降至 97。独特外观多且频繁换装时，B 避免了重复创建缓存纹理。C 适合头身复用和上下身相位独立的情况。特殊体型、原版兼容动作可直接使用 A。

## 测量方法

Linux Chromium 与 Linux WebKit 在同一台云机串行运行。Phaser.CANVAS 驱动真实的 renderCanvas 回调。逻辑画布 740×336，目标画布和源图分别按 1/2/3 倍配置；视窗为 956×540。四层十六间房预绘为静态画布，每帧先绘背景，再画裁剪后的居民。四方案共用同一批绘宿主，测量覆盖人物绘制与缓存开销。正式场景的 Phaser Sprite 数量、命中、运营面板和整场景同步需要接入后另测。

每个引擎 52 个短测加一次 180 秒长跑。短测先经过 12 次预热，随后取 100 个显示间隔。每次配置重建角色源纹理，HTTP 缓存可命中；另用新浏览器 context 单测导航至首次可见帧。解码计时含 SVG 加载和浏览器调度，栅格计时为 drawImage 提交耗时，延迟的图像工作也可能体现在后续帧间隔。CPU 栏为 JavaScript 绘制回调历时。单次样本反映这台机器的运行状态。

- A 直接裁原版六张完整人物图集。缺失的成人战斗/医疗动作显示待机参考，候选服装与武器不叠加；这给出了沿用固定美术路径的成本。
- B 每帧按共享姿势直接绘制衣物、身体、四肢、头、道具和效果。每一类源裁片共用同一张图集。
- C 缓存完整头部和躯干外观，四肢及手持物继续实时绘制；预算为 96 张、2 MiB，先到者限制。
- D 按需生成四帧动作条，键为完整外观与动作，左右方向共用。预算为 48 条、8 MiB；每屏帧最多新建两条，超出当帧配额的居民用 B 补画。缓存命中走单次 blit。

## 96 人，2×，全员不同，混合动作

下表时间单位为 ms。屏幕 blit 含一次背景绘制；烘焙 blit 发生在离屏缓存中。人物 MiB 为源表面与峰值缓存的 RGBA8 估算。''']
body=[]
for e in rows:
    for m in 'ABCD':
        r=pick(e,m,'density')
        body.append([e,m,*[r['interval'][k] for k in ['p50','p95','p99']],r['cpu']['p95'],r['blitsPerFrame'],r['bakeBlitsPerFrame'],r['peakTextures'],mib(r['sourceBytes']+r['peakCacheBytes'])])
out.append(table(['引擎','方案','P50','P95','P99','CPU P95','屏幕 blit','烘焙 blit','峰值表面数','人物 MiB'],body))
out.append('## 质量档位、切换与裁剪\n\n前三个数为 96 人各档帧间隔 P95。换装时延是同时换装所在帧从开始处理到绘制提交的 P95，包含当帧其他居民的绘制。每 12 个显示帧改变一次全体装备或动作。镜头平移 530 个逻辑单位后约半数居民可见。')
body=[]
for e in rows:
    for m in 'ABCD':
        body.append([e,m,*[pick(e,m,'density',d)['interval']['p95'] for d in [1,2,3]],pick(e,m,'equip')['switchCost']['p95'],
                     pick(e,m,'actions')['interval']['p95'],pick(e,m,'culled')['interval']['p95'],pick(e,m,'unculled')['interval']['p95']])
out.append(table(['引擎','方案','1×','2×','3×','换装提交','换动作 P95','裁剪开','裁剪关'],body))
out.append('## 冷加载与相同内容复测\n\n冷加载以新 context 打开 96 人页面，计时包含本地脚本、Phaser 初始化、房间、美术及首次观察到绘制，浏览器启动和操作系统文件缓存独立于页面。栅格列仅累计人物源表面。为减少 A 的动作覆盖差异，另在最终原型中固定六个基线身份、卸下装备，仅运行待机、步行、发电工作和感知训练，每方案再测 120 帧。四者使用相同角色身份与动作，模块化重绘与原版姿势的像素细节仍有差异。')
out.append(table(['引擎','方案','冷加载 ms','人物栅格提交 ms','共同动作 P95 ms','共同动作屏幕 blit'],[
    [e,r['mode'],cold[e]['cold'][r['mode']]['navigationToFirstObservedFrameMs'],round(sum(i['raster'] for i in cold[e]['cold'][r['mode']]['sample']),2),r['interval']['p95'],r['blitsPerFrame']] for e in rows for r in matched[e]]))
out.append('## 长跑与实际内存\n\n96 人，3×，D，持续全体换装。每条 80×72×4 帧的动作条在 3× 占 810 KiB，8 MiB 只够保留 10 条。进程采样来自 Linux /proc 后代进程的 PSS 求和，采样间隔约 4 秒。PSS 包含浏览器、渲染器、驱动分摊与先前测试留下的分配器内存。下表使用进入长跑后的采样区间。')
memory=read('memory')
body=[]
for e in rows:
    r=pick(e,'D','soak',3)
    samples=[p['pssKiB']/1024 for p in memory if p['engine']==e and p['lastRun']=='still' and p['lastMode']=='D']
    body.append([e,r['frames'],r['elapsedMs'],r['interval']['p95'],r['interval']['p99'],r['evictions'],mib(r['peakCacheBytes']),mib(r['sceneCanvasBytes']),f'{min(samples):.1f}–{max(samples):.1f}'])
out.append(table(['引擎','帧数','时长 ms','P95 ms','P99 ms','淘汰数','缓存 MiB','场景表面 MiB','进程 PSS MiB'],body))
out.append('''WebKit 的进程占用明显高于按像素计算的纹理预算。三分钟内观察到的缓存上界只约束应用持有的画布；释放后两端的角色纹理计数和估算字节均归零，浏览器分配器回收驻留页的时点仍由系统决定。首次加载、P99 和绝对内存只在本次软硬件下成立。

## 选择规则与验证范围

稳定且可驻留的动作组优先 D。选择器按实际 DPR 算每条动作的开销，再保留约 20% 缓存余量；高离散或高频换装时使用 B。先做视口裁剪，避免为不可见居民生成新条目。上身独立时钟使用头身复用；在大量不同头身的 WebKit 工作负载中，C 的淘汰频率很高，不能仅凭绘制次数更少就选 C。帧间隔持续超出预算时再降 DPR，保留原逻辑坐标、镜像轴和命中区域。

两端验证配置导入导出、非法配置回退、特殊体型、逐帧、局部动作及 1× 对照，并实际离开页面后通过历史返回重新绘制。Chromium 另执行协议级冻结、解冻和恢复递增帧号。Linux WebKit 的历史返回与合成 pageshow 检查不覆盖 iOS 的锁屏、后台回收或 GPU 内存警告。iPhone Safari、主屏幕 PWA 和持续半小时以上的真实运营场景均待实机验收。

资源检查遍历 162 个裁片、3,000 个成年组合帧与 504 个原版人物帧。成年组按 30 组服装与武器配对、轮换 18 套预设、25 种请求动作及 4 帧抽样，攻击按实际武器族映射。检查范围覆盖全部衣物和武器，未穷举 18×30×30 的笛卡尔积。工具校验主副握点、边界像素与透明空帧。专项双引擎像素比较覆盖工作道具独立于武器、儿童装备屏蔽、镜像和上下身独立相位。测量矩阵使用研发原型；最终版另做冷启动、共同动作对照、控件及像素复验。

[Chromium 全矩阵](tests/chromium.json) · [WebKit 全矩阵](tests/webkit.json) · [进程 PSS/RSS](tests/memory.json) · [冷启动与生命周期](tests/interfaces.json) · [共同动作复测](tests/matched.json) · [逐帧校验](tests/validation.json) · [跨方案像素比较](tests/pixels.json)''')
(root/'PERFORMANCE.md').write_text('\n\n'.join(out)+'\n')

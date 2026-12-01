"""Build the tables from the shipping raw frame traces, using nearest-rank percentiles."""
import gzip, json, math, statistics
from pathlib import Path
root = Path(__file__).resolve().parents[1]
results = root / 'results'
engines = ['chromium', 'webkit']
def get(name):
    p = results / name
    return json.loads(gzip.decompress(p.read_bytes()) if name.endswith('.gz') else p.read_bytes())
data = {e:get(e+'.json.gz') for e in engines}
def fmt(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.') if isinstance(v, float) else str(v)
def pct(values,q):
    return sorted(values)[math.ceil(len(values)*q)-1]
def table(head,rows):
    lines=['| '+' | '.join(head)+' |','|'+'---|'*len(head)]
    for row in rows:
        lines.append('| '+' | '.join(fmt(v) for v in row)+' |')
    return '\n'.join(lines)+'\n'
def summarize(rows):
    a=[r[0] for r in rows]
    return [pct(a,q) for q in [.5,.95,.99]]+[max(a),*[round(100*sum(v>x for v in a)/len(a),1) for x in [33,50,100]]]
def arch(e,group,**wanted):
    return next(c for c in data[e]['cases'] if c['group']==group and all(c['options'].get(k)==v for k,v in wanted.items()))
def rate(rows,a,b):
    hits=sum(v[a] for v in rows);miss=sum(v[b] for v in rows)
    return fmt(100*hits/(hits+miss or 1))+'%'
def mem(px):
    return 4*px/1048576
def join(values):
    return ' / '.join(map(fmt,values))
def avg(rows,i):
    return statistics.mean(row[i] for row in rows)
out=[]
def section(title,text):
    out.append('## '+title+'\n\n'+text)
out.append('# 大型避难所整场实测\n')
section('选择依据', '''建议先试可见集和局部失效。稳定镜头保留视口底图路径。快速移动时再按可见分块调度。总览的可见工作集可能同时覆盖全图，分块数量与像素上限必须共同约束。D 是候选方案，正式切换策略仍需按机型验证。下表比较同一 96 人混合场景，时间单位均为 ms。''')
rows=[];comparison=[]
for m in 'ABCD':
    name="A′" if m=='A' else m
    values=[arch(e,'architecture',mode=m,dpr=2,camera='fast')['summary']['p95'] for e in engines]
    comparison.append(dict(mode=name,**dict(zip(engines,values))))
    for e in engines:
        c=arch(e,'architecture',mode=m,dpr=2,camera='fast');r=c['rows'];s=summarize(r)
        rows.append([e,name,join(s[:3]),s[3],join(s[4:]),join([avg(r,3),avg(r,4)]),rate(r,20,21),pct([v[2] for v in r],.95)])
out.append(table(['引擎','高速 2×','P50 / P95 / P99','最慢帧','>33/50/100 ms %','屏幕 / 离屏绘制均值','静态命中','重绘 P95'],rows))
(results/'comparison.json').write_text(json.dumps(comparison,ensure_ascii=False,indent=2)+'\n')
section('测量口径', '''Linux x86-64，Phaser 3.90.0，Playwright 1.56.1，回环 HTTP，独立浏览器进程串行运行。移动上下文的 deviceScaleFactor 为 3。候选控制逻辑画布与后备像素，三种目标 DPR 分别断言。原版 A 保留正式 HUD，其 956×440 视窗内的实际场景为 956×330 CSS 像素。候选使用完整 956×440 画布，关闭实验面板绘制。原版和候选的耗时不可直接解释为接入加速倍数。

每组候选先跑 14 个预热帧，再采 100 个实际 Phaser Canvas 绘制回调间隔。短测以每次绘制 1/60 秒推进模拟，保证相同帧号对应相同的人员、建筑和镜头。自适应仍读真实间隔。长跑使用真实经过时间。分位按最近秩，保留全部异常值，无截尾。100 帧的 P99 接近第二慢帧，极值另列。每个参数点只有一轮，调度、JIT、光栅队列、GC 与宿主负载均会引入波动。

屏幕/离屏次数是同步候选回调中 drawImage、fillRect、strokeRect、fillText、strokeText、fill、stroke、clearRect 的实际 Canvas 2D 调用，含人物缓存生成。埋点有固定开销。Phaser 外层清屏、浏览器合成及 GPU 指令不计。dirtyMs 是静态纹理生成提交耗时，不含后续异步栅格。工地变更另记录索引重建 indexMs。fx 统计装饰设备、烟粒及短暂攻击轨迹。必要的敌人、火焰主体、血条和警报另行绘制。

可见数由实际投影矩形计算。纹理数为实验所持源表面、成帧表面和静态表面，缓存像素按宽高实算。界面上的 RGBA8 是像素数 × 4 的表面估算。Linux PSS 读取独立浏览器进程树的 smaps_rollup，包含引擎、页面和共享映射分摊。它与纹理估算覆盖不同内存。JS 堆仅在接口可读时记录，某些 Chromium 构建会量化该值。''')
out.append(table(['引擎与版本','短测组','观察到首个样本时的导航耗时','真实长跑样本数'],[[e+' '+data[e]['version'],len(data[e]['cases']),fmt(data[e]['coldMs'])+' ms',sum(len(i['rows']) for i in data[e]['soak'])] for e in engines]))
section('稳定版 A 的实际运行', '''tests/official.mjs 通过设置页导入编码校验通过的存档，固定业务时钟，实际执行 QA 模式的生产构建。每种配置采两段 90 个 rAF 间隔。第二段每八帧点击一次缩放控件。blits 是同一间隔内主游戏画布的 drawImage 提交数。不同阶段使用同一份导入状态。''')
rows=[]
for e in engines:
    for c in get('official-'+e+'.json')['results']:
        rows.append([e,c['residents'],c['rooms'],c['dpr'],'缩放' if c['sweep'] else '固定',join([c['p50'],c['p95'],c['p99']]),c['max'],join([100*v for v in c['long']]),c['pssMiB']])
out.append(table(['引擎','居民','房间','DPR','镜头','P50 / P95 / P99','最慢','长帧 %','PSS MiB'],rows))
section('全图同屏与缓存失效', '''混合满格样本有 183 间设施。镜头 0.15× 时全体居民进入视口，混合工地仍按计划变化。静态命中率以总命中数除以命中数加缺失数，单块的直接补绘也记缺失。命中表面走 LRU。''')
rows=[]
for e in engines:
    for m in 'ABCD':
        r=arch(e,'all-visible',mode=m,dpr=2)['rows']
        rows.append([e,m if m!='A' else 'A′',min(v[7] for v in r),join(summarize(r)[:3]),rate(r,20,21),max(v[17] for v in r),max(v[2] for v in r),mem(max(v[22] for v in r))])
out.append(table(['引擎','2×','最少可见居民','P50 / P95 / P99','静态命中','单帧最多生成','最慢静态重绘','静态峰值 MiB'],rows))
out.append('B/C 在遍历全部可见键时，工作集可超过 16 MiB 静态池。循环扫描会淘汰下一帧即将访问的表面。结合命中率、每帧生成数和重绘尖峰，可直接观察到抖动。D 保留原画布密度，缩小远景缓存、限制每帧生成数量，并以原图补齐缺块。停稳时 A′ 只需重用一次底图。')
out.append('另以固定镜头 0.15×、2× 画布加载 576 个房间实例的合法极密布局，保留所有电梯及交战提示。逐帧断言 576 间房和 96 人全部可见。')
rows=[]
for e in engines:
    for c in get('dense-'+e+'.json')['runs']:
        rows.append([e,'A′' if c['mode']=='A' else c['mode'],join(summarize(c['rows'])[:3]),avg(c['rows'],3),c['pssMiB']])
out.append(table(['极密场景','方案','P50 / P95 / P99','屏幕绘制均值','PSS MiB'],rows))
dense_wk = {run['mode']: pct([r[0] for r in run['rows']], .95) for run in get('dense-webkit.json')['runs']}
out.append(f"固定极密总览下，WebKit 的视口底图与 D 的 P95 分别为 {fmt(dense_wk['A'])} 和 {fmt(dense_wk['D'])} ms。" + '576 个房间的语义标签及动态前景仍逐一绘制，生成配额也留下直接补画成本。D 的优势随镜头和工作集而变，极密静止总览不宜强制切到 D。')
prior_dense = get('pilots/before-overview-fix/dense-webkit.json')
prior = {run['mode']: pct([r[0] for r in run['rows']], .95) for run in prior_dense['runs']}
out.append(f"在总览标记和天际线修订前的一轮，WebKit 极密同屏的 A′ / D P95 为 {fmt(prior['A'])} / {fmt(prior['D'])} ms。两轮的画面及调度条件有差异，策略排序只能按各自跑次解读。")
section('视口、缩放和减动', '每个数为 D 在快速镜头及 96 人混合负载下的一组实际帧间隔。440×956 的 CSS 剖面旋转为 956×440，测试程式逐次断言后备尺寸。')
rows=[]
for e in engines:
    for view in [[956,440],[740,360],[440,956]]:
        values=[]
        for d in [1,2,3]:
            c=next(c for c in data[e]['cases'] if c['view']==view and c['options']['mode']=='D' and c['options']['camera']=='fast' and c['options']['dpr']==d and c['group'] in ['architecture','viewport'])
            values.append(join(summarize(c['rows'])[:3]))
        rows.append([e,'×'.join(map(str,view)),*values])
out.append(table(['引擎','物理 CSS 视窗','1× P50 / P95 / P99','2×','3×'],rows))
rows=[]
for e in engines:
    for g in ['scale','reduced-motion','governor','lod']:
        for c in data[e]['cases']:
            if c['group']!=g:continue
            o=c['options'];rows.append([e,o['layout'],o['n'],o['load'],o.get('zoom','高速'),o['motion'],str(o['adaptive']),join(summarize(c['rows'])[:3])])
out.append(table(['引擎','布局','人','负载','镜头','动画','自适应','P50 / P95 / P99'],rows))
out.append('system 组显式模拟 prefers-reduced-motion: reduce，与 off 同冻结装饰采样。on 保留动效。计时差异还受事件与运行顺序影响。完整固定镜头 / 高速 × 四种策略 × 三个 DPR 的 24 组帧列保存在各引擎原始归档。')
section('长跑、恢复与驻留内存', '''96 人、满格混合设施、快速扫镜、每 0.95 秒换装、每 1.6 秒施工，同时保留火情与交战表现。每约 15 秒轮换 2×、3×、1× 并回收旧密度表面。各段运用墙钟连续运行，PSS 在分段间读取，表内分位合并所有采样帧。''')
rows=[]
for e in engines:
    d=data[e];segments=d['soak'];r=[v for c in segments for v in c['rows']];s=summarize(r)
    rows.append([e,segments[-1]['elapsed'],len(r),join(s[:3]),s[3],join(s[4:]),mem(max(v[10] for v in r)),join([min(c['pssMiB'] for c in segments),max(c['pssMiB'] for c in segments)])])
out.append(table(['引擎','秒','帧','P50 / P95 / P99','最慢','长帧 %','缓存峰值 MiB','PSS 最小 / 最大 MiB'],rows))
for e in engines:
    d=data[e];segs=d['soak'];l=d['lifecycle'];release=l['release']
    out.append('**'+e+'**。按时间顺序的 Linux 进程树 PSS（MiB，括号内为 DPR）为 '+ ' → '.join(str(s['pssMiB'])+'('+str(s['dpr'])+'×)' for s in segs)+'。页面关闭前后分别为 '+join([l['beforeCloseMiB'],l['afterCloseMiB']])+' MiB。模拟 pagehide 前的静态 / 人物缓存像素为 '+join(release['before'])+'，处理后为 '+join(release['hidden'][:2])+'，返回采样后为 '+join(release['after'][:2])+'。切换标签时观察到的原生 visibility 序列为 '+str([v[0] for v in l['visibility']['events']])+'。')
out.append('跨三档观察到的驻留量包含浏览器的表面池、共享库与延迟释放。应用持有的两类缓存都有硬上限。三分钟窗口和进程关闭时的回落不足以证明全天运行无泄漏。源表面共 4,348,544 像素，RGBA8 约 16.6 MiB。D 的静态池上限 16 MiB，人物池上限 8 MiB。956×440 的 3× 输出画布约 14.4 MiB，合计约 55 MiB 已知表面上界。驱动、Phaser、合成缓冲和 DOM 另计。')
probe=get('memory-webkit.json.gz')
out.append('**WebKit 内存追测。** 新建独立进程，画布固定 2×。先快速巡视、混合换装与施工约 80 秒，再停在同一视点、切换到正常生产约 40 秒，最后主动暂停并释放缓存约 20 秒。以下为每约十秒一次的实际 PSS 序列。进程最后关闭页面后为 '+str(probe['afterCloseMiB'])+' MiB。')
rows=[]
for phase,title in [('mixed','高速混合'),('parked','固定正常生产'),('released','暂停并回收')]:
    ss=[v for v in probe['samples'] if v['stage']==phase];last=ss[-1]
    rows.append([title,join([v['pssMiB'] for v in ss]),join([last['pools']['scene'],last['pools']['poses']]),fmt(last['elapsed'])])
out.append(table(['阶段','PSS 顺序 MiB','末次静态 / 人物缓存像素','累计秒'],rows))
out.append('混合长跑 WebKit 的 PSS 末次与首次样本相差 '+str(data['webkit']['soak'][-1]['pssMiB']-data['webkit']['soak'][0]['pssMiB'])+' MiB。释放表面后仍可能驻留在浏览器进程中。尚不能从这些样本归因到特定分配器，也不能将页内上限作为 Safari 的安全总内存预算。正式接入需在目标设备上采集更长时间的内存曲线。')
section('异常记录与验证边界', '''初轮路由实现按帧扫描目标楼层，随后改为预计算路径和路径包围盒。中断初轮时，测试驱动继续启动了第二个引擎，曾与重测重叠。已保留三份试跑帧列及中断日志于 results/pilots/。主表使用最终画面修订后的双引擎串行复测。初次完整跑次另存于 results/pilots/before-overview-fix/，当时全景仍有重复天际线，总览标记也更小。''')
for e in engines:
    d=data[e]
    worst=max(((r[0],i,c) for c in d['cases'] for i,r in enumerate(c['rows'])),key=lambda v:v[0])
    ms,i,c=worst;o=c['options'];r=c['rows'][max(0,i-1)]
    out.append(f"**{e}** 的短测最慢帧为 {fmt(ms)} ms，出现在 {c['group']} / {o['mode']} / {o['dpr']}× 的第 {i+1} 条样本。相邻前一帧的绘制回调为 {fmt(r[1])} ms，静态重绘提交 {fmt(r[2])} ms，生成 {r[17]} 张，命中 / 缺失 {r[20]} / {r[21]}。帧间隔还包括浏览器调度和提交后的光栅工作。")
    chk=get('checks-'+e+'.json')
    nav=chk.get('navigation',[])
    out.append(f"触屏命中 {len(chk['hits'])}/9 组。建筑变更前后像素对照 {len(chk['pixels'])} 幅，最大超容差像素数 {max(v['different'] for v in chk['pixels'])}。连续 15 次切换 DPR/架构/动画后模拟快照与镜头一致性为 {chk['quality']['stable']}。原生往返导航的 pagehide、pageshow 和 navigation.type 记录为 {nav}。")
out.append('原版模型的五笔建造事务也经两引擎验证，包括二合一时两份旧占地及保留左侧 ID 的新占地。旧范围失效、周围表面身份保留、过期事务拒绝均通过。Chromium 双触点输入由浏览器协议驱动，WebKit 的九组触控领取为原生模拟点击。移动 WebKit 驱动拒绝 mouse.wheel，失败文件留在 results/pilots/mobile-webkit-wheel.json。其滚轮锚点另用 DOM WheelEvent 校验，不能代替物理滚轮或双指。')
out.append('真实标签切换、Chromium CDP freeze/active、浏览器后退以及直接派发 PageTransitionEvent 分开记录。CDP 命令送达不等于 iOS 锁屏或系统杀进程。短测、长跑与页面检查的错误数组保留在文件中。真机热状态、耗电、系统回收及主屏幕 PWA 恢复留待人工验收。')
(root/'PERFORMANCE.md').write_text('\n\n'.join(out)+'\n')

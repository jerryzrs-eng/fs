"""Format the completed matched captures and separate the host and the upstream CI."""
import gzip
import json
import math
import sys
from pathlib import Path

root=Path(sys.argv[1])
doc=Path(sys.argv[2])
def read(side,path):
    r=json.loads(gzip.decompress((root/side/path).read_bytes()))
    assert not r['errors'],(side,path,r['errors'])
    return r
def measured(raw):
    v=sorted(raw);n=len(v)
    return n,v[math.ceil(n*.5)-1],v[math.ceil(n*.95)-1],100*sum(x>50 for x in v)/n
def selected(r,n,m,q='high'):
    return next(c for c in r['results'] if (c['population'],c['mode'],c['quality'])==(n,m,q))
def motion(c):
    return next(s for s in c['samples'] if s['name']=='pan-zoom')
sides=['reference','unified']
lines=['# 统一候选与 #32 的绘制间隔、内存及缓存','',
       '固定 956×440 视口。矩阵每格独立启动浏览器，静止和高频平移/缩放分别取 3 秒窗口。三个画质档的设备缩放系数对应 1/2/3，同格两个版本保持一致。主表报告实际画布绘制间隔，单位 ms。PSS 为整个浏览器进程树的 MiB。详细 CSV 包含静止、相机移动、样本数、私有内存和缓存。[逐格差值](tables/paired-deltas.csv) · [#32 原始指标](tables/reference-metrics.csv) · [#38 原始指标](tables/candidate-metrics.csv)','']
for engine in ['webkit','chromium']:
    pair=[read(s,f'linux-{engine}-matrix.json.gz') for s in sides]
    assert all(len(r['results'])==24 for r in pair)
    lines += [f"## Linux {engine} {pair[0]['version']} · 相机移动", '',
              '| 人口 | 画质 | 模式 | #32 P50/P95 | #38 P50/P95 | >50 ms #32→#38 | PSS #32→#38 |',
              '|---:|---|---|---:|---:|---:|---:|']
    for n in [8,32,64,96]:
        for q in ['economy','balanced','high']:
            for mode in ['classic','v2']:
                a,b=[motion(selected(r,n,mode,q)) for r in pair]
                x,y=a['draws'],b['draws']
                lines.append(f"| {n} | {q} | {mode} | {x['p50']}/{x['p95']} | {y['p50']}/{y['p95']} | {100*x['over50']:.1f}%→{100*y['over50']:.1f}% | {a['memory']['pssMiB']}→{b['memory']['pssMiB']} |")
    for r in pair:
        assert all(c['release']['diagnostics']['memoryEstimate']['candidateCacheBytes']==0 for c in r['results'] if c['mode']=='v2')
    lines+=['','两版各 12 个 V2 组合切回 Classic 时，候选缓存读数均归零。#38 两种模式共用混音器，跨版本比较另外按 actor、scene 和 art 汇总视觉缓存，音频字节另列。','']
lines+=['## WebKit 96 人最高画质复测','',
        '列出 3 秒主窗口和两个加长至 9 秒的独立窗口，再合并原始相邻绘制间隔，按 nearest-rank 计算分位数。这里的 n 指实际观察到的绘制间隔数。','',
        '| 版本 | 模式 | 三个窗口 P95 ms | 合并 n | P50 | P95 | >50 ms |','|---|---|---|---:|---:|---:|---:|']
for side in sides:
    series=[read(side,prefix+'linux-webkit-matrix.json.gz') for prefix in ['', 'high-repeat-1/','high-repeat-2/']]
    for mode in ['classic','v2']:
        stats=[motion(selected(r,96,mode)) for r in series]
        n,p50,p95,slow=measured([x for s in stats for x in s['raw']['drawn']])
        lines.append(f"| {'#32' if side=='reference' else '#38'} | {mode} | {' / '.join(str(s['draws']['p95']) for s in stats)} | {n} | {p50} | {p95} | {slow:.1f}% |")
lines+=['','## 96 人均衡档长跑','',
        '每分钟真实操作包括换装、派岗、移动或画质/表现层切换。PSS 为各分钟快照的范围。合并连续绘制间隔时保留移动和操作成本，不跨采样窗口连帧。近端 3 分钟组专门验证两个模式挂起后的释放和恢复。远端 CI 使用不同 runner，与本机分别报告。','',
        '| 采样 | 引擎 | 模式 | 分钟 | P50/P95 | >50 ms | PSS 范围 | pagehide 后场景块数 | 恢复后实绘间隔 n |',
        '|---|---|---|---:|---:|---:|---:|---:|---:|']
for side in [*sides,'remote-ci']:
    paths=['linux-webkit-soak.json.gz','linux-chromium-soak.json.gz'] if side=='remote-ci' else [
        'paired-classic/linux-webkit-soak.json.gz','paired-v2/linux-webkit-soak.json.gz','long15/linux-webkit-soak.json.gz']
    for path in paths:
        r=read(side,path);c=r['results'][0]
        samples=[s for s in c['samples'] if s['name'].startswith('minute-')]
        _,p50,p95,slow=measured([x for s in samples for x in s['raw']['drawn']])
        pss=[s['memory']['pssMiB'] for s in samples]
        after=c.get('afterHide',{}).get('diagnostics',{}).get('resources',{}).get('scene',{}).get('chunks','未采')
        resumed=next((s['draws']['n'] for s in c['samples'] if s['name']=='resumed'),'未采')
        tag={'unified':'本机 #38','reference':'本机 #32','remote-ci':'GitHub #38'}[side]
        lines.append(f"| {tag} | {r['engine']} | {c['mode']} | {len(samples)} | {p50}/{p95} | {slow:.1f}% | {min(pss)}–{max(pss)} | {after} | {resumed} |")
lines+=['','本机 #32 的 15 分钟长跑在保存第 15 个完整窗口后因环境重启中断，末尾 pagehide 与恢复不计为通过；其两组 3 分钟对照另行完整采集。GitHub 15 分钟跑完后观察切回 Classic 的资源读数，其协议没有额外 pagehide 采样。表中“未采”不表示 0。','',
        '短窗口受合成器调度与渲染密度影响，单次 P95 不宜外推至真机。内存归因需看应用资源所有者和多轮释放后的变化，进程树 PSS 包含共享页、浏览器和合成器，单项增长不能定性为应用泄漏。','']
doc.write_text('\n'.join(lines))

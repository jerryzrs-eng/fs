"""Recompute draw-interval pairs from independent raw data and verify the published CI bundle."""
import argparse
import csv
import gzip
import json
import math
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("evidence", type=Path)
p.add_argument("output", type=Path)
args = p.parse_args()
root, out = args.evidence, args.output
out.mkdir(parents=True, exist_ok=True)
def read(f):
    return json.loads(gzip.decompress(f.read_bytes()))
def stat(raw):
    values = sorted(raw)
    n = len(values)
    return dict(n=n,p50=values[math.ceil(n*.5)-1],p95=values[math.ceil(n*.95)-1],
                slowPct=round(100*sum(x>50 for x in values)/n,2))
def save(name, rows):
    if not rows: return
    with (out/name).open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
def cache(case):
    return case.get("release",{}).get("diagnostics",{}).get("memoryEstimate",{}).get("candidateCacheBytes")
def each(case):
    return {s["name"]:s for s in case["samples"]}
def compact(d):
    return f"{d['p50']:g} / {d['p95']:g}"
rows, delta, notes, long = [], [], [], []
missing, errors = [], []
identity={k:json.loads((root/k/"build.json").read_text())["sha256"] for k in ("reference","shipped")}
for engine in ("webkit","chromium"):
    sets={}
    for side in ("reference","shipped"):
        f=root/side/f"linux-{engine}-matrix.json.gz"
        r=read(f)
        assert r["sha256"]==identity[side]
        if r["errors"]: errors.extend((side,engine,e) for e in r["errors"])
        sets[side]={}
        for c in r["results"]:
            for a in c["samples"]:
                v=stat(a["raw"]["drawn"])
                assert v["n"]==a["draws"]["n"] and v["p95"]==a["draws"]["p95"]
                scene=a["diagnostics"]["resources"]["scene"]
                row=dict(side=side,engine=engine,browser=r["version"],schema=c["schema"],source=c["source"],bundle=r["sha256"],
                    population=c["population"],mode=c["mode"],quality=c["quality"],viewport=str(c["viewport"]),dpr=c["dpr"],action=a["name"],**v,
                    treePssMiB=a["memory"]["pssMiB"],treePrivateMiB=a["memory"]["privateMiB"],chunks=scene["chunks"],
                    cacheBytes=a["diagnostics"]["memoryEstimate"]["candidateCacheBytes"],audioBytes=a["diagnostics"]["resources"]["audio"]["decodedBytes"],
                    classicReleaseCacheBytes=cache(c),closedTreePssMiB=c.get("closed",{}).get("pssMiB"))
                key=tuple(row[k] for k in ("population","mode","quality","action"))
                sets[side][key]=row
                rows.append(row)
    for n in (8,32,64,96):
        for q in ("economy","balanced","high"):
            for m in ("classic","v2"):
                for action in ("stationary","pan-zoom"):
                    k=(n,m,q,action)
                    if any(k not in s for s in sets.values()):
                        missing.append([engine,*k]); continue
                    a,b=(sets[s][k] for s in ("reference","shipped"))
                    assert a["browser"]==b["browser"] and a["viewport"]==b["viewport"] and a["dpr"]==b["dpr"]
                    delta.append(dict(engine=engine,population=n,quality=q,mode=m,action=action,
                        refN=a["n"],shippedN=b["n"],refP50=a["p50"],shippedP50=b["p50"],refP95=a["p95"],shippedP95=b["p95"],
                        deltaP95=round(b["p95"]-a["p95"],2),refSlowPct=a["slowPct"],shippedSlowPct=b["slowPct"],
                        refPssMiB=a["treePssMiB"],shippedPssMiB=b["treePssMiB"]))
save("matrix.csv",rows); save("paired.csv",delta)
lines=["# Linux 绘制、内存与后台恢复","","## 同机相机移动","",
       "同一台 Linux 主机、版本相同的浏览器和 956×440 视口。档位低/中/高分别配 DPR 1/2/3。每格独立启动，每种负载采样 3 秒。下表列出 WebKit 两版实际画布绘制的 P50 / P95（毫秒）。完整逐格表另含 Chromium、静止、间隔数、占比、私有内存、释放及差值。[逐格读数](matrix.csv) · [配对差值](paired.csv)","",
       "| 人口 | 画质 | 模式 | #32 | 正式包 | >50 ms 占比 #32 → 正式包 | 进程树 PSS MiB #32 → 正式包 |","|---:|---|---|---:|---:|---:|---:|"]
for d in delta:
    if d["engine"]=="webkit" and d["action"]=="pan-zoom":
        lines.append(f"| {d['population']} | {d['quality']} | {d['mode']} | {d['refP50']:g} / {d['refP95']:g} | {d['shippedP50']:g} / {d['shippedP95']:g} | {d['refSlowPct']:.1f}% → {d['shippedSlowPct']:.1f}% | {d['refPssMiB']} → {d['shippedPssMiB']} |")
lines += ["","## 96 人高档复采","","每个模式另取两个独立 9 秒窗口。合并三个窗口的原始相邻绘制间隔。","","| WebKit | 模式 | 各窗 P95 ms | n | 合并 P50 / P95 ms | >50 ms |","|---|---|---|---:|---:|---:|"]
for side in ("reference","shipped"):
    for mode in ("classic","v2"):
        stats=[]
        for folder in (".","high-repeat-1","high-repeat-2"):
            f=root/side/folder/"linux-webkit-matrix.json.gz"
            if not f.exists():continue
            r=read(f)
            assert r["sha256"]==identity[side]
            for c in r["results"]:
                if (c["population"],c["quality"],c["mode"])==(96,"high",mode) and "pan-zoom" in each(c):
                    stats.append(each(c)["pan-zoom"])
        if stats:
            v=stat([x for s in stats for x in s["raw"]["drawn"]])
            lines.append(f"| {side} | {mode} | {' / '.join(str(s['draws']['p95']) for s in stats)} | {v['n']} | {compact(v)} | {v['slowPct']}% |")
lines+=["","## 96 人均衡档长跑","","#32 为同机基准。正式包远端为交付内归档 CI，逐文件核对 ZIP 摘要与 JS 入口摘要。不同主机的行独立判读。均使用实际绘制的原始间隔，按 nearest-rank 合并，不跨窗口补帧。","","| 数据 | 引擎 | 模式 | 完整分钟 | P50 / P95 ms | >50 ms | 分钟 PSS MiB 范围 | 切 Classic 后缓存字节 | 恢复后实绘间隔数 | 错误 |","|---|---|---|---:|---:|---:|---:|---:|---:|---|"]
manifest=json.loads((root/"shipped/package-checks.json").read_text())
for side,series,engine in [(s,g,"webkit") for s,g in [("reference","paired-classic"),("reference","paired-v2"),("reference","long15"),("shipped","paired-v2"),("shipped","paired-v2-repeat")]]+[("reference","archive-ci","webkit")]+[("shipped","archive-ci",e) for e in ("webkit","chromium")]:
    f=root/side/series/f"linux-{engine}-soak.json.gz"
    if not f.is_file():continue
    r=read(f)
    assert r["sha256"]==identity[side]
    if series=="archive-ci" and side=="shipped":assert r["zipSha256"]==manifest["production"]["sha256"]
    c=r["results"][0]; samples=[s for s in c["samples"] if s["name"].startswith("minute-")]
    if not samples:continue
    v=stat([d for s in samples for d in s["raw"]["drawn"]]); pss=[s["memory"]["pssMiB"] for s in samples]
    resume=each(c).get("resumed",{}).get("draws",{}).get("n")
    long.append(dict(side=side,series=series,engine=engine,mode=c["mode"],minutes=len(samples),**v,minPss=min(pss),maxPss=max(pss),
                     releasedCache=cache(c),resumed=resume,errors=r["errors"],lastStage=c.get("lifecycleStage")))
    lines.append(f"| {side}/{series} | {engine} | {c['mode']} | {len(samples)} | {compact(v)} | {v['slowPct']}% | {min(pss)}–{max(pss)} | {cache(c) if cache(c) is not None else '未采'} | {resume or '未采'} | {', '.join(x.get('error','') for x in r['errors']) or '无'} |")
save("soak.csv",long)
lines+=["","原始数据保留所有失败。#32 本地 15 分钟已保存全部分钟样本，环境重启使最后一次后台和恢复读数缺失。归档 CI 的长跑协议只收集切回 Classic 的读数。PSS 计入浏览器、合成器和共享页，应用缓存、音频 PCM 和上下文关闭后的进程内存分别观察。",""]
(out/"PERFORMANCE.md").write_text("\n".join(lines))
(out/"coverage.json").write_text(json.dumps(dict(pairedPhases=len(delta),missing=missing,errors=errors),indent=2)+"\n")
if missing or errors:
    raise SystemExit("Matrix has incomplete cells or test errors; see coverage.json")

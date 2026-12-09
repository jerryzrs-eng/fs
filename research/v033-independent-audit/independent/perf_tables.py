"""Extract population/quality/mode/action-matched draw intervals and memory metrics."""
import argparse
import csv
import gzip
import json
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('reference',type=Path)
p.add_argument('output',type=Path)
p.add_argument('--candidate',type=Path)
args=p.parse_args()
args.output.mkdir(exist_ok=True,parents=True)
def read(directory):
    rows={}
    for f in sorted(directory.rglob('linux-*-*.json.gz')):
        run=json.loads(gzip.decompress(f.read_bytes()))
        if run['errors']:
            raise ValueError(f'{f}: {run["errors"]}')
        group=str(f.relative_to(directory).parent)
        for case in run['results']:
            for v in case['samples']:
                draw=v['draws']
                scene=v['diagnostics']['resources']['scene']
                row=dict(source=case['source'],schema=case['schema'],bundle=run['sha256'],engine=run['engine'],
                         browser=run['version'],experiment=run['experiment'],series=group,
                         population=case['population'],quality=case['quality'],mode=case['mode'],
                         action=v['name'],n=draw['n'],p50=draw['p50'],p95=draw['p95'],
                         slowPct=round(100*draw['over50'],3),pssMiB=v['memory']['pssMiB'],
                         privateMiB=v['memory']['privateMiB'],chunks=scene['chunks'],
                         cacheBytes=v['diagnostics']['memoryEstimate']['candidateCacheBytes'],
                         afterClassicCacheBytes=case.get('release',{}).get('diagnostics',{}).get('memoryEstimate',{}).get('candidateCacheBytes'),
                         visualCacheBytes=sum(v['diagnostics']['resources'].get(owner,{}).get(k,0) for owner,k in [('actors','cacheBytes'),('scene','chunkBytes'),('art','decodedBytes')]),
                         audioBytes=v['diagnostics']['resources'].get('audio',{}).get('decodedBytes',0),
                         closedPssMiB=case.get('closed',{}).get('pssMiB'))
                key=tuple(row[k] for k in ('engine','browser','series','experiment','population','quality','mode','action'))
                assert key not in rows,key
                rows[key]=row
    return rows
def save(path, rows):
    with path.open('w') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys());writer.writeheader();writer.writerows(rows)
ref=read(args.reference)
save(args.output/'reference-metrics.csv',list(ref.values()))
if args.candidate:
    candidate=read(args.candidate); save(args.output/'candidate-metrics.csv',list(candidate.values()))
    unmatched=set(ref)^set(candidate)
    (args.output/'unpaired.json').write_text(json.dumps(sorted(unmatched),indent=2)+'\n')
    if any(k[2]!='long15' or k[-1]!='resumed' for k in unmatched):
        raise ValueError(f'Unexpected unmatched cells: {unmatched}')
    pairs=[]
    for key,a in ref.items():
        if key not in candidate: continue
        b=candidate[key]
        pairs.append(dict(key='|'.join(map(str,key)),reference=a['source'],candidate=b['source'],
                          nReference=a['n'],nCandidate=b['n'],
                          deltaP50Ms=round(b['p50']-a['p50'],2),deltaP95Ms=round(b['p95']-a['p95'],2),
                          deltaSlowPercentagePoints=round(b['slowPct']-a['slowPct'],3),
                          deltaPssMiB=b['pssMiB']-a['pssMiB'],deltaVisualCacheBytes=b['visualCacheBytes']-a['visualCacheBytes'],deltaAudioBytes=b['audioBytes']-a['audioBytes']))
    save(args.output/'paired-deltas.csv',pairs)

"""Derive reported figures from the checked-in measurements; no browser run is involved."""
from datetime import datetime
import gzip
import json
from math import ceil
from pathlib import Path

evidence=Path(__file__).resolve().parent/'evidence'
ci=evidence/'independent-ci'
def rows(path):
    return [json.loads(line) for line in path.read_text().splitlines()]
def single(seq):
    (item,)=seq
    return item
def sample(rows,event,name):
    return single(r for r in rows if r.get('event')==event and r.get('name')==name)
def percentile(values,q):
    return sorted(values)[ceil(len(values)*q)-1]
def soak(key):
    folder=ci/key
    datafile=single(list(folder.glob('*soak.json.gz'))+list(folder.glob('*soak.json')))
    raw=datafile.read_bytes()
    doc=json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)
    item=single(doc['results'])
    samples=[s for s in item['samples'] if s['name'].startswith('minute-')]
    draws=[d for s in samples for d in s['raw']['drawn']]
    receipts={s['name']:s for s in item['samples']}
    hide=item.get('afterHide',{}).get('diagnostics',{}).get('resources',{})
    release=item.get('release',{}).get('diagnostics',{}).get('memoryEstimate',{})
    return dict(sample=key,minutes=len(samples),ms=item.get('durationMs'),drawIntervals=len(draws),
        p50=percentile(draws,.5) if draws else None,p95=percentile(draws,.95) if draws else None,
        above50Percent=round(100*sum(d>50 for d in draws)/len(draws),2) if draws else None,
        firstPssMiB=samples[0]['memory']['pssMiB'] if samples else None,
        lastPssMiB=samples[-1]['memory']['pssMiB'] if samples else None,
        peakSamplePssMiB=max((s['memory']['pssMiB'] for s in samples),default=None),
        hiddenChunks=hide.get('scene',{}).get('chunks'),hiddenVoices=hide.get('audio',{}).get('voices'),
        cacheAfterClassicBytes=release.get('candidateCacheBytes'),restored=item.get('lifecycleStage'),
        resumedDraws=receipts.get('resumed',{}).get('draws',{}).get('n'),errors=doc['errors'],
        source=item['source'],schema=item['schema'],entrySha256=doc['sha256'])
out={'soaks':[soak(k) for k in ['v2-1','v2-2','v2-3','classic']], 'parity':{}}
for engine in ['landscape-webkit','landscape-chromium']:
    results={}
    for path in sorted((ci/engine).glob(engine+'-*.json')):
        doc=json.loads(path.read_text())
        assert doc['bundleSha256']=='0145619f752e1eff9997f4279f6a545f60ab4e59a80f5cbc5e504ad713136dd8'
        checkpoints=doc['checkpoints']
        results[doc['scenario']]=dict(paired=len(checkpoints),unequal=sum(len(set(c['sha256']))!=1 for c in checkpoints))
    out['parity'][engine]=results
life=evidence/'local'
out['lifecycle']={}
for k in ['synthetic','native','abrupt']:
    d=life/k/k
    run=rows(d/'run.jsonl')
    cold=rows(d/'cold.jsonl')
    fresh=sample(cold,'end','fresh-process-database')['data']
    out['lifecycle'][k]={'exit':json.loads((d/'result.json').read_text())['exit'],'cold':fresh}
    if k=='abrupt':
        before=json.loads((d/'before-interruption.json').read_text())
        out['lifecycle'][k]['exactColdReceiptEqual']=before==fresh
    if k=='synthetic':
        begin,end=[datetime.fromisoformat(sample(run,evt,'dispatch-pageshow')['at']) for evt in ['sub-begin','sub-end']]
        out['lifecycle'][k]['dispatchRoundTripMs']=round((end-begin).total_seconds()*1000)
    end=sample(cold,'end','fresh-process-playable')['data']
    out['lifecycle'][k]['coldPlayableClockDeltaMs']=end['after']['lastTick']-end['before']['lastTick']
probe=rows(life/'probe'/'events.jsonl')
out['probe']=[{k:r.get(k) for k in ['kind','step','hiddenDraws','voices','audio','visibility','observed','away','back','clock','error'] if k in r}
              for r in probe if r['kind'] in ['hidden','shown','success','failure','tab-visibility','page-crash','pageerror']]
(evidence/'summary.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')

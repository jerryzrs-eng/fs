"""Extract narrowly scoped, public-safe timing and signal evidence from original CI artifacts."""
import hashlib
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile

failed, control, kit = map(Path,sys.argv[1:4])
state_path = Path(sys.argv[4]) if len(sys.argv)>4 else None
def digest(data):
    return hashlib.sha256(data).hexdigest()
def host(z):
    prefix='artifacts/webkit-host/'
    return dict(faults=z.read(prefix+'kernel-faults.txt').decode().splitlines(),
                fatalSignals=[s.strip() for s in z.read(prefix+'kernel-signals.txt').decode().splitlines()
                              if 'sig=4 ' in s or 'sig=11 ' in s or 'mark_victim:' in s],
                memoryEvents=z.read(prefix+'memory-events.txt').decode(),
                started=z.read(prefix+'start').decode().strip())
def stamp(milliseconds):
    return datetime.fromtimestamp(milliseconds/1000,timezone.utc).isoformat(timespec='milliseconds')
with ZipFile(failed) as z, ZipFile(control) as classic, ZipFile(kit) as package:
    files=[n for n in z.namelist() if n.startswith('playwright-report/data/') and n.endswith('.zip')]
    assert len(files)==1
    trace=z.read(files[0])
    assert trace==package.read('equipment-crash/failed-equipment-trace.zip')
    out=dict(run=48317261838,attempt=1,job=148349906044,artifact=16293403444,classicArtifact=16293742137,
             artifactSha256=digest(failed.read_bytes()),traceSha256=digest(trace),matchesHandoffTrace=True,
             host=host(z),classicHost=host(classic),timeline=[])
    with ZipFile(io.BytesIO(trace)) as t:
        rows=[json.loads(line) for line in t.read('0-trace.trace').splitlines()]
        info=rows[0]
        epoch=info['wallTime']-info['monotonicTime']
        calls={}
        for row in rows:
            kind=row['type']
            if kind=='before':
                params=row.get('params',{})
                calls[row['callId']]=dict(method=row['method'],selector=params.get('selector'))
            if kind in ['before','after'] and row.get('callId','').startswith('call@') and int(row['callId'][5:])>=856:
                out['timeline'].append(dict(at=stamp(epoch+row.get('startTime',row.get('endTime'))),kind=kind,
                   call=row['callId'],**calls.get(row['callId'],{}),error=row.get('error',{}).get('message')))
            elif kind=='event' and row['method'] in ['crash','pageClosed']:
                out['timeline'].append(dict(at=stamp(epoch+row['time']),kind=row['method']))
        # The runner captured a complete read-only snapshot immediately before the failed click.
        encoded=next(r['result']['value'] for r in rows if r['type']=='after' and r.get('callId')=='call@868')
        def value(data):
            if 'o' in data:
                return {p['k']:value(p['v']) for p in data['o'] if p['v']!={'v':'undefined'}}
            if 'a' in data:
                return [value(v) for v in data['a']]
            for key in ['s','n','b']:
                if key in data:
                    return data[key]
            assert data=={'v':'null'}, data
            return None
        state=value(encoded)
        out['lastState']={'sourceCall':'call@868','schema':state['version'],'people':len(state['residents']),
                          'items':[{k:item.get(k) for k in ['kind','holderId']} for item in state['items']]}
        if state_path:
            state_path.write_text(json.dumps(state,ensure_ascii=False,separators=(',',':')))
        network=[json.loads(line)['snapshot'] for line in t.read('0-trace.network').splitlines()]
        out['runtimeEntries']=sorted({s['request']['url'].split('/')[-1] for s in network
                   if '/assets/index-' in s['request']['url'] and s['request']['url'].endswith('.js')})
print(json.dumps(out,indent=2,ensure_ascii=False))

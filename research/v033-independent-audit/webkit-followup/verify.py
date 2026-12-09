"""Verify the known observations for this fixed delivery and the accompanying evidence."""
import json
import hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
root=here/'results'
def load(path):return json.loads(path.read_text())
def journal(kind,phase):return [json.loads(l) for l in (root/kind/(phase+'.jsonl')).read_text().splitlines()]
def receipt(kind,phase,label):return next(r['data'] for r in journal(kind,phase) if r.get('name')==label and r['event']=='end')
ci=load(root/'ci-comparison.json')
assert [r['stats']['unexpected'] for r in ci['archives']]==[2,1,0]
for kind in ['native','synthetic','abrupt','drill/synthetic']:
    status=load(root/kind/'result.json')
    assert status['head']=='4a563b0f880d04b0443ddbb35d60ca769618b6e7'
    assert status['archiveSha256']=='5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182'
    assert status['fixtureSha256']==hashlib.sha256((here/'large96-save.json').read_bytes()).hexdigest()
    print(kind,status['exit'])
    if status['exit']['cold']==0:
        read=receipt(kind,'cold','fresh-process-database')
        assert (read['worker'],read['originalRoom'],read['savedRoom'])==('p337','r25','r39')
        assert (read['population'],read['rooms'],read['schema'])==(96,183,6)
        live=receipt(kind,'cold','fresh-process-playable')
        assert live['after']['lastTick']>live['before']['lastTick']
assert load(root/'abrupt/before-interruption.json')==receipt('abrupt','cold','fresh-process-database')
assert load(root/'native/result.json')['exit']=={'run':0,'cold':0}
events=receipt('native','run','native-back')['events']
assert any(r['e']=='pagehide' and r['trusted'] and r['persisted'] is False for r in events)
assert events[-1]['e']=='pageshow' and events[-1]['trusted'] and events[-1]['persisted'] is False
assert receipt('synthetic','run','resource-diagnostics')=={'chunks':0,'voices':0}
assert load(root/'synthetic/result.json')['exit']=={'run':1,'cold':0}
assert load(root/'drill/synthetic/result.json')['exit']=={'run':1,'cold':0}
sub=[e for e in journal('drill/synthetic','run') if e['event'].startswith('sub-')]
assert sub[-1]['event']=='sub-begin' and sub[-1]['name']=='dispatch-pageshow'
print('Validated the captured cases.')

"""Extract comparable cases and correlate trace documents with the delivered HTML."""
import argparse
import base64
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile
p=argparse.ArgumentParser()
p.add_argument('delivery',type=Path)
p.add_argument('output',type=Path)
p.add_argument('artifact',nargs='+',help='artifact ID=local ZIP')
args=p.parse_args()
def sha(data):return hashlib.sha256(data).hexdigest()
def content(z,name):return [json.loads(b) for b in z.read(name).splitlines()]
with ZipFile(args.delivery) as z: delivered=sha(z.read('index.html'))
result={'productionIndexSha256':delivered,'archives':[]}
for item in args.artifact:
    id,path=item.split('=',1)
    with ZipFile(path) as o:
        page=o.read('playwright-report/index.html')
        payload=re.search(rb'data:application/zip;base64,([A-Za-z0-9+/=]+)',page).group(1)
        with ZipFile(io.BytesIO(base64.b64decode(payload))) as index:
            rep=json.loads(index.read('report.json'))
        cases=[{'file':f['fileName'],'title':t['title'],'outcome':t['outcome'],'ms':t['duration']}
               for f in rep['files'] for t in f['tests']
               if f['fileName']=='presentation-parity.spec.ts' or f['fileName']=='recovery.spec.ts' and t['location']['line']==8]
        row={'artifact':int(id),'sha256':sha(Path(path).read_bytes()),'stats':rep['stats'],'cases':cases,'failures':[]}
        for n in sorted(x for x in o.namelist() if x.startswith('playwright-report/data/') and x.endswith('.zip')):
            with ZipFile(io.BytesIO(o.read(n))) as tr:
                steps=content(tr,'test.trace')
                failed=[v for v in steps if v.get('type')=='error']
                if not failed:continue
                rowTrace={'traceSha256':sha(o.read(n)),'error':re.sub(r'\x1b\[[0-9;]*m','',failed[0]['message']).splitlines()[0],
                          'stack':[(Path(e['file']).name,e['line']) for e in failed[0].get('stack',[])],'contexts':[]}
                for channel in sorted(k for k in tr.namelist() if k.endswith('-trace.network')):
                    ev=content(tr,channel.replace('.network','.trace'));net=content(tr,channel);cfg=ev[0]['options']
                    documents={};entry=set()
                    for v in net:
                        s=v['snapshot'];url=s['request']['url']
                        if re.search(r'/assets/index-[\w-]+\.js$',url):entry.add(url.split('/')[-1])
                        data=s['response']['content'];ref=data.get('_sha1')
                        if 'presentation=' not in url or not str(ref).endswith('html'):continue
                        h=sha(tr.read('resources/'+ref))
                        documents[url.partition('?')[2]]={'indexSha256':h,'matchesDelivered':h==delivered}
                    rowTrace['contexts'].append({'stream':channel,'documents':documents,'entry':sorted(entry),
                        'viewport':cfg.get('viewport'),'dpr':cfg.get('deviceScaleFactor')})
                row['failures'].append(rowTrace)
        result['archives'].append(row)
args.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')

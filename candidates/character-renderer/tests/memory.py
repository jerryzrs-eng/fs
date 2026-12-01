"""Sample Linux browser descendants of a running bench.mjs PID. Values in KiB."""
import json,sys,time
from pathlib import Path
pid=int(sys.argv[1]);start=time.time();samples=[]
dest=Path(__file__).with_name('memory.json')
while Path(f'/proc/{pid}').exists():
    tree={}
    for stat in Path('/proc').glob('[0-9]*/stat'):
        try:
            fields=stat.read_text().rsplit(')',1)[1].split()
            tree.setdefault(int(fields[1]),[]).append(int(stat.parent.name))
        except (OSError,ValueError,IndexError): pass
    queue=list(tree.get(pid,[]));rss=pss=count=0;engine=None
    while queue:
        child=queue.pop();queue.extend(tree.get(child,[]))
        try:
            directory=Path('/proc')/str(child)
            name=(directory/'cmdline').read_bytes()
            if b'chrome-headless-shell' in name or b'headless_shell' in name:engine='chromium'
            if b'MiniBrowser' in name or b'WebKitWebProcess' in name:engine='webkit'
            data=(directory/'smaps_rollup').read_text().splitlines()
            rss+=int(next(v for v in data if v.startswith('Rss:')).split()[1])
            pss+=int(next(v for v in data if v.startswith('Pss:')).split()[1]);count+=1
        except (OSError,ValueError,StopIteration):pass
    if engine and count:
        results=dest.with_name(engine+'.json')
        try:last=json.loads(results.read_text())['runs'][-1]
        except (FileNotFoundError,ValueError,IndexError):last={}
        samples.append(dict(second=round(time.time()-start,1),engine=engine,processes=count,rssKiB=rss,pssKiB=pss,
                            lastRun=last.get('label'),lastMode=last.get('mode')))
        dest.write_text(json.dumps(samples,indent=1)+'\n')
    time.sleep(4)

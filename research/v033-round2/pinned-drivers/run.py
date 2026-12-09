"""Run each life-cycle case on an isolated, reusable WebKit profile against the actual delivered ZIP."""
import argparse
import functools
import hashlib
import http.server
import json
from pathlib import Path
import os
import signal
import subprocess
import tempfile
import threading
import time
import zipfile

SHA='4a563b0f880d04b0443ddbb35d60ca769618b6e7'
ZIP='5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182'
FIXTURE='794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997'
p=argparse.ArgumentParser()
p.add_argument('tree',type=Path)
p.add_argument('out',type=Path)
p.add_argument('variants',nargs='*',choices=['native','synthetic','abrupt'],default=['native','synthetic'])
a=p.parse_args()
tree=a.tree.resolve();out=a.out.resolve();here=Path(__file__).resolve().parent
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=tree,text=True).strip()==SHA
assert not subprocess.check_output(['git','status','--porcelain','--untracked-files=no'],cwd=tree)
archive=tree/'delivery/ridgepost-v0.3.3-production.zip';fixture=here/'large96-save.json'
assert hashlib.sha256(archive.read_bytes()).hexdigest()==ZIP
assert hashlib.sha256(fixture.read_bytes()).hexdigest()==FIXTURE
out.mkdir(parents=True,exist_ok=True)
class Serve(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
def stop_tree(proc):
    parents={}
    for stat in Path('/proc').glob('[0-9]*/stat'):
        try:
            pid,rest=stat.read_text().split(' (',1)
            ppid=int(rest.rsplit(') ',1)[1].split()[1])
            parents.setdefault(ppid,[]).append(int(pid))
        except (OSError,ValueError,IndexError): pass
    def terminate(pid):
        for child in parents.get(pid,[]): terminate(child)
        try: os.kill(pid,signal.SIGKILL)
        except ProcessLookupError: pass
    terminate(proc.pid)
with tempfile.TemporaryDirectory(prefix='v033-followup-') as tmp:
    root=Path(tmp)
    with zipfile.ZipFile(archive) as z:z.extractall(root/'fs')
    (root/'reader.html').write_text('<!doctype html><title>Audit reader</title><p>Read-only audit document.</p>')
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Serve,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin='http://127.0.0.1:'+str(server.server_port)
    failures=[]
    try:
        for variant in a.variants:
            folder=out/variant;folder.mkdir(exist_ok=False)
            profile=root/('profile-'+variant);epoch=str(int(time.time()*1000));codes={}
            for op,limit in [('run',265),('cold',65)]:
                with (folder/(op+'.log')).open('w') as log:
                    proc=subprocess.Popen(['node',here/'case.mjs',op,variant,origin,profile,folder,fixture,epoch],
                                          cwd=tree,stdout=log,stderr=log,start_new_session=True)
                    try:
                        if variant=='abrupt' and op=='run':
                            deadline=time.monotonic()+100
                            while proc.poll() is None and time.monotonic()<deadline:
                                events=folder/'run.jsonl'
                                if events.exists() and '"event":"ready-for-interruption"' in events.read_text():
                                    stop_tree(proc);proc.wait();codes[op]='intentional termination after commit';break
                                time.sleep(.2)
                        if op not in codes: codes[op]=proc.wait(timeout=limit)
                    except subprocess.TimeoutExpired:
                        stop_tree(proc);proc.wait();codes[op]='outer deadline'
            result={'head':SHA,'archiveSha256':ZIP,'fixtureSha256':FIXTURE,'variant':variant,'exit':codes,
                    'webkitComplexText':os.environ.get('WEBKIT_FORCE_COMPLEX_TEXT'),'webkitBinary':os.environ.get('WEBKIT_BINARY')}
            (folder/'result.json').write_text(json.dumps(result,indent=2)+'\n')
            print(variant,codes,flush=True)
            expected='intentional termination after commit' if variant=='abrupt' else 0
            if codes['run']!=expected or codes['cold']!=0:
                failures.append(variant)
    finally: server.shutdown();server.server_close()

if failures:
    raise SystemExit('Failed cases: '+', '.join(failures))

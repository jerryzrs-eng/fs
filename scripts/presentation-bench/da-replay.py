"""Replay the pinned independent auditor's cases against the packaged commit in this checkout."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile

AUDIT = '69cbe47b533dc800a76d87276bfd4cb0baf1589b'
BASE = '4a563b0f880d04b0443ddbb35d60ca769618b6e7'
BASE_ZIP = '5bacc9173b7520a494e65ac5884dbd19c57c9a1d304c53e4dafdce8e0d748182'
KIT = 'e4206e66f9e81757b9fe049b09afd0eae3c2375a9ede0e0622a24ae2ec4ae6a2'
SAVE = '794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('method', choices=['synthetic', 'native', 'abrupt', 'soak', 'probe'])
parser.add_argument('output',type=Path)
parser.add_argument('--mode', choices=['v2','classic'], default='v2')
parser.add_argument('--minutes',type=int,default=15)
parser.add_argument('--disable',default='')
args = parser.parse_args()
tree = Path.cwd()
head = subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
manifest = json.loads(Path('delivery/v0.3.3-unified.json').read_text())
package = tree/'delivery'/manifest['production']['filename']
digest = sha256(package.read_bytes()).hexdigest()
assert digest == manifest['production']['sha256']
data = subprocess.check_output(['git','show',AUDIT+':research/v033-independent-audit/archives/v0.3.3-webkit-followup-4a563b0.zip'])
assert sha256(data).hexdigest() == KIT
env = {**os.environ, 'BENCH_ZIP':str(package),'BENCH_MODES':args.mode,'BENCH_MINUTES':str(args.minutes)}
output = args.output.resolve()
output.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as directory:
    kit = Path(directory)
    with ZipFile(BytesIO(data)) as z:
        for name in ['large96-save.json','case.mjs','run.py','earlier_bench.py']:
            (kit/name).write_bytes(z.read('v0.3.3-webkit-followup-4a563b0/'+name))
    save = kit/'large96-save.json'
    assert sha256(save.read_bytes()).hexdigest() == SAVE
    (output/'input.json').write_text(json.dumps(dict(head=head,source=manifest['source'],package=digest,
        audit=AUDIT,kit=KIT,fixture=SAVE,method=args.method,mode=args.mode,minutes=args.minutes,disabled=args.disable),indent=2)+'\n')
    if args.method in ['synthetic','native','abrupt']:
        # Rebind only the audit driver's expected package and head. Keep case.mjs byte-identical.
        script = kit/'run.py'
        script.write_text(script.read_text().replace(BASE,head).replace(BASE_ZIP,digest))
        subprocess.run(['python3',script,tree,output,args.method],env=env,check=True)
    elif args.method == 'soak':
        # earlier_bench.py expects dist. Use a clean worktree or verify its existing contents.
        dist = tree/'dist'
        with ZipFile(package) as z:
            if not dist.exists():
                z.extractall(dist)
            assert set(z.namelist()) == {p.relative_to(dist).as_posix() for p in dist.rglob('*') if p.is_file()}
            assert all((dist/name).read_bytes()==z.read(name) for name in z.namelist())
        # #32 generates its 96-person input. Verify those exact bytes before feeding them to the UI.
        script = kit/'earlier_bench.py'
        patch = """    src=replace(src, 'const seed = JSON.parse(builds[population]).state',
                "assert.equal(createHash('sha256').update(builds[population]).digest('hex'), '"+SAVE+"'); const seed = JSON.parse(builds[population]).state")
"""
        code = script.read_text()
        assert code.count('    run.write_text(src)') == 1
        script.write_text(code.replace('    run.write_text(src)',patch.replace('"+SAVE+"', SAVE)+'    run.write_text(src)'))
        subprocess.run(['python3',script,tree,head,'webkit','soak',output],env=env,check=True)
    else:
        dist = kit/'dist'
        with ZipFile(package) as z:
            z.extractall(dist)
        if digest != BASE_ZIP:
            env['STABILITY_FIXED']='1'
        subprocess.run(['node','scripts/presentation-bench/stability.mjs',dist,output,save,args.mode,
                        str(args.minutes),args.disable],env=env,check=True)

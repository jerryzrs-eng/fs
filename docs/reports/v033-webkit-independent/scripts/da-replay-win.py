"""Windows-compatible wrapper for the pinned DA lifecycle replay.

It keeps the original audit driver byte-identical except for:
  1. rebind SHA/ZIP to the worktree under test (same rebinding as da-replay.py);
  2. replace the Linux /proc+SIGKILL process-tree stopper with taskkill /F /T.
"""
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
parser.add_argument('method', choices=['native', 'synthetic', 'abrupt'])
parser.add_argument('output', type=Path)
args = parser.parse_args()
tree = Path.cwd()
head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
manifest = json.loads(Path('delivery/v0.3.3-unified.json').read_text())
package = tree / 'delivery' / manifest['production']['filename']
digest = sha256(package.read_bytes()).hexdigest()
assert digest == manifest['production']['sha256']
data = subprocess.check_output(['git', 'show', AUDIT + ':research/v033-independent-audit/archives/v0.3.3-webkit-followup-4a563b0.zip'])
assert sha256(data).hexdigest() == KIT
env = {**os.environ, 'BENCH_ZIP': str(package), 'BENCH_MODES': 'v2', 'BENCH_MINUTES': '3'}
output = args.output.resolve()
output.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as directory:
    kit = Path(directory)
    with ZipFile(BytesIO(data)) as z:
        for name in ['large96-save.json', 'case.mjs', 'run.py', 'earlier_bench.py']:
            (kit / name).write_bytes(z.read('v0.3.3-webkit-followup-4a563b0/' + name))
    save = kit / 'large96-save.json'
    assert sha256(save.read_bytes()).hexdigest() == SAVE
    (output / 'input.json').write_text(json.dumps(dict(head=head, source=manifest['source'], package=digest,
        audit=AUDIT, kit=KIT, fixture=SAVE, method=args.method), indent=2) + '\n')
    script = kit / 'run.py'
    code = script.read_text().replace(BASE, head).replace(BASE_ZIP, digest)
    start = code.index('def stop_tree(proc):')
    end = code.index('with tempfile.TemporaryDirectory')
    code = code[:start] + "def stop_tree(proc):\n    subprocess.run(['taskkill','/F','/T','/PID',str(proc.pid)], check=False)\n" + code[end:]
    script.write_text(code)
    subprocess.run(['python3', script, tree, output, args.method], env=env, check=True)

"""Build the opt-in lab worker. Cache names include the worker scope and content hash."""
import hashlib,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
files=sorted([*root.glob('*.html'),*root.glob('*.css'),*root.glob('*.webmanifest'),root/'catalog.json',
              *[root/name for name in ('lab.js','demo.js','shared.js')],*root.glob('runtime/*.js'),
              *root.glob('art/*'),*root.glob('assets/*')])
digest=hashlib.sha256()
for p in files: digest.update(p.name.encode()+p.read_bytes())
head='const revision='+json.dumps(digest.hexdigest()[:16])+'\nconst files='+json.dumps([str(p.relative_to(root)) for p in files],indent=2)+'\n'
(root/'offline.js').write_text(head+(root/'source/worker.txt').read_text())

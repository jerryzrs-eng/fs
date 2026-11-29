"""Package the verified dist directory for a static HTTPS host."""
import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--variant', choices=['qa', 'production'])
parser.add_argument('--rc', action='store_true', help='Name a QA or production release candidate')
args = parser.parse_args()
variant = args.variant
if args.rc and not variant:
    parser.error('--rc requires --variant')
dist = root / ('dist-test-console' if variant == 'qa' else 'dist')
version = json.loads((root / 'package.json').read_text())['version']
for required in ['index.html', 'sw.js', 'manifest.webmanifest']:
    if not (dist / required).is_file():
        raise SystemExit('Run npm run build before packaging')

suffix = ('-rc' if args.rc else '') + (f'-{variant}' if variant else '')
archive = root / 'delivery' / f'ridgepost-v{version}{suffix}.zip'
archive.parent.mkdir(exist_ok=True)
with ZipFile(archive, 'w') as bundle:
    for path in sorted(p for p in dist.rglob('*') if p.is_file()):
        entry = ZipInfo(path.relative_to(dist).as_posix(), (1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
print(archive.relative_to(root), archive.stat().st_size, 'bytes')

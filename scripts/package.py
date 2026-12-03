"""Package the verified dist directory for a static HTTPS host."""
import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--variant', choices=['qa', 'production'])
parser.add_argument('--rc', action='store_true', help='Name a QA or production release candidate')
parser.add_argument('--label', help='Additional lowercase filename label for an isolated test delivery')
parser.add_argument('--out-dir', type=Path, default=root / 'delivery')
args = parser.parse_args()
if args.label and not all(c in 'abcdefghijklmnopqrstuvwxyz0123456789-' for c in args.label):
    parser.error('--label accepts only lowercase letters, digits and hyphens')
variant = args.variant
if args.rc and not variant:
    parser.error('--rc requires --variant')
dist = root / ('dist-test-console' if variant == 'qa' else 'dist')
version = json.loads((root / 'package.json').read_text())['version']
for required in ['index.html', 'sw.js', 'manifest.webmanifest']:
    if not (dist / required).is_file():
        raise SystemExit('Run npm run build before packaging')

suffix = (f'-{args.label}' if args.label else '') + ('-rc' if args.rc else '') + (f'-{variant}' if variant else '')
archive = args.out_dir.resolve() / f'ridgepost-v{version}{suffix}.zip'
archive.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(archive, 'w') as bundle:
    for path in sorted(p for p in dist.rglob('*') if p.is_file()):
        entry = ZipInfo(path.relative_to(dist).as_posix(), (1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
print(archive, archive.stat().st_size, 'bytes')

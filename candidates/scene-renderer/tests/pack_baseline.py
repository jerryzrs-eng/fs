"""Wrap exact, unmodified npm run build output in a portable local reference."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, sys

lab = Path(__file__).resolve().parents[1]
dist = Path(sys.argv[1]).resolve()
assert (dist / 'sw.js').exists() and (dist / 'manifest.webmanifest').exists()
out = lab / 'baseline' / 'v031.zip'
out.parent.mkdir(exist_ok=True)
with ZipFile(out, 'w') as archive:
    for path in sorted(dist.rglob('*')):
        if path.is_file():
            entry = ZipInfo(path.relative_to(dist).as_posix(), (2020, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(out) as archive:
    assert all(archive.read(name) == (dist / name).read_bytes() for name in archive.namelist())
    print(len(archive.namelist()), hashlib.sha256(out.read_bytes()).hexdigest())

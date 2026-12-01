"""Deterministic offline archive. The checksum is a sidecar, so it can verify the ZIP itself."""
import argparse, hashlib
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
out = parser.parse_args().output.resolve()
if root in out.parents and out.parent != root / 'delivery':
    raise SystemExit('请选择 delivery 或实验目录以外的输出路径')
out.parent.mkdir(parents=True, exist_ok=True)
files = sorted(p for p in root.rglob('*') if p.is_file() and '__pycache__' not in p.parts
               and 'delivery' not in p.relative_to(root).parts and p.name != 'SHA256SUMS' and not any(t.startswith('.') for t in p.relative_to(root).parts))
with ZipFile(out, 'w') as archive:
    for p in files:
        info = ZipInfo('scene-renderer/' + p.relative_to(root).as_posix(), (2020, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, p.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(out) as archive:
    assert archive.testzip() is None
digest = hashlib.sha256(out.read_bytes()).hexdigest()
out.with_suffix('.zip.sha256').write_text(f'{digest}  {out.name}\n')
print(f'{len(files)} files · {out.stat().st_size} bytes · {digest}')

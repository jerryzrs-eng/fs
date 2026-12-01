"""Package the standalone laboratory, source, evidence and reports with stable ZIP metadata."""
import argparse,hashlib
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('output',type=Path)
out=parser.parse_args().output
allow={'.html','.js','.css','.json','.mjs','.py','.svg','.md','.txt','.png','.mp4'}
files=sorted(p for p in root.rglob('*') if p.is_file() and p.suffix in allow and '__pycache__' not in p.parts)
with ZipFile(out,'w') as archive:
    for p in files:
        info=ZipInfo('character-renderer/'+p.relative_to(root).as_posix(),(2020,1,1,0,0,0))
        info.external_attr=0o100644<<16
        info.create_system=3
        data=p.read_bytes()
        if p.suffix not in {'.mp4','.png'}: data=data.replace(b'\r\n',b'\n')
        archive.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=9)
digest=hashlib.sha256(out.read_bytes()).hexdigest()
out.with_suffix('.zip.sha256').write_text(f'{digest}  {out.name}\n')
print(f'{len(files)} files · {out.stat().st_size} bytes · {digest}')

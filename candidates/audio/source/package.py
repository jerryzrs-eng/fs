"""Build a byte-reproducible standalone ZIP; exclude output and the accompanying checksum."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('output',type=Path)
args=parser.parse_args()
files=sorted(p for p in root.rglob('*') if p.is_file()
             and p.suffix in {'.md','.ts','.mjs','.js','.json','.html','.webmanifest','.css','.svg','.png',
                              '.wav','.flac','.txt','.py'} and '__pycache__' not in p.parts)
with ZipFile(args.output,'w') as archive:
    for path in files:
        name='audio/'+path.relative_to(root).as_posix()
        info=ZipInfo(name,(2020,1,1,0,0,0))
        info.external_attr=0o100644<<16
        info.create_system=3
        archive.writestr(info,path.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
digest=hashlib.sha256(args.output.read_bytes()).hexdigest()
args.output.with_suffix('.zip.sha256').write_text(f'{digest}  {args.output.name}\n')
print(f'{len(files)} files · {args.output.stat().st_size} bytes · {digest}')

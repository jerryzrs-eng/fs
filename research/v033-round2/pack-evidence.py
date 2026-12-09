"""Make the independent evidence portable and byte-reproducible, including the exact runner recipes."""
import hashlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

here=Path(__file__).resolve().parent
repo=here.parent.parent
folder=here/'archives'
folder.mkdir(exist_ok=True)
files=[p for p in here.rglob('*') if p.is_file() and folder not in p.parents and '__pycache__' not in p.parts]
files.extend(repo/'.github'/'workflows'/n for n in ['da-v033-round2.yml','da-v033-round2-visibility.yml'])
output=folder/'v033-round2-independent.zip'
lines=[]
def sha(d):
    return hashlib.sha256(d).hexdigest()
def add(archive,name,data):
    member=ZipInfo(name,date_time=(2026,1,1,0,0,0))
    member.create_system=3
    member.external_attr=0o100644<<16
    archive.writestr(member,data,compress_type=ZIP_DEFLATED,compresslevel=9)
with ZipFile(output,'w') as archive:
    for path in sorted(files):
        name=path.relative_to(repo).as_posix()
        data=path.read_bytes()
        add(archive,name,data)
        lines.append(f'{sha(data)}  {name}\n')
    add(archive,'SHA256SUMS',''.join(lines).encode())
(folder/'SHA256SUMS').write_text(f'{sha(output.read_bytes())}  {output.name}\n')

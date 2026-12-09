"""Create the offline audit kit and verify every archived file."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

p = argparse.ArgumentParser()
p.add_argument("output",type=Path)
dest=p.parse_args().output.resolve()
root=Path(__file__).resolve().parent
if dest.is_relative_to(root):
    raise SystemExit("Choose an output directory outside the audit kit")
dest.mkdir(exist_ok=True,parents=True)
name="v0.3.3-independent-audit-4a563b0"
target=dest/(name+".zip")
def digest(data):
    return hashlib.sha256(data).hexdigest()
files=sorted(f for f in root.rglob("*") if f.is_file() and f.name!="SHA256SUMS"
             and "__pycache__" not in f.parts and "browser-artifacts" not in f.parts)
manifest="".join(digest(f.read_bytes())+"  "+f.relative_to(root).as_posix()+"\n" for f in files)
(root/"SHA256SUMS").write_text(manifest)
with ZipFile(target,"w",ZIP_DEFLATED,compresslevel=6) as archive:
    for f in sorted([*files,root/"SHA256SUMS"]):
        entry=ZipInfo(name+"/"+f.relative_to(root).as_posix(),date_time=(2026,12,3,0,0,0))
        entry.external_attr=(0o100755 if f.suffix==".sh" else 0o100644)<<16
        archive.writestr(entry,f.read_bytes(),compress_type=ZIP_DEFLATED)
with ZipFile(target) as archive:
    assert archive.testzip() is None
    for line in manifest.splitlines():
        sha,path=line.split("  ",1)
        assert digest(archive.read(name+"/"+path))==sha,path
sha=digest(target.read_bytes())
target.with_suffix(".zip.sha256").write_text(sha+"  "+target.name+"\n")
print(sha,target.stat().st_size,len(files))

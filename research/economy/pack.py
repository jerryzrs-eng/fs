"""Package playable offline files, executable batch code, evidence and reports deterministically."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED, ZIP_DEFLATED
import hashlib
import os

root=Path(__file__).resolve().parent
name="economy-lab-v031-offline.zip"
entries=[]
for p in root.rglob("*"):
    if p.is_file() and not any(part.startswith(".") or part=="__pycache__" for part in p.relative_to(root).parts):
        if p.name not in {name,"SHA256SUMS",name+".tmp"}:
            entries.append(p)
with ZipFile(root/(name+".tmp"),"w") as archive:
    for p in sorted(entries):
        item=ZipInfo(p.relative_to(root).as_posix(),(2026,1,1,0,0,0))
        item.external_attr=0o100644<<16
        archive.writestr(item,p.read_bytes(),compress_type=ZIP_STORED if p.suffix in {".gz",".png"} else ZIP_DEFLATED)
os.replace(root/(name+".tmp"),root/name)
digest=hashlib.sha256((root/name).read_bytes()).hexdigest()
(root/"SHA256SUMS").write_text(f"{digest}  {name}\n")
print(f"{digest}  {name}")

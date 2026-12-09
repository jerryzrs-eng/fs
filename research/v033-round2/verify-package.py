"""Check immutable evidence, independent input, and every file of the two clean rebuilds."""
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

kit, delivery_tree, build_tree = map(Path, sys.argv[1:])
evidence = 'a5566ce5b84e0937e1c8e326aec9a2ef4fc92393'
source = 'a33e38aa661b3c7935d1f76b0c82053e23c4df48'
history = '69cbe47b533dc800a76d87276bfd4cb0baf1589b'
historic_name = 'v0.3.3-webkit-followup-4a563b0'
def digest(data):
    return hashlib.sha256(data).hexdigest()

def git(tree, *args):
    return subprocess.check_output(['git','-C',tree,*args])

assert git(build_tree,'rev-parse','HEAD').decode().strip() == source
assert not git(build_tree,'status','--porcelain','--untracked-files=no')
assert git(delivery_tree,'rev-parse','HEAD').decode().strip() == evidence
kit_hash = digest(kit.read_bytes())
assert kit_hash == 'f8c1166510e39af02bfa7a467b4e9ad77c0f49adb6f4fb060ae524ad84b02368'
receipt = dict(kitSha256=kit_hash, evidence=evidence,source=source,builds={})
archived = git(delivery_tree,'show',history+':research/v033-independent-audit/archives/'+historic_name+'.zip')
assert digest(archived)=='e4206e66f9e81757b9fe049b09afd0eae3c2375a9ede0e0622a24ae2ec4ae6a2'
with ZipFile(kit) as packed, ZipFile(io.BytesIO(archived)) as old:
    assert packed.testzip() is None
    names = packed.namelist()
    assert len(names)==len(set(names))
    listed = {}
    for line in packed.read('SHA256SUMS').decode().splitlines():
        sha, name = line.split('  ',1)
        assert name not in listed and digest(packed.read(name))==sha, name
        listed[name]=sha
    assert set(listed) == set(names)-{'SHA256SUMS'}
    receipt['verifiedManifestEntries']=len(listed)
    receipt['originalInputs']={}
    for name in ['large96-save.json','case.mjs']:
        data=packed.read('da-input/'+name)
        assert data==old.read(historic_name+'/'+name)
        receipt['originalInputs'][name]=digest(data)
    manifest_name='delivery/v0.3.3-unified.json'
    assert packed.read(manifest_name)==git(delivery_tree,'show',evidence+':'+manifest_name)
    manifest=json.loads(packed.read(manifest_name))
    assert manifest['source']==source
    for mode, dirname in [('production','dist'), ('qa','dist-test-console')]:
        row=manifest[mode]
        path='delivery/'+row['filename']
        raw=packed.read(path)
        assert digest(raw)==row['sha256'] and len(raw)==row['bytes'] and raw==git(delivery_tree,'show',evidence+':'+path)
        with ZipFile(io.BytesIO(raw)) as z:
            root=build_tree/dirname
            assert len(set(z.namelist()))==len(z.namelist())==row['files']
            assert {p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}==set(z.namelist())
            for n in z.namelist():
                assert z.read(n)==(root/n).read_bytes(), n
            assert digest(z.read(row['entry'].removeprefix('./')))==row['entrySha256']
        receipt['builds'][mode]={**row,'allRebuiltFilesByteIdentical':True}
print(json.dumps(receipt,indent=2))

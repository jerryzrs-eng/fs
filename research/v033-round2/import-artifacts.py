"""Mirror the independent Actions evidence. Verify each archive against GitHub's recorded digest."""
import argparse
from hashlib import sha256
import json
from pathlib import Path, PurePosixPath
import subprocess
from zipfile import ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archives',type=Path,help='Directory of da-r2-*.zip. Missing archives are fetched using gh.')
parser.add_argument('--partial',action='store_true',help='Import already downloaded artifacts only.')
args=parser.parse_args()
root=Path(__file__).resolve().parent/'evidence'/'independent-ci'
repo='jerryzrs-eng/fs'
runs=[48363368362,48364024701,48364444525]
args.archives.mkdir(parents=True,exist_ok=True)
index=[]
for run in runs:
    api=f'repos/{repo}/actions/runs/{run}'
    jobs=json.loads(subprocess.check_output(['gh','api',api+'/jobs?per_page=50']))['jobs']
    for art in json.loads(subprocess.check_output(['gh','api',api+'/artifacts?per_page=50']))['artifacts']:
        key=art['name'].removeprefix('da-r2-')
        if key=='gtk' and run==48364024701:
            key='gtk-host-first'
        jobname='gtk' if key=='gtk-host-first' else key
        job=next(j for j in jobs if j['name'].endswith('('+jobname+')'))
        name='da-r2-'+key+'.zip'
        archive=args.archives/name
        if not archive.is_file():
            if args.partial:
                continue
            with archive.open('wb') as f:
                subprocess.run(['gh','api',f"repos/{repo}/actions/artifacts/{art['id']}/zip"],stdout=f,check=True)
        assert 'sha256:'+sha256(archive.read_bytes()).hexdigest()==art['digest'],name
        output=root/key
        output.mkdir(parents=True,exist_ok=True)
        with ZipFile(archive) as z:
            for n in z.namelist():
                relative=PurePosixPath(n)
                assert not relative.is_absolute() and '..' not in relative.parts
                if n.endswith('/'):
                    continue
                target=output/relative
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes(z.read(n))
        index.append(dict(case=key,run=run,job=job['id'],url=job['html_url'],result=job['conclusion'],
                          start=job['started_at'],end=job['completed_at'],artifact=art['id'],archiveSha256=art['digest'][7:]))
if not args.partial:
    assert {i['case'] for i in index}=={'v2-1','v2-2','v2-3','classic','equipment','gtk-host-first','gtk','landscape-webkit','landscape-chromium'}
(root/'index.json').write_text(json.dumps(sorted(index,key=lambda v:v['case']),indent=2)+'\n')

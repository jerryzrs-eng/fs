"""Record the clean checked-out source and production entry bundle used for a measurement."""
import hashlib,json,platform,re,sys,subprocess
from pathlib import Path

tree=Path(sys.argv[1]).resolve()
sha=sys.argv[2]
def run(*cmd):
    return subprocess.check_output(cmd,cwd=tree,text=True).strip()
assert run('git','rev-parse','HEAD')==sha
assert not run('git','status','--porcelain','--untracked-files=no')
entry=re.search(r'<script[^>]+src="([^"]+)"',(tree/'dist/index.html').read_text()).group(1)
src=tree/'dist'/entry.lstrip('./')
h=lambda data:hashlib.sha256(data).hexdigest()
record={'source':sha,'entry':entry,'sha256':h(src.read_bytes()),'lock':h((tree/'package-lock.json').read_bytes()),
        'node':run('node','-v'),'npm':run('npm','-v'),'playwright':run('node','-p',"require('playwright/package.json').version"),
        'os':platform.freedesktop_os_release().get('PRETTY_NAME'),'kernel':platform.release(),'arch':platform.machine(),
        'cpuQuota':Path('/sys/fs/cgroup/cpu.max').read_text().strip(),
        'memoryLimit':Path('/sys/fs/cgroup/memory.max').read_text().strip()}
Path(sys.argv[3]).write_text(json.dumps(record,indent=2)+'\n')

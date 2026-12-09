"""Exercise the candidate's own browser regressions, retiring the temporary config."""
import json, os, socket, subprocess, sys, tempfile
from pathlib import Path
tree=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
names=['presentation-parity','presentation-audio','defense','economy-recovery','raid-rescue','raid-visuals']
if os.environ.get('AUDIT_CI_REPLAY'): names=['animation-system']
if os.environ.get('AUDIT_FINAL_PARITY'): names=['presentation-parity']
files=[tree/'tests/browser'/(n+'.spec.ts') for n in names]
missing=[f.name for f in files if not f.exists()]
if missing: print('Missing named upstream coverage; check renamed suites:',', '.join(missing), flush=True)
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
with tempfile.TemporaryDirectory(prefix='.audit-playwright-',dir=tree) as tmp:
    path=Path(tmp)/'accept.config.ts'
    path.write_text(f"""
import base from '../playwright.config'
export default {{...base, testDir:{json.dumps(str(tree/'tests/browser'))},
  outputDir:{json.dumps(str(out/'browser-artifacts'))},
  reporter:[['list'],['json',{{outputFile:{json.dumps(str(out/'browser-suite.json'))}}}]],
  use:{{...base.use,baseURL:'http://127.0.0.1:{port}'}},workers:1,
  webServer:{{command:'npm run preview -- --host 127.0.0.1 --port {port} --strictPort',
    cwd:{json.dumps(str(tree))},url:'http://127.0.0.1:{port}',reuseExistingServer:false}},
  projects:base.projects?.map(project=>({{...project,
    use:{{...project.use,...(project.use?.browserName==='webkit' && process.env.WEBKIT_BINARY ?
      {{launchOptions:{{executablePath:process.env.WEBKIT_BINARY}}}}:{{}})}}}}))
}}
""")
    select=['--project=desktop-chromium','--project=landscape-webkit']
    if os.environ.get('AUDIT_CI_REPLAY'):
        select=['--project=landscape-webkit','--grep=居民行为状态机与七维训练','--repeat-each=3']
    if os.environ.get('AUDIT_FINAL_PARITY'):
        select=['--project=landscape-webkit','--grep=双表现层逐字段：外袭攻门','--repeat-each=2']
    probe=None
    if os.environ.get('AUDIT_FORCE_MODE'):
        assert os.environ.get('AUDIT_CI_REPLAY') and len(files)==1
        mode=os.environ['AUDIT_FORCE_MODE']
        assert mode in ('classic','v2')
        source=files[0].read_text()
        start="await page.goto('/population-preview.html?qa=1')"
        assert source.count(start)==1
        replacement=f"""await page.goto('/population-preview.html?qa=1&presentation={mode}')
  await expect.poll(() => page.evaluate(() => {{
    const actors=JSON.parse(document.querySelector<HTMLElement>('#world')?.dataset.layout || '{{}}').anims || {{}}
    const list=Object.values(actors) as {{modular:boolean}}[]
    return list.length>0 && list.some(actor=>actor.modular) === {str(mode=='v2').lower()}
  }}), {{timeout:25000}}).toBe(true)"""
        with tempfile.NamedTemporaryFile('w',prefix='audit-explicit-',suffix='.spec.ts',dir=tree/'tests/browser',delete=False) as f:
            f.write(source.replace(start,replacement))
            probe=Path(f.name)
        files=[probe]
    try:
        rc=subprocess.call([tree/'node_modules/.bin/playwright','test','--config',path,
                       *select,*[f.name for f in files if f.exists()]],
                       cwd=tree) if len(missing)<len(files) else 2
    finally:
        if probe: probe.unlink(missing_ok=True)
sys.exit(rc or int(bool(missing)))

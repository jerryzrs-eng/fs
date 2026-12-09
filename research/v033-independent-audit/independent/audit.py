"""Black-box audit of git archive <full SHA>. No overlays in production sources."""
import argparse
import gzip
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile

research = 'a81e881a92107ad7b3a680c7f52d203c2e5eca87'
defense = '9182d7eba3eee76d3717deb805e812dcfc2d5173'
fixture_ref = '4b71a0a28dd8fad088a348afbed76cbd792c7230'
ap = argparse.ArgumentParser()
ap.add_argument('repo', type=Path)
ap.add_argument('sha')
ap.add_argument('out', type=Path)
ap.add_argument('--deps', type=Path, help='compatible locked node_modules directory')
role=ap.add_mutually_exclusive_group()
role.add_argument('--defense-control', action='store_true')
role.add_argument('--economy-control', action='store_true')
args = ap.parse_args()
repo, out = args.repo.resolve(), args.out.resolve()
deps = (args.deps or repo/'node_modules').resolve()
assert re.fullmatch('[0-9a-f]{40}',args.sha)
if args.defense_control:
    assert args.sha == defense
if args.economy_control:
    assert args.sha == 'c73fc6df148d1cf83972395ce46f4fd41259ee49'
out.mkdir(parents=True,exist_ok=True)
def git(*a):
    return subprocess.check_output(['git',*a],cwd=repo)
def source(ref,name):
    return git('show',ref+':'+name).decode()
def research_file(name):
    return source(research,'research/defense-balance/'+name)
def replace(s,a,b):
    assert s.count(a)==1,a
    return s.replace(a,b)
status = {}
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    with tarfile.open(fileobj=io.BytesIO(git('archive',args.sha,'src','tests/fixtures'))) as t:
        t.extractall(root,filter='data')
    testdir=root/'research'/'audit'
    cache=testdir/'.cache'
    cache.mkdir(parents=True)
    (root/'node_modules').symlink_to(deps)
    (testdir/'results').mkdir()
    modules=['systems/game','systems/raids','systems/combat','storage/codec','storage/save','config/balance','systems/people']
    if args.economy_control:
        modules.remove('systems/raids')
    entry=root/'entry.ts'
    entry.write_text('\n'.join(f"export * from './src/{m}'" for m in modules))
    bundle=cache/'model.mjs'
    subprocess.run([deps/'.bin/esbuild',entry,'--bundle','--platform=node','--format=esm','--outfile='+str(bundle)],check=True)
    def run(group, cmd):
        proc=subprocess.run(cmd,cwd=testdir,capture_output=True,text=True)
        (out/(group+'.log')).write_text(proc.stdout+proc.stderr)
        status[group]=proc.returncode
        return proc.returncode
    if not args.defense_control:
        (testdir/'economy.mjs').write_bytes(Path(__file__).with_name('economy.mjs').read_bytes())
        run('economy',['node','economy.mjs',out/'receipts.json'])
        if args.economy_control:
            (out/'status.json').write_text(json.dumps({'sha':args.sha,'economyControl':True,'exitCodes':status},indent=2)+'\n')
            raise SystemExit(int(any(status.values())))
        if not status['economy']:
            ref=Path(__file__).resolve().parent/'evidence/economy-control/receipts.json'
            status['receipts-identical']=int(json.loads((out/'receipts.json').read_text())!=json.loads(ref.read_text()))
        (testdir/'checks.mjs').write_text(research_file('checks.mjs'))
        run('prior-contract',['node','checks.mjs',bundle,out/'prior-contract.json'])
        run('model',['node',Path(__file__).with_name('model.mjs').resolve(),bundle,
                     deps/'fake-indexeddb/auto/index.mjs',args.sha,out])
    fixture=source(fixture_ref,'research/survival-balance/stress.mjs')
    (cache/'fixture.mjs').write_text("import * as g from './model.mjs';import assert from 'node:assert/strict';\n"+
                                     fixture[fixture.index('const templates'):fixture.index('function trial')])
    (testdir/'design.mjs').write_text(research_file('design.mjs'))
    (testdir/'scheduler.mjs').write_bytes(Path(__file__).with_name('scheduler.mjs').read_bytes())
    if not run('scheduler',['node','scheduler.mjs',out/'natural.json']) and not args.defense_control:
        reference=Path(__file__).resolve().parent/'evidence/defense-control/natural.json'
        status['scheduler-identical']=int(json.loads((out/'natural.json').read_text())!=json.loads(reference.read_text()))
    for group in ['timing','stress']:
        s=research_file(group+'.mjs')
        if group=='timing':
            s=replace(s,'k <= 32','k <= 4')
            s=replace(s,'[0, 45, 55, 10000]','[0, 55, 10000]')
            name='timing.json'
        else:
            s=replace(s,'const rows = cases.flatMap','''const chosen = cases.filter(c =>
              c.n===18 && c.hp===20 && c.weapon===weapons[0] && c.kits===0 && c.rest===0 && c.count===3 &&
              ((c.guards===0 && c.delay===10000 && c.level===1) ||
               (c.guards===2 && c.delay===75 && c.level===1) ||
               (c.guards===2 && c.delay===15 && c.level===3) ||
               (c.guards===6 && c.delay===10000 && c.level===3)))
            const rows = chosen.flatMap''')
            s=replace(s,'{ length: 16 }','{ length: 3 }')
            name='stress.json.gz'
        (testdir/(group+'.mjs')).write_text(s)
        if run(group,['node',group+'.mjs']):
            continue
        actual=(testdir/'results'/name).read_bytes()
        (out/name).write_bytes(actual)
        stored=git('show',research+':research/defense-balance/results/'+name)
        if group=='stress':
            stored,actual=map(gzip.decompress,[stored,actual])
        def key(row):
            return json.dumps([row.get('c'),row.get('level'),row.get('react'),row['seed']],sort_keys=True)
        expected={key(row):row for row in json.loads(stored)}
        rows=json.loads(actual)
        assert len(rows)>=18,group
        mismatches=[{'actual':r,'expected':expected.get(key(r))} for r in rows if r!=expected.get(key(r))]
        (out/(group+'-diff.json')).write_text(json.dumps({'samples':len(rows),'mismatches':mismatches},indent=2))
        status[group]=int(bool(mismatches))
    files=git('diff','--name-only',defense,args.sha,'--','src/systems/raids.ts','src/systems/clock.ts',
              'src/systems/combat.ts','src/config/balance.ts').decode().splitlines()
    (out/'status.json').write_text(json.dumps({'sha':args.sha,'defenseControl':args.defense_control,
        'changedDefenseSource':files,'exitCodes':status},indent=2)+'\n')
print(status)
raise SystemExit(int(any(status.values())))

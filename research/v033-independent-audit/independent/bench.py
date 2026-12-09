"""Use one pinned #32 benchmark harness against a clean, rebuilt revision."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

REFERENCE = '2bef967ad241ec2396b1910d8ae3d8a83394270e'
p = argparse.ArgumentParser()
p.add_argument('tree', type=Path)
p.add_argument('sha')
p.add_argument('engine', choices=['chromium', 'webkit'])
p.add_argument('kind', choices=['matrix', 'soak'])
p.add_argument('out', type=Path)
args = p.parse_args()
tree = args.tree.resolve()
out = args.out.resolve()
out.mkdir(parents=True, exist_ok=True)
def git(*a):
    return subprocess.check_output(['git', *a], cwd=tree)
assert git('rev-parse','HEAD').decode().strip() == args.sha
assert not git('status','--porcelain','--untracked-files=no')
schema = 5 if args.sha == REFERENCE else 6
def replace(src, old, new):
    assert src.count(old) == 1, old
    return src.replace(old, new)
with tempfile.TemporaryDirectory(prefix='.accept-bench-', dir=tree) as t:
    d = Path(t)
    for name in ['run.mjs','fixtures.mjs','memory.mjs','frames.mjs','small-v4.json','large-v4.json']:
        (d/name).write_bytes(git('show',f'{REFERENCE}:scripts/presentation-bench/{name}'))
    run = d/'run.mjs'
    src=run.read_text()
    src=replace(src,'[[8,956,440,1],[16,740,360,2],[32,440,956,3],[64,956,440,2],[96,740,360,3],[96,956,440,1]]',
                '[8,32,64,96].flatMap(n=>[1,2,3].map(dpr=>[n,956,440,dpr]))')
    src=replace(src,'const base = { population',f'assert.equal(seed.version,{schema});\n  const base = {{ schema:seed.version, source:"{args.sha}", population')
    src=replace(src,"if(i%3===2) {","if(i%3===2 && mode==='v2') {")
    src=replace(src,'result.release={...await snapshot(page,cdp),memory:await browserMemory(pid)}','''result.release={...await snapshot(page,cdp),memory:await browserMemory(pid)}
      assert.equal(result.release.diagnostics.memoryEstimate.candidateCacheBytes,0)''')
    src=replace(src,"result.durationMs=performance.now()-start","""result.durationMs=performance.now()-start
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
      result.afterHide=await snapshot(page,cdp)
      assert.equal(result.afterHide.diagnostics.resources.scene.chunks,0)
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
      await measure('resumed',()=>page.waitForTimeout(sampleLength))""")
    if os.environ.get('AUDIT_WAKE') == '1':
        assert args.kind == 'matrix'
        src=replace(src,"} else if (experiment === 'soak') {","""  result.lifecycle={stage:'begin'}; await save()
      result.lifecycle.hidden=await page.evaluate(()=>{
        window.dispatchEvent(new PageTransitionEvent('pagehide'))
        const d=window.__presentationDiagnostics()
        return {chunks:d.resources.scene.chunks,voices:d.resources.audio.voices}
      })
      assert.deepEqual(result.lifecycle.hidden,{chunks:0,voices:0})
      result.lifecycle.stage='hidden'; await save()
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
      result.lifecycle.stage='shown'; await save()
      await measure('resumed',()=>page.waitForTimeout(sampleLength))
      result.lifecycle.stage='resumed'; await save()
    } else if (experiment === 'soak') {""")
    if args.kind == 'soak':
        src=replace(src,'result.durationMs=performance.now()-start',
                    "result.durationMs=performance.now()-start; result.lifecycleStage='before-hide'; await save()")
        src=replace(src,'result.afterHide=await snapshot(page,cdp)',
                    "result.lifecycleStage='hide-dispatched'; await save(); result.afterHide=await snapshot(page,cdp)")
        src=replace(src,"await measure('resumed',()=>page.waitForTimeout(sampleLength))",
                    "result.lifecycleStage='show-dispatched'; await save(); await measure('resumed',()=>page.waitForTimeout(sampleLength)); result.lifecycleStage='resumed'")
    run.write_text(src)
    subprocess.run(['node',run,args.engine,args.kind,out],cwd=tree,check=True)

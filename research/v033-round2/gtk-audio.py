"""Use the pinned GTK driver; add observation of audio object identity and native visibility."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

tree, dist, fixture, output = map(Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=True)
source = subprocess.check_output([
    'git', '-C', tree, 'show',
    'a5566ce5b84e0937e1c8e326aec9a2ef4fc92393:docs/unified/evidence/webkit-stability/gtk-view.py'
], text=True)
before = 'window.transitions=[]'
probe = """
window.transitions=[]
const graphs=[]
const NativeAudio = window.AudioContext
window.AudioContext = class extends NativeAudio {
  constructor(...args) { super(...args); graphs.push(this) }
}
let hiddenDraws=0
const draw=CanvasRenderingContext2D.prototype.drawImage
CanvasRenderingContext2D.prototype.drawImage=function(...args){
  if(document.hidden && this.canvas.matches('#world canvas'))hiddenDraws++
  return draw.apply(this,args)
}
const audit=()=>({graphs:graphs.map((g,i)=>({id:i+1,state:g.state})),hiddenDraws,
  voices:__presentationDiagnostics().resources.audio.voices,
  version:__shelterSnapshot().version,visibility:document.visibilityState})
"""
assert source.count(before) == 1 and source.count('({events:transitions') == 1
source = source.replace(before, probe).replace('({events:transitions', '({audit:audit(),events:transitions')
with tempfile.TemporaryDirectory() as td:
    script = Path(td) / 'view.py'
    script.write_text(source)
    with (output/'gtk.jsonl').open('w') as stdout:
        subprocess.run([sys.executable, script, dist, fixture], check=True, stdout=stdout, timeout=100)
records = {row['step']:row['value'] for row in map(json.loads,(output/'gtk.jsonl').read_text().splitlines())}
fg, bg, final = (records[k] for k in ['foreground', 'background', 'next-key' if 'next-key' in records else 'next-gesture'])
def active(record):
    return [g['id'] for g in record['audit']['graphs'] if g['state']=='running']
assert len(active(fg)) == 1, fg
old = active(fg)[0]
assert not active(bg) and bg['audit']['voices']==0 and bg['audit']['hiddenDraws']==0, bg
assert any(g['id']==old and g['state']=='closed' for g in bg['audit']['graphs']), bg
assert len(active(final)) == 1 and active(final)[0]!=old, final
assert final['audit']['hiddenDraws']==0 and final['clock']['lastTick']>=fg['clock']['lastTick']
assert final['audit']['version']==6 and final['people']==96
print('active -> removed -> active',active(fg),active(bg),active(final))

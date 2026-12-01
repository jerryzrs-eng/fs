"""Measure shipped audio and compare encoders on the exact daily score."""
from pathlib import Path
import json, subprocess, tempfile
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
data=json.loads((ROOT/'catalog.json').read_text())
groups={}
loops={}
peaks=[]
def decode(path):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','f32le','-ac','1','-ar','24000','pipe:1']),dtype='<f4')
for key,cue in data.items():
    group=groups.setdefault(cue['category'],dict(events=0,files=0,bytes=0))
    group['events']+=1
    for f in cue['files']:
        path=ROOT/f['url']
        assert path.stat().st_size==f['bytes']
        group['bytes']+=f['bytes'];group['files']+=1
        pcm=decode(path)
        assert abs(len(pcm)/24000-f['seconds'])<.00001
        peaks.append(float(np.abs(pcm).max()))
        if cue['loop']:
            seam=float(abs(pcm[-1]-pcm[0]))
            p99=float(np.quantile(abs(np.diff(pcm)),.99))
            loops[key]=dict(seconds=f['seconds'],seamDelta=round(seam,6),p99Delta=round(p99,6))
            assert seam<=max(.003,p99),key
        else:
            assert max(abs(pcm[0]),abs(pcm[-1]))<.0001
assert max(peaks)<.8
with tempfile.TemporaryDirectory() as tmp:
    fmt={}
    ref=ROOT/data['music.daily']['files'][0]['url']
    for name,extension,options in [('PCM','wav',['-c:a','pcm_s16le']),('FLAC','flac',['-compression_level','8']),('AAC-LC','m4a',['-c:a','aac','-b:a','64k']),('Opus','ogg',['-c:a','libopus','-b:a','48k'])]:
        path=Path(tmp)/('compare.'+extension)
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(ref),*options,str(path)],check=True)
        fmt[name]={'bytes':path.stat().st_size,'decodedSamples24k':len(decode(path))}
report=dict(groups=groups,totalBytes=sum(x['bytes'] for x in groups.values()),maxPeakDb=round(20*np.log10(max(peaks)),2),loops=loops,formats=fmt)
(ROOT/'tests/measurements.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False))

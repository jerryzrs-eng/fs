"""Run with Python 3, NumPy, SciPy and ffmpeg on PATH."""
from synth import ROOT,catalog,json
from foley import foley,rooms
from score import cues,tune,SCORES

if __name__=='__main__':
    foley()
    rooms()
    cues()
    for key in SCORES: tune(key)
    rows=[json.dumps(key)+': '+json.dumps(cue,ensure_ascii=False,separators=(',',':')) for key,cue in catalog.items()]
    (ROOT/'catalog.json').write_text('{\n  '+',\n  '.join(rows)+'\n}\n',encoding='utf8')

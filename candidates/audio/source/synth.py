"""Deterministic mono synthesis at 24 kHz. All time arguments are seconds."""
from pathlib import Path
import hashlib, json, subprocess, wave
import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
TAU = 2*np.pi
catalog = {}

def clock(seconds):
    return np.arange(round(seconds*RATE))/RATE

def seeded(key):
    return np.random.default_rng(int.from_bytes(hashlib.sha256(key.encode()).digest()[:8],'little'))

def hz(note):
    return 440 * 2**((note-69)/12)

def ring(t,f,decay,partials=(1,.32,.13),attack=.004):
    return (1-np.exp(-t/attack))*np.exp(-t/decay)*sum(a*np.sin(TAU*t*f*(1+i*1.003)) for i,a in enumerate(partials))

def noise(rng,n,lo,hi):
    sample=rng.normal(size=n)
    sos=signal.butter(2,[lo,hi],btype='bandpass',fs=RATE,output='sos')
    filtered=signal.sosfilt(sos,sample)
    return filtered/(np.std(filtered)+1e-8)

def impact(t,rng,f,decay,grain):
    return (1-np.exp(-t/.002))*np.exp(-t/decay)*(.6*np.sin(TAU*(f*t+f*.026*(1-np.exp(-t/.025))))+grain*noise(rng,len(t),160,3400))

def place(bus,clip,time,level=1,wrap=False):
    start=round(time*RATE)
    if wrap:
        idx=(np.arange(len(clip))+start)%len(bus)
        np.add.at(bus,idx,clip*level)
    elif start<len(bus):
        size=min(len(clip),len(bus)-start)
        bus[start:start+size]+=clip[:size]*level

def save(event,name,group,category,clips,loop=False,priority=3,cooldown=90,target=.12):
    files=[]
    for i,clip in enumerate(clips):
        y=np.array(clip,dtype=float)
        y-=np.mean(y)
        if not loop:
            fade=min(len(y)//2,round(.009*RATE))
            y[:fade]*=np.linspace(0,1,fade)
            y[-fade:]*=np.linspace(1,0,fade)
        rms=np.sqrt(np.mean(y*y))
        y*=min(target/max(rms,1e-6),.78/max(abs(y)))
        pcm=np.rint(y*32767).astype('<i2')
        assert np.any(pcm) and max(abs(y))<.8
        stem=event.replace('.','-')+('-'+str(i+1) if len(clips)>1 else '')
        path=ROOT/'assets'/(stem+('.flac' if loop else '.wav'))
        if loop:
            subprocess.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(RATE),'-ac','1','-i','pipe:0','-compression_level','8',str(path)],input=pcm.tobytes(),check=True)
        else:
            with wave.open(str(path),'wb') as out:
                out.setparams((1,2,RATE,0,'NONE',''))
                out.writeframes(pcm.tobytes())
        envelope=[int(round(255*np.max(np.abs(span)))) for span in np.array_split(y,80)]
        files.append(dict(envelope=envelope,url='assets/'+path.name,seconds=round(len(y)/RATE,6),bytes=path.stat().st_size,
                          peakDb=round(20*np.log10(max(abs(y))),2),rmsDb=round(20*np.log10(np.sqrt(np.mean(y*y))),2)))
    catalog[event]=dict(name=name,bus=group,category=category,loop=loop,priority=priority,cooldown=cooldown,files=files)

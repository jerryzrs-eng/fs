"""Editable score: MIDI pitches, beat offsets and bar roots. No sampled recordings."""
from synth import *

# title, tempo, beats per bar, bass roots, two call/response phrases, arrangement
SCORES={
    'daily':('换班铃下',92,4,[50,55,52,57,50,53,55,45],[(0,9),(1.5,12),(2.25,16),(3,14)],[(.5,7),(1.25,12),(2.5,9)],'work'),
    'combat':('闸口红灯',116,4,[45,45,48,46,45,50,46,44],[(0,12),(.75,15),(1.5,13),(3,7)],[(.25,7),(1,12),(1.75,10),(2.75,6),(3.5,7)],'pulse'),
    'explore':('盐路里程碑',78,5,[47,50,45,52,47,43,50,45],[(.5,7),(2,14),(3.5,10)],[(0,12),(1.5,9),(3,5),(4,7)],'trail'),
    'quiet':('夜班留灯',62,3,[48,53,50,55,48,46,53,55],[(.25,16),(2,11)],[(1,7),(2.25,14)],'night'),
}

def tune(key):
    title,bpm,meter,roots,a,b,style=SCORES[key]
    beat=60/bpm
    # Two eight-bar passes; response register, ostinato and texture change on pass two.
    bus=np.zeros(round(16*meter*beat*RATE))
    rng=seeded(key)
    def put(v,start,gain): place(bus,v,start*beat,gain,True)
    for bar in range(16):
        base=bar*meter
        root=roots[bar%8]
        padt=clock(meter*beat+.45)
        env=np.minimum(1,padt/.32)*np.minimum(1,(padt[-1]-padt)/.65)
        intervals=([0,7,14] if style in ('night','trail') else ([0,7,12] if style=='pulse' else [0,7,9]))
        pad=sum(np.sin(TAU*hz(root+n)*padt+.10*np.sin(TAU*1.4*padt))/(1+i*.7) for i,n in enumerate(intervals))
        put(pad*env,base,.10 if style=='pulse' else .15)
        bass=[0,1.5,2.75] if style=='pulse' else ([0,3] if style=='trail' else [0])
        for j,q in enumerate(bass):
            put(ring(clock(.93),hz(root-12+(7 if j==2 else 0)),.28,(1,.28,.12)),base+q,.70)
        phrase=a if bar%4 in (0,2) else b
        for j,(q,n) in enumerate(phrase):
            if bar in (3,7,15) and j==len(phrase)-1: continue
            f=hz(root+n+(12 if bar in (9,12) and j==1 else 0))
            t=clock(1.8 if style=='night' else .89)
            if style=='trail':
                v=np.sin(TAU*f*t+.14*np.sin(TAU*4*t))*(1-np.exp(-t/.04))*np.exp(-t/.25)+ring(t,f*2,.1,(.17,))
            elif style=='pulse':
                v=ring(t,f,.085,(1,.47,.24))+ring(t,f*1.5,.045,(.32,))
            else:
                v=ring(t,f,.53 if style=='night' else .19,(1,.22))+ring(t,f*2.71,.14,(.27,))
            put(v,base+q,.44 if style=='night' else .56)
            put(v,base+q+.35,.078)
        if style!='night':
            hits={'work':[0,2.5],'pulse':[0,1.5,2,3.5],'trail':[0,3]}[style]
            for j,q in enumerate(hits):
                put(impact(clock(.21),rng,57+j*19,.047,.10),base+q,.48)
            for q in ([.5,1,2.5,3] if style=='pulse' else [1.5]):
                t=clock(.11)
                put(noise(rng,len(t),1000,3600)*np.exp(-t/.024)*(1-np.exp(-t/.003)),base+q,.11)
        if bar>=8 and bar%2==0:
            put(ring(clock(.94),hz(root+19),.24,(1,.18)),base+meter-.5,.23)
    save('music.'+key,title,'BGM','音乐',[bus],True,priority=8,target=.095)

# Event contours use muted reeds, ceramic keys, stamped metal and felted attacks.
CUES="""
ui.click 轻触 UI key 72
ui.confirm 确认 UI key 67,74
ui.cancel 取消 UI reed 69,64
ui.fail 操作失败 UI mute 55,54
room.build 建造 经营 stamp 48,55,60
room.remove 拆除 经营 wood 60,53,45
room.upgrade 升级 经营 bell 55,62,66,74
room.collect 领取资源 经营 wood 67,72,76
voucher.gain 获得建设券 经营 coin 79,83,86
voucher.spend 支付建设券 经营 coin 83,76
equipment.equip 穿戴装备 经营 stamp 64,71
equipment.remove 卸下装备 经营 felt 67,59
equipment.transfer 移交装备 经营 wood 62,69,64
resident.recruit 招募 经营 reed 55,62,64,71
resident.birth 出生 经营 bell 74,78,81,86
resident.adult 成年 经营 reed 62,66,69,74
training.complete 训练完成 经营 wood 59,66,71
resident.heal 治疗 经营 felt 64,69,73
resident.revive 复活 经营 bell 50,57,62,69,74
combat.start 进入战斗 战斗 stamp 48,55,51
combat.win 战斗胜利 战斗 reed 55,62,67,71,74
combat.lose 战斗失利 战斗 felt 62,57,53,50
room.fire.start 火灾警报 事件 alarm 76,82,76,82
alarm.invasion 生物入侵 事件 alarm 69,69,78
alarm.raid 外部袭击 事件 horn 57,64,57,67
alarm.power 电力不足 事件 mute 59,54,47
alarm.food 食物不足 事件 wood 64,59,59
alarm.water 饮水不足 事件 bell 76,69,64
room.fire.end 事故解除 事件 reed 67,62,69
""".strip().splitlines()

def cues():
    for line in CUES:
        event,title,cat,patch,notes=line.split()
        pitches=list(map(int,notes.split(',')))
        beat={'UI':.085,'战斗':.19,'经营':.115,'事件':.24}[cat]
        tail={'bell':.64,'horn':.47,'alarm':.23,'felt':.32,'coin':.35}.get(patch,.23)
        bus=np.zeros(len(clock(beat*(len(pitches)-1)+tail+.035)))
        for i,midi in enumerate(pitches):
            t=clock(tail)
            f=hz(midi)
            modes={'bell':(1,.14,.04),'horn':(1,.65,.26),'reed':(1,.4,.16),'alarm':(1,.27,.18),'mute':(1,.12,.28)}.get(patch,(1,.25,.07))
            v=ring(t,f,tail/4,modes,.026 if patch in ('reed','horn','felt') else .003)
            if patch in ('stamp','wood','key'): v+=impact(t,seeded(event+str(i)),108 if patch=='stamp' else 278,.018,.27)*.36
            if patch in ('bell','coin'): v+=ring(t,f*2.39,tail/5,(.36,))
            if patch=='alarm': v+=ring(t,f*1.014,.08,(.55,))
            place(bus,v,i*beat,1 if i==len(pitches)-1 else .84)
        priority=9 if cat=='事件' or event.startswith('combat.') else (6 if cat=='UI' else 4)
        save(event,title,'UI' if cat=='UI' else 'SFX',cat,[bus],priority=priority,cooldown=800 if cat=='事件' else 70,target=.105)

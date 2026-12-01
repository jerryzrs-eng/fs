"""Original foley patches: material, transient, resonant modes and pitch gestures."""
from synth import *

def texture(key,duration,parts,index):
    rng=seeded(key+str(index))
    bus=np.zeros(len(clock(duration)))
    stretch=1 if index==0 else rng.uniform(.9,1.1)
    for voice,start,length,f,amp in parts:
        t=clock(length*stretch)
        f*=stretch
        if voice=='knock':
            v=impact(t,rng,f,length/6,.34)
        elif voice=='cloth':
            v=noise(rng,len(t),400,2200)*np.sin(np.pi*t/(length*stretch))**2
        elif voice=='scrape':
            v=noise(rng,len(t),850,4700)*(.6+.4*np.sin(TAU*(43*t+48*t*t)))*np.sin(np.pi*t/(length*stretch))**1.2
        elif voice=='metal':
            v=sum(a*ring(t,f*k,length/d,(1,),.002) for k,a,d in [(1,1,4),(1.46,.45,6),(2.73,.32,8),(4.07,.14,9)])
        elif voice=='crack':
            v=impact(t,rng,f,.032,.9)+noise(rng,len(t),500,2600)*np.exp(-t/.07)*.32
        elif voice=='motor':
            phase=TAU*(f*t+f*.42*t*t/length)
            v=(np.sin(phase)+.32*np.sin(3*phase))*(np.sin(np.pi*t/(length*stretch))**1.2)
        elif voice=='growl':
            phase=TAU*(f*t+1.7*np.sin(TAU*4*t)+.4*np.sin(TAU*8*t))
            v=(np.sin(phase)+.55*np.sin(phase*2)+.22*np.sin(phase*5)+.15*noise(rng,len(t),340,1100))*np.sin(np.pi*t/(length*stretch))**1.3
        elif voice=='air':
            v=noise(rng,len(t),80,850)*np.exp(-t/(length/4))*(1-np.exp(-t/.012))
        place(bus,v,start,amp)
    return bus

def foley():
    # (kind, onset, length, pitch, relative level)
    patches=[
    ('fire.suppress','水雾喷射','事件',2,[('metal',0,.09,379,.23),('air',.04,.69,0,.70),('cloth',.19,.45,0,.42)]),
    ('lift.start','电梯接触器','设施',1,[('metal',0,.14,485,.32),('motor',.08,.62,61,1)]),
    ('lift.arrive','电梯刹停','设施',1,[('scrape',0,.31,0,.26),('knock',.25,.22,91,1),('metal',.32,.5,510,.28)]),
    ('lift.open','电梯开门','设施',1,[('knock',0,.14,137,.7),('scrape',.06,.44,0,.42),('metal',.47,.18,208,.4)]),
    ('lift.close','电梯关门','设施',1,[('motor',0,.42,118,.34),('knock',.41,.21,72,1),('metal',.45,.14,388,.29)]),
    ('resident.step','软底靴脚步','设施',3,[('cloth',0,.10,0,.34),('knock',.04,.16,83,.9),('air',.085,.09,0,.28)]),
    ('training.rep','配重回位','设施',2,[('motor',0,.25,96,.36),('metal',.23,.32,147,.72),('knock',.27,.15,72,1)]),
    ('resident.attack','徒手出拳','战斗',3,[('cloth',0,.13,0,.54),('knock',.1,.18,98,1)]),
    ('weapon.blade','短刃划击','战斗',3,[('scrape',0,.16,0,.56),('metal',.11,.28,614,.78)]),
    ('weapon.maul','重锤落击','战斗',3,[('air',0,.2,0,.4),('knock',.16,.35,57,1),('metal',.17,.5,164,.46)]),
    ('weapon.staff','木杖磕击','战斗',3,[('cloth',0,.11,0,.25),('knock',.08,.17,172,.85),('knock',.118,.12,316,.44)]),
    ('weapon.pistol','信号手铳','战斗',3,[('metal',0,.07,660,.26),('crack',.016,.25,148,1),('metal',.07,.13,430,.23)]),
    ('weapon.rifle','脉冲步枪','战斗',3,[('motor',0,.06,290,.48),('crack',.045,.18,117,.9),('crack',.127,.17,156,.66),('metal',.18,.16,768,.2)]),
    ('weapon.heavy','低频投射器','战斗',3,[('motor',0,.18,79,.48),('crack',.15,.29,66,1),('knock',.2,.5,48,.92),('air',.23,.47,0,.58)]),
    ('enemy.attack','掠食者扑击','战斗',2,[('growl',0,.25,104,.58),('scrape',.15,.18,0,.4),('knock',.27,.19,86,.8)]),
    ('enemy.hit','甲壳受击','战斗',2,[('knock',0,.18,169,.83),('metal',.015,.22,282,.56),('scrape',.085,.14,0,.32)]),
    ('resident.hit','居民受击','战斗',2,[('knock',0,.16,103,.73),('cloth',.024,.22,0,.54),('growl',.065,.19,156,.27)]),
    ('resident.death','居民倒下','战斗',1,[('cloth',0,.31,0,.33),('knock',.19,.33,67,.86),('metal',.255,.39,202,.22)]),
    ('mutant.call','瓦脊獾喉鸣','战斗',3,[('growl',0,.48,83,.75),('growl',.34,.36,124,.64),('air',.59,.27,0,.32)]),
    ]
    for event,name,cat,n,parts in patches:
        duration=max(s+d*1.12 for _,s,d,_,_ in parts)+.04
        clips=[texture(event,duration,parts,i) for i in range(n)]
        save(event,name,'SFX',cat,clips,priority=6 if event=='resident.death' else 3,cooldown=60 if cat=='战斗' else 100,target=.095)

def rooms():
    for kind,name,f,beats in [('shelter','地下风井',48,0),('power','发电机',72,8),('water','净水设备',96,13),
                              ('kitchen','餐厅与厨房',84,7),('lift','电梯运行',60,10),('machine','机床传动',90,12),
                              ('medical','医疗室',144,3)]:
        rng=seeded(kind)
        t=clock(6)
        # Integer cycles, circular smoothing and wrapped events preserve the join.
        n=noise(rng,len(t)+RATE,80,1350)
        air=n[:len(t)].copy()
        cross=np.linspace(0,1,RATE)
        air[:RATE]=n[len(t):]*(1-cross)+air[:RATE]*cross
        bed=.09*air+.23*np.sin(TAU*f*t)*(1+.16*np.sin(TAU*t/6))
        if kind in ('power','machine','lift'):
            bed+=.15*np.sin(TAU*2*f*t+.45*np.sin(TAU*beats*t/6))+.08*np.sin(TAU*(f*3+1)*t)
        if kind=='shelter':
            bed+=.10*np.sin(TAU*71*t)+.05*np.sin(TAU*122*t+.2*np.sin(TAU*t/3))
        for j in range(beats):
            pos=(j+.2*rng.uniform())*6/beats
            if kind=='medical': clip=ring(clock(.23),[640,640,475][j],.045,(1,.07))
            elif kind=='water': clip=ring(clock(.27),rng.uniform(430,900),.047,(1,.19))+impact(clock(.27),rng,163,.025,.1)*.35
            elif kind=='kitchen': clip=ring(clock(.36),rng.choice([258,346,617]),.068,(1,.53,.23))+noise(rng,len(clock(.36)),1200,3400)*np.exp(-clock(.36)/.04)*.36
            else: clip=impact(clock(.18),rng,f*1.5,.035,.26)
            place(bed,clip,pos,.23 if kind=='medical' else .30,True)
        save('ambient.'+kind,name,'Ambient','环境',[bed],True,priority=2,target=.048)

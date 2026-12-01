"""Cutaway interiors and landscape vignettes, drawn in the 240 × 116 room grid."""
from art import *
from weathering import outdoor

def panel(x,y,w,h,color):
    return rect(x,y,w,h,color)+p(f'M{x+2} {y+h-2}v-{h-4}h{w-4}','none',LIGHT,.65)

def crate(x,y):
    s=panel(0,3,29,16,'#a58d6c')+p('M0 3l5-3h28l-4 3zm29 0 4-3v15l-4 4z','#806f56')
    s+=p('M4 4v13m20-13v13','none',GOLD,1.5)+rect(10,6,9,5,LIGHT,IRON,0)+p('M12 8h5','none',IRON,.7)
    return group(f'translate({x} {y})',s)

def cabinet(x,y,n=3):
    s=panel(0,0,35,44,IRON)
    for k in range(n):
        top=3+k*39/n
        s+=panel(3,top,29,35/n,STEEL)+rect(13,top+2.5,9,2,IRON)
    return group(f'translate({x} {y})',s)

def dial(x,y,r):
    return dot(x,y,r,IRON)+dot(x,y,r*.78,LIGHT)+p(f'M{x-r*.54} {y}l1 1m{r*.36} {-r*.52}v1m{r*.42} 0v1m{r*.3} 2h-1','none',CLAY,.7)+p(f'M{x} {y}l{r*.46} -{r*.32}','none',INK,1.4)

def board(x,y,w,h):
    s=panel(x,y,w,h,'#b59d78')
    for k in range(3):
        a=x+4+k*(w-9)/3
        s+=group(f'rotate({[3,-6,5][k]} {a} {y+5})',panel(a,y+5,w/4,h*.65,LIGHT)+p(f'M{a+2} {y+10}l4-1 2 3 3-1m-9 4h6','none',IRON,.8)+dot(a+4,y+6,1,COPPER))
    return s

def bench(x,y,w):
    return panel(x+3,y+4,4,16,IRON)+panel(x+w-7,y+4,4,16,IRON)+panel(x,y,w,5,'#a69576')

def lamp(x,y):
    return p(f'M{x} 5v{y-5}','none',IRON,1.5)+p(f'M{x-9} {y+4}l4-6h10l4 6z',IRON)+rect(x-7,y+4,14,2,'#ffdfa0',COPPER)

def coils(x,y):
    return ''.join(dot(x+k*11,y,6+k%2,CLAY)+dot(x+k*11,y,3.5,GOLD)+dot(x+k*11,y,1.5,INK) for k in range(3))

def room(i):
    color=['#63756b','#826f62','#869486','#808b83','#667e80','#8d8977'][i]
    s=rect(1,1,238,114,INK,INK,2)+panel(6,6,228,98,color)
    s+=p('M7 90h226l-9 13H16z','#65736a')+p('M8 12l10 8v69L8 99zm224 0-10 9v69l10 9z','#58685e')
    for x in (18,67,116,165,218):
        s+=p(f'M{x} 16v71','none','#54665f',1)+dot(x+2,19,1,LIGHT)
    for x in range(21,226,23):
        s+=p(f'M{x} 92l-4 8','none',IRON,.8)
    s+=p('M11 10h216','none',IRON,5)+p('M12 9h214','none',STEEL,1)
    if i==0:
        s+=panel(23,22,90,67,INK)
        for x in range(27,108,8): s+=panel(x,26,7,59,IRON)
        s+=p('M27 69l76-35v8L27 77z',GOLD)+dial(66,55,12)+panel(122,36,19,33,TEAL)+dial(131,46,6)
        s+=bench(151,70,62)+panel(155,48,29,20,IRON)+panel(158,51,23,11,'#93afa2')+coils(163,82)
    if i==1:
        s+=board(24,24,66,31)+bench(23,73,98)+cabinet(166,45,4)
        s+=p('M38 70l5-9-12-7 3-4 31 2 13-3-6 10-12 2 1 8z',IRON)+p('M84 68V44l7-7h25v7H96v24z',STEEL)+dial(109,41,4)
        s+=panel(124,44,32,35,CLAY)+p('M128 72v-9q12-25 23 0v9z',INK)+p('M133 70q-2-5 5-12l1 6 5-6 3 12z',GOLD)+coils(52,85)
    if i==2:
        s+=p('M29 26h58M33 27v59m50-59v59','none',IRON,2)
        for x,c in [(40,TEAL),(55,CLAY),(70,GOLD)]: s+=p(f'M{x} 30l-6 6-2 28 7-3 5 2 5-1-3-27z',c)
        s+=bench(95,70,76)+p('M101 67l1-6h5V47q12-7 31 1v18l-6 1-1-14h-16l-2 11h9v3z',IRON)+dial(135,49,5)+coils(177,81)
        s+=panel(176,30,37,37,'#b49f82')+p('M183 35l9 3 7-4 7 6-4 10 3 9-19 3 1-12-5-6z',LIGHT)
    if i==3:
        s+=panel(28,24,111,44,IRON)+panel(31,27,105,38,'#d1c39c')+p('M34 58l13-10 9 3 9-16 13 7 7-12 18 14 10-5 20 16','none',STEEL,3)
        s+=p('M39 59l19-8 17 3 13-12 24 4 14-12','none',CLAY,1.4)
        for x,y in [(39,59),(75,54),(88,42),(126,34)]: s+=dot(x,y,2.1,COPPER)
        s+=bench(45,76,97)+board(152,27,55,33)+crate(160,71)+p('M72 73l10-5 26 1-8 5z',LIGHT)
    if i==4:
        s+=panel(23,24,54,59,IRON)
        for y in (29,43,57): s+=panel(27,y,46,10,STEEL)+dial(34,y+5,3.7)+p(f'M44 {y+3}h24m-24 3h18','none',INK,.85)
        s+=bench(85,74,104)+p('M97 72l5-18h40l8 18z',STEEL)+p('M106 60h30m-32 4h34','none',INK,1.6)
        s+=p('M154 73l7-5-1-18 4-2 2 21 9 4z',IRON)+rect(155,32,15,20,IRON,INK,6)+p('M158 37h8m-8 4h8m-8 4h8','none',STEEL,1)
        s+=dot(196,39,14,IRON)+dot(196,39,10,STEEL)+dot(196,39,4,INK)
    if i==5:
        s+=cabinet(24,43,2)+board(66,25,57,33)+crate(72,72)+crate(100,80)+bench(143,73,65)
        for x in (148,180):
            s+=p(f'M{x} 67v-22q1-9 7-8l3-4h6l2 5q5 3 5 9v18l-5 5h-13z',TEAL)+panel(x+3,50,16,12,IRON)+p(f'M{x+4} 47v15m11-15v15','none',GOLD,1.3)
    s+=lamp(97 if i!=1 else 71,16)+lamp(181,16)+panel(4,101,232,9,IRON)
    for x in range(11,234,16): s+=p(f'M{x} 104l6 0','none',STEEL,1)
    # A shallow recessed reveal and two pools of amber light match the baseline cutaway.
    s+='<defs><radialGradient id="lamp"><stop stop-color="#ffe0a1" stop-opacity=".27"/><stop offset="1" stop-color="#ffe0a1" stop-opacity="0"/></radialGradient></defs>'
    for x in (97 if i!=1 else 71,181):
        s+=f'<ellipse cx="{x}" cy="35" rx="34" ry="28" fill="url(#lamp)"/>'
    s+=p('M5 5h230l-8 6H13z','#425950')+p('M7 11l7 5v75l-7 7zm226 0-7 5v75l7 7z','#4c6056')
    for x in (10,230):
        for y in (15,56,94): s+=dot(x,y,1.3,'#9ba695')+p(f'M{x-.6} {y+.4}l1.1-.8','none',IRON,.6)
    return s

def wild(i):
    skies=['#c6b995','#d6ac87','#acbec1','#d2ae92','#c4b3aa','#a5b5b0']
    s=rect(0,0,240,116,skies[i],'none',0)+dot(187-i*11,25,14,'#ecd6aa','none')
    sky='<defs><linearGradient id="haze" x2="0" y2="1"><stop stop-color="#667e7a" stop-opacity=".18"/><stop offset=".7" stop-color="#f4d7a8" stop-opacity=".38"/><stop offset="1" stop-color="#ead8ad" stop-opacity="0"/></linearGradient></defs>'
    s+=sky+rect(0,0,240,75,'url(#haze)','none',0)
    s+=p('M9 31q10-3 15-1 6-5 17-2l7 1m82-9q9-3 17-1l11-1','none','#e6d5b7',1)
    s+=p('M0 62l25-18 13 4 28-23 24 20 16-6 21 10 29-24 21 12 14-2 22 19 27-13v42H0z','#9b9d8c','none')
    s+=p('M0 74l33-12 25 4 33-15 27 11 18-9 25 13 26-9 29 7 24-9v37H0z','#808d80','none')
    s+=p('M0 79l54-4 52 7 48-6 86-2v42H0z','#aba28a','none')
    if i==0:
        s+=panel(25,38,129,47,'#af9a7a')+panel(20,29,138,13,IRON)
        s+=p('M22 44h132l10 13-146 2z',CLAY)
        for x in range(28,149,20): s+=p(f'M{x} 45h8l5 10-11 1z','#d6b58b')
        s+=panel(32,61,63,19,'#607776')+p('M36 78l23-15 6 3-7 6 11-2-8 9','none',LIGHT,1)+panel(108,59,21,26,IRON)+crate(154,73)
    if i==1:
        s+=panel(139,52,64,28,CLAY)+panel(148,57,21,15,IRON)+panel(177,55,15,25,STEEL)
        s+=p('M25 32l85-6 38 7-10 7-111 1z',COPPER)+p('M28 37l109-3-3 4-105 3z',LIGHT)
        for x in (48,105): s+=panel(x,40,4,40,IRON)+panel(x-6,58,16,23,CLAY)+panel(x-4,61,11,6,LIGHT)+p(f'M{x+10} 61q9-4 8 9t-6 0','none',INK,1.6)
    if i==2:
        s+=panel(41,25,122,58,'#b7baac')+panel(36,20,90,8,STEEL)+p('M126 25l4-10h20l-4 6 15-1 5 5z','#a7afa0')
        for x in range(48,157,17): s+=panel(x,33,11,13,IRON)+p(f'M{x+2} 35l6 3-4 6','none',STEEL,.8)
        s+=panel(89,52,28,32,IRON)+p('M73 52l18-7 50 2-4 8-63 3z',TEAL)+panel(76,55,3,27,IRON)+panel(132,54,3,27,IRON)+p('M45 64h8l2-6 4 13 3-8h14','none',CLAY,2)
    if i==3:
        s+=p('M26 82V53l25-16v15l26-15v16l26-16v12h26v34z','#917c6b')+panel(137,47,43,34,IRON)
        for x,h in [(119,18),(151,9),(168,30)]: s+=p(f'M{x} 64l2-{64-h}h7l3 {64-h}z',CLAY)+panel(x+1,h+4,9,4,LIGHT)
        for x in range(33,113,15): s+=panel(x,60,8,9,IRON)
        s+=p('M8 83l37-9 96-2 57-20','none',INK,4)+p('M8 82l37-9 96-2 57-20','none',STEEL,2)
    if i==4:
        for x,y,c in [(18,44,'#b29982'),(88,52,'#9da899'),(144,40,'#b7a694')]:
            s+=panel(x,y,47,82-y,c)+p(f'M{x-5} {y}l23-17 13 6-4 3 10-1 15 12z',CLAY)+panel(x+7,y+5,11,12,IRON)+panel(x+29,y+6,10,12,IRON)+panel(x+21,66,9,16,IRON)
        s+=p('M13 85l24-3 11 1 17-6 15 1 12-6','none',IRON,3)
    if i==5:
        s+=p('M20 82l14-17 23-6 13-12 48-3 32 15 18 20z','#7b8376')+p('M43 76l20-21 58-4 26 14-18 16z','#a5a489')+p('M70 79l6-15 37-2 9 16z',INK)+panel(82,67,20,11,IRON)
        s+=p('M168 82l8-51h6l12 51m-22-23 16 12-13-26 11 10','none',IRON,2)+p('M161 26q19 0 34-16-2 20-18 22z',STEEL)+p('M178 31l-5-14m-7-5 7 5','none',INK,1.6)
    s+=outdoor(i)
    # Scattered stones and tire ruts sit between the landmark and foreground grasses.
    s+=p('M17 89q31-3 53-2m5-.2 13-.3m59-2 21-2m12-1 35-3','none','#8e8c78',.9)
    for x,y,size in [(18,85,1),(62,89,.8),(118,87,1.4),(143,84,.6),(211,86,1)]:
        s+=group(f'translate({x} {y}) scale({size})',p('M0 2l2-2 4 1 2 2-6 1z','#a59d87',IRON,.55)+p('M2 1l3 .2','none',LIGHT,.65))
    s+=p('M0 99l38-8 21 4 46-4 27 3 42-9 30 2 36-8v37H0z','#7e8372','none')
    for x in (8,55,121,188,221):
        y=102-(x%6)
        s+=p(f'M{x} {y}l-4-9 6 6 2-12 1 10 6-5-5 9z','#606e61','none')+p(f'M{x+7} {y+3}l4-2 6 2z','#a7a48b',INK,.65)
    return s

def generate():
    for prefix,category,draw,entries in [
        ('room','设施',room,[('gate','闸口防御站'),('forge','武器工坊'),('loom','服装工坊'),('dispatch','任务中心'),('radio','广播室'),('departure','探索准备区')]),
        ('site','探索',wild,[('shop','废弃商店'),('fuel','风蚀加油站'),('clinic','河湾医院'),('works','停产工业区'),('homes','坡地住宅区'),('relay','军事遗迹')])]:
        for i,(key,name) in enumerate(entries):
            id=prefix+'-'+key
            DATA.append(dict(id=id,name=name,category=category,family='剖面' if prefix=='room' else '外景',icon=svg(id,240,116,draw(i)),anchor=[0,0]))

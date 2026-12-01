"""Site-specific signage, abandoned contents and weather damage."""
from art import *

def glass(x,y,w,h):
    return p(f'M{x} {y+h-1}l{w*.6}-{h-2}h3l-{w*.6} {h-2}z','#a9c2b2','none')+p(f'M{x+w*.6+5} {y+2}l-{w*.36} {h*.65}','none','#bec6af',.7)

def letters(x,y,strokes,color=LIGHT):
    return group(f'translate({x} {y})',p(strokes,'none',color,1.5))

def outdoor(i):
    if i==0:
        return (letters(55,31,'M0 2h8m-6 2h5m-4-4v7m-1-3-3 3m5-3 4 3M13 1h8v6h-8zM25 1h9m-8 3h7m-4-4v7')+
                glass(35,62,22,16)+p('M33 74l60-8 .2 3-60 8z','#a58862')+rect(130,63,9,12,'#c6b88c',CLAY)+p('M133 66l4 1m-4 2h3','none',INK,.7))
    if i==1:
        return (letters(54,32,'M0 2l4-3 4 2-4 2zM13 0h8m4-1h12m4 0h8')+
                ''.join(dialface(x,62) for x in (46,103))+glass(149,58,18,12)+
                p('M153 77l13-5 4 1-14 5z','#bdaa8c',INK,.5)+
                p('M169 45l4-8 3 7 5-3-3 8z',IRON)+rect(127,70,6,10,'#a37457')+p('M128 73h4','none',GOLD,1))
    if i==2:
        return (''.join(glass(x,34,8,10) for x in range(49,157,17))+p('M124 27l-4 7 3 4-5 7m9-15-3 3','none',CLAY,1)+
                letters(97,48,'M0 3h5l2-4 3 7 2-4h8',LIGHT)+
                group('translate(149 73) rotate(-9)',p('M0 0h18v4H0z',STEEL)+p('M2 4v5m14-5v5','none',IRON,1.6)+dot(2,9,2,IRON)+dot(16,9,2,IRON)))
    if i==3:
        return (p('M24 49l28-17v4L26 53zm30 0 23-15v3L55 52zm25 0 23-15v3L80 52z','#615d50')+
                p('M140 60h35m-34 6h32m-32 6h33','none',STEEL,1)+
                p('M124 30l1 25m29-34 1 15m17 2 1 14','none','#d3a784',1.6)+
                ''.join(rect(x,62,2,6,'#aa9d77','none',0) for x in range(37,113,15)))
    if i==4:
        return (p('M22 45q47 24 98 4t64-3','none',INK,.85)+
                p('M60 56l5 1-1 6-5-2zm13 2h7v7l-6-1z',LIGHT)+p('M84 57h5l-1 7-5-1z',TEAL)+
                p('M153 37l20-12 5 2-19 13z','#b38d72')+p('M95 76l11-13m-9 16 12-12','none','#ac906d',2)+
                p('M29 73q1-8 10-7-2 8-10 7z',TEAL))
    return (p('M162 24q14-1 26-9m-18 11q10-2 16-8','none',LIGHT,.85)+
            p('M174 70l9-2m-9-2 8-2m-7-2 7-2m-6-2 6-2','none',STEEL,1)+
            p('M50 71l17-16 8-.8-10 7-3-.3z','#cbbea1','none')+p('M107 57l7 3 4-1 3 3m-5-3-2 3','none',IRON,.85)+
            letters(128,70,'M0 2l4-5 4 5zm12-4h3m-3 3h3',CLAY))

def dialface(x,y):
    return (rect(x,y,8,4,'#d0c5a6',IRON,.5)+p(f'M{x+1} {y+3}l2-2 1 1 2-1','none',INK,.65)+
            rect(x,y+8,6,5,COPPER,INK,.5)+dot(x+7,y+15,1,GOLD))

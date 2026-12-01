"""Material, enamel, stitched grip and foundry markings for each hand prop."""
from art import *

# Inlay paths follow the individual tool edges. They are visible in inventory scale.
INLAYS = [
'M26 18l10-7 5-2','M39 5l7 5m-10-3 7 5','M29 21q11-3 18-10','M34 6q6-2 12 1','M39 11l6-5m-4 7 6-5','M35 12l7-6m-1 11 8-6','M35 15l5-3 4 1','M45 6l3-2 3 2-3 3z',
'M20 12h11m1 0h3','M23 11l5 3 13-3','M34 13h8m-8 2h6','M22 11q4-4 9-2','M20 15h6l7-5','M30 11l8-.4m-7 6 9-1','M36 12l8-4 1 3-7 3',
'M8 17l7-1m21-3 12-2','M28 13l2-3 2 3','M27 13l12-1m-11 3 7-1','M37 7h12m-12 5h16','M29 8h8m2 4h10','M26 11q4-6 8 0','M6 17l7-3m32-4 7-.5','M29 6l6-.6m15 7 4-1',
'M22 11l5-2 7 .3','M38 11l12-4m-10 6 11 2','M32 7h7m-7 2h9','M39 6h12m-10 8h11','M42 13l10-2','M25 15l13-1m-11 3 6-.4','M36 9l14-1m-13 4 13-1',
]

def finish(i, outline, family):
    # The clipped glints and underside describe a common light from upper left.
    clip=f'<clipPath id="metal"><path d="{outline}"/></clipPath>'
    marks=p(INLAYS[i],'none',LIGHT,.85)
    if family!='近战':
        marks+=p('M16 29l4-11 6 2-4 11z','#97735a',INK,.65)
        marks+=p('M18 23l5 1m-6 1 5 1m-5 1 4 1','none','#dac09a',.65)
        if family in ('重型','步枪'):
            marks+=p('M3 14l12-1 4 2-5 3-10 4z','#937557',INK,.75)
            marks+=p('M5 16l8-.9m-7 3 5-.9','none','#d5b284',.75)
            marks+=p('M46 7l2-1-.2 10-2 1z',STEEL,INK,.65)+dot(47.2,11,.65,LIGHT)
        if i in (10,20,23,27):
            x,y,r={10:(24,14,4.6),20:(30,12,4.6),23:(34,18,5.7),27:(32,14,8.1)}[i]
            marks+=dot(x,y,r,IRON)+dot(x,y,r*.75,GOLD)+dot(x,y,r*.52,TEAL)
            marks+=p(f'M{x-1} {y+1}l3-3','none',LIGHT,.9)
        if i in (9,11,14,22,24,25,26,28,29):
            marks+=p('M51 5l4-.4 2 4-.6 7-4 .7z',COPPER,INK,.8)
            marks+=p('M53 7l2 .4m-2 2 2 .4m-2 2 2 .4','none',GOLD,.75)
        marks+=dot(26,13,.75,LIGHT)
    else:
        marks+=p('M7 31l12-8 3 2-11 8z','#ae8060',INK,.8)+p('M12 28l3 2m0-4 3 2m0-4 3 2','none',GOLD,.9)+dot(23,21,1.2,COPPER)
    return '<defs>'+clip+'</defs><g clip-path="url(#metal)">'+marks+'</g>'

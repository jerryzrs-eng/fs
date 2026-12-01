"""Ridgepost infirmary, specimen sheets, attack gestures and first aid kit."""
from character_anims_v03 import (
    CREW_INK, CREW_PALETTES, OUT, adult_legs, adult_torso, compact_svg_defs,
    cpath, tilted_head, toolbelt_or_strap,
)
from equipment import group, svg
from strength_room import ROOM_INK, circ, ell, fixtures, gauge, lighting, rect, room_frame, rpath, trim_frame

INK = ROOM_INK
MINT = '#a3d1bc'
MILK = '#ece1b9'
GREEN = '#628d82'
OCHRE = '#dfae72'


def leaf_mark(x, y, scale=1):
    return group(f'translate({x} {y}) scale({scale})',
                 rpath('M0 9Q-8 4-7-4Q1-5 2 1Q6-6 12-7Q13 1 6 5L2 7V12H0Z', MILK, INK, 1),
                 rpath('M1 8L7-1M1 7L-3 0', stroke=GREEN, line=1.3))


def kit():
    return ''.join([rpath('M16 16V9l4-4h14l4 4v7h-5v-5H21v5z', '#9a9278', INK, 2),
                    rect(5, 15, 46, 32, GREEN, INK, 2.5, 5),
                    rpath('M8 20h40v5H8z', '#90b5a2'),
                    rpath('M7 28h42m-35 9h5m21 0h4', stroke='#3d5e54', line=1.8),
                    rect(10, 23, 4, 8, OCHRE, INK, 1, 1), rect(42, 23, 4, 8, OCHRE, INK, 1, 1),
                    leaf_mark(27, 28, .8)])


def medbay():
    colors = ('#91a99a', '#778d81', '#556c66', '#928a76', '#69867b', '#c9d8b9', '#d2ab77')
    out = [room_frame(240, colors), fixtures(54, 8, 37, GREEN, '#fff2b7'), fixtures(152, 8, 35, GREEN, '#fff2b7')]
    # Frosted pharmacy doors with drawers, glass vials, patient monitor and a folding examination cot.
    out += [rect(21, 23, 48, 61, '#5d776b', INK, 1.5, 2), rect(24, 26, 41, 35, '#a5bca5', INK, 1.2, 2)]
    for y in (39, 53):
        for j, color in enumerate([MILK, '#b58365', '#91c7bf', '#d9b776']):
            x = 27+j*9
            out += [rect(x, y-6, 5, 7, color, INK, .7, 1.1), rect(x+1, y-8, 3, 2, '#c1b48a', INK, .5)]
        out.append(rect(25, y+2, 39, 1.7, '#687966'))
    for y in (64, 74):
        out += [rect(24, y, 41, 8, '#b4b298', INK, .8, 1), rect(37, y+2, 13, 1.7, '#646e60')]
    out += [rect(79, 25, 44, 27, '#c0c1a8', INK, 1.7, 3),rect(83,29,33,17,'#314e49', INK,1,2),
            rpath('M85 39h6l2-4 2 7 3-12 2 10 3-3h9', stroke='#cce4ae',line=1.4), circ(119,44,1.6,OCHRE),
            rpath('M102 53v7h10v3',stroke='#67776c',line=2), rect(79,62,43,6,'#b19c7a',INK,1,1),
            rpath('M86 68h29l-2 16H88z','#839587',INK,1.3), group('translate(95 56) scale(.18)',kit()),
            rect(125,23,47,17,'#638578',INK,1,1),leaf_mark(138,29,.62),
            rpath('M149 29h16m-16 4h11',stroke='#dddfba',line=1.4),
            rpath('M129 71h77l4 5-80 1z','#76877b',INK,1.4),rpath('M133 76h4l-2 12h-3zm65 0h4l5 12h-4z','#859084',INK,1.1),
            rpath('M125 66l12-8 15 3 9 5h42q4 1 3 6h-76q-6 0-5-6z','#d3d1b4',INK,1.5),
            rpath('M128 65l10-5 11 3-3 3-14 2z','#e9dfbd','#8c9684',1),
            rpath('M154 64l31 .4 4 7-33 .2-5-3z','#9ebbb0','#597b73',1.1),
            rpath('M157 67l25 .2',stroke='#c4d9c7',line=1.1),
            rpath('M212 86V31q-2-4-9-1m9 1 4-2m-4 54-6 4m6-4 6 4',stroke='#475e56',line=1.5),
            rect(200,31,7,13,'#c0d6c3',INK,.95,2),rect(201,36,5,6,'#81aca7'),
            rpath('M203 45v9q0 4-5 4t-6 6',stroke='#637d72',line=1),
            lighting(240,'#e0f1c8'),trim_frame(240,colors)]
    svg('medbay',240,116,*out)


def mite(step, pose):
    # Basalt plates overlap a copper underbody. Six jointed feet alternate their stance.
    lunge = [0,-2,-6,-2][step] if pose == 'attack' else 0
    shell = '#bf8b71' if pose=='hit' and step in (0,2) else '#718575'
    parts = []
    for n in range(3):
        x=21+n*8
        move=([0,2,0,-2][(step+n)%4] if pose in ('idle','attack') else 0)
        parts += [rpath(f'M{x} 29l{3+move} 4-5 5m1-9-5 4-3 4',stroke=INK,line=2.2)]
    parts += [ell(32,26,17,8,'#ad8257',INK,1.6),
              rpath('M17 26l2-9 9-5 8 2 7 1 8 11-7 3-7-1-9 4z', shell,INK,1.8),
              rpath('M19 24l7-7 3-1-2 11zm10 3 2-12 8 2-3 8zm9-3 3-6 6 6z','#a8b398','#56675c',.9),
              rpath('M15 24l6 1 1 7-7 3-6-3 1-6z','#b18a5d',INK,1.5),
              circ(13,27.5,2,'#f8c96e',INK,.9),rpath('M10 30l-6 4 2-5m11 3-3 5-3-2',stroke=INK,line=1.5)]
    return group(f'translate({lunge if pose != "hit" else step%2*2} {step%2})',*parts)


def moth(step, pose):
    # Fan-shaped, veined wings and a luminous segmented tail distinguish the airborne species.
    flap=[.93,.56,.8,1][step]
    wings=[rpath('M27 24Q18 6 35 4l15 1-5 5 11 1-6 5q-8 5-23 8z','#84989e',INK,1.5),
           rpath('M28 23Q39 10 49 9L44 16l9 2-9 4 6 4-8 3z','#a899b0',INK,1.5),
           rpath('M30 21l9-11 7-3m-13 12 10-5m-10 9 10-.5',stroke='#dfcfb0',line=1.2),
           ell(40,13,2.2,1.5,'#c8ddbb'),ell(42,23,1.7,1.3,'#e9d5a5')]
    body=[rpath('M23 23q9 0 20 10l-4 2-9-4-9-3z','#72897c',INK,1.5),
          rpath('M33 29l-2 2m6-1-2 2m5 0-1 2',stroke='#dceba4',line=1.6),
          ell(23,24,6,5,'#d1b885',INK,1.5),circ(20,23,1.6,'#324a46'),
          rpath('M22 20q-4-9-8-7m10 7q1-8-3-10m2 17-4 5m8-4-3 5',stroke=INK,line=1.3)]
    return group(f'translate({-step*2 if pose=="attack" else step%2} {step%2*2})',
                 group(f'translate(27 24) scale(1 {flap}) translate(-27 -24)',*wings),*body)


def creature_frame(draw, pose, col):
    art = draw(col,pose)
    if pose == 'hit':
        art=group(f'translate({3-col} 0) rotate({[8,-8,4,0][col]} 29 25)',art)
        if col<2: art+=rpath('M10 20l-4-5m6 2-2-6m-3 12-5-1',stroke='#ffe7ab',line=1.8)
    if pose == 'fall':
        scale=[.9,.72,.51,.25][col]
        art=group(f'translate(28 38) scale(1 {scale}) rotate({-col*5}) translate(-28 -38)',art)
    return art


def resident(i,pose,s):
    skin,shade,_,shirt,shadow,accent,_=CREW_PALETTES[i]
    dx=[0,-1,2,0][s] if pose=='strike' else [0,-1,-2,0][s]
    dy=[0,1,-1,1][s]
    hand=([(17,29),(12,31),(29,25),(22,27)] if pose=='strike' else [(20,31),(22,28),(19,27),(22,30)])[s]
    x,y=hand
    body=group(f'translate({dx} {dy})',adult_torso(i,0),toolbelt_or_strap(i),
               cpath(f'M11 24q-4 0-4 4l5 5 {x-12} {y-33} -1-3 -{max(0,x-14)} {30-y}z',shirt),
               circ(x,y,2.3,skin,CREW_INK,.9), tilted_head(i,tilt=[-3,-7,3,0][s],alert=True))
    figure=adult_legs(shirt,shadow,'stand')+body
    if pose=='hit':
        figure=group(f'rotate({[-10,-15,-6,0][s]} 14 48)',figure)
    if pose=='down':
        angle=[-10,-37,-65,-85][s]
        figure=group(f'translate({[0,6,17,25][s]} {s*.4}) rotate({angle} 16 48)',figure)
    return group('translate(16 0)',figure)


def generate():
    medbay()
    svg('medicalKit',64,64,group('translate(4 5)',kit()))
    for name,draw in [('shaleMite',mite),('glowMoth',moth)]:
        svg(name,64,44,creature_frame(draw,'idle',0))
        cells=[group(f'translate({c*64} {r*44})',creature_frame(draw,pose,c))
               for r,pose in enumerate(('idle','attack','hit','fall')) for c in range(4)]
        svg(name+'-anim',256,176,*cells)
    for i in range(6):
        cells=[group(f'translate({c*64} {r*54})',resident(i,pose,c))
               for r,pose in enumerate(('strike','aim','hit','down')) for c in range(4)]
        svg(f'person-{i}-combat',256,216,*cells)
        path=OUT/f'person-{i}-combat.svg'
        path.write_text(compact_svg_defs(path.read_text(encoding='utf8')),encoding='utf8')


if __name__=='__main__':
    generate()

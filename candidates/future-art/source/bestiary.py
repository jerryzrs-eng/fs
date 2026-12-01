from art import *

# Side-view studies. Torso, striking appendage and grounded limb each have a separate pivot.
SPECIES = [
('tileback','瓦脊獾','#9c8266','M10 32Q8 20 22 16L23 10 29 15 32 8 37 15 42 12 46 21 53 25 54 31 45 34 37 33Q25 41 14 35Z','M15 25l8-8 6 2-6 7zm10 3 8-11 6 2-7 10zm11-2 6-8 3 4-4 7z','M39 28l9-5 8 4 3 4-9 3-8-1z','M17 31l7 1-2 8 3 3-9 .2 1-5z',17,31,40,29),
('sailmoth','烛帆蛾','#b29386','M16 31Q23 22 32 24L40 20 47 23 48 27 41 31 28 34 20 34Z','M24 29l10-5 4 2-9 6z','M29 27Q13 24 10 6L23 10 29 7 37 19 41 8 46 6 44 21 38 28Z','M22 30l4 1-3 7-8 5 6-7z',23,31,32,27),
('wellheron','井冠涉禽','#839b95','M17 25Q24 18 31 23L37 23Q32 13 42 10L46 14Q40 18 44 24Q46 32 33 34L20 31 9 32Z','M13 30l12-7 7 3-7 5z','M39 14l3-8 4 4 6-3-3 5 12 3-12 3-8-1z','M24 31l4 .5-1 7 5 4-10 1 3-3z',25,32,41,15),
('lanternslug','灯囊蛞蝓','#929877','M6 40Q6 37 14 36Q17 26 25 30L37 28 44 21Q50 20 51 27L49 34 55 38Q50 44 36 43L15 43Z','M16 35q-2-13 10-16 12-3 13 9 0 8-12 10z M22 31q-3-7 4-9 9-2 8 6-1 5-7 5z','M40 28l4-11-2-4 2-4 4 1 1 4-2 3-2 12zm8 1 5-10-1-3 2-3 3 2-1 4-6 11z','M13 38q8 2 19 0l5 3-9 2-14-1z',17,39,42,28),
('reelcrab','卷轴钳蟹','#ae755e','M13 31L19 21 29 17 40 18 48 25 45 34 26 37 16 35Z','M19 27l10-7 9 1 5 6-10-1-8 5z','M36 29l8-6 3-9 10-4-4 8 6-2-2 7-8 4-8 7z','M19 29l5 4-10 5-5 6 1-8z',21,31,38,29),
('ashray','灰裙滑鳐','#95889b','M8 28L19 25 30 21 42 23 50 27 55 31 45 33 30 31 21 35 12 33 3 38Z','M22 27l10-4 9 2-7 2-6 3z','M26 26L11 18 8 8Q24 10 37 21L43 24 38 26Z','M25 30l12-2-7 9-11 4z',28,30,31,25),
('shardram','瓷角岩羊','#a09b80','M12 31L15 21 23 17 37 18 43 13 51 18 52 26 44 28 40 33 27 35 17 34Z','M16 24l7-5 4 3-4 6zm12-3 8-1 4 4-8 4z','M39 21Q32 11 39 6Q46 1 53 7L47 6Q38 9 44 15L50 16 54 22 49 26 43 24Z','M18 31l6 1-2 6 3 5-6 .3-2-6z',20,32,42,21),
('sporehound','伞菌猎犬','#968771','M7 23L15 25 21 20 32 22 42 17 49 17 53 25 46 30 38 30 32 35 22 31 13 34Z','M19 22l-2-6-6 1q3-8 10-6l5 6-5-.3 2 5zm11 0 2-9-4-1q5-8 12-4l3 6-7-1-2 10z','M39 24l6-7 6 2 2 6 7 2-3 4-11-1z','M18 29l7 2-5 7-3 1-2 4-6 .5 4-7 4-2z',20,30,42,25)
]

def rig(id,name,category,defs,hip,shoulder,eye,accent):
    rows=[]
    for state in range(5):
        row=[]
        for k in range(4):
            sway=[[0,-2,0,1],[-4,0,4,0],[-7,-14,14,3],[0,-14,-8,0],[0,-18,-50,-83]][state][k]
            foot=[[0,0,0,0],[-25,4,24,0],[0,8,-15,-4],[0,15,8,0],[0,-8,-16,-20]][state][k]
            strike=[[0,2,0,-3],[5,0,-6,0],[7,-30,29,3],[0,18,9,0],[0,-6,-10,-15]][state][k]
            dy=([0,-1,0,-1] if state==1 else [0,0,0,0])[k]
            flying=id in ('fauna-sailmoth','fauna-ashray')
            if flying and state in (0,1):
                strike=[-11,4,23,5][k]
                dy=[-2,-3,-1,0][k]
            if state==2:
                # Predators spring forward; horns dip and rise; claws sweep sideways.
                dx=[0,-2,3,0][k]
                if id=='fauna-shardram': strike=[0,18,-22,-4][k]
                if id=='fauna-reelcrab': strike=[0,-17,40,5][k]
            else:
                dx=0
            if state==4:
                # Each anatomy settles onto its own contact point.
                root=f'translate(0 44) scale(1 {[1,.83,.58,.30][k]}) translate(0 -44)'
                if category=='人形敌人':
                    root=f'translate({[0,0,4,12][k]} 0) rotate({[0,-17,-45,-74][k]} 26 41)'
                    foot=[0,8,24,37][k]
                elif flying:
                    root=f'translate(0 {[0,3,6,10][k]}) rotate({[0,7,13,16][k]} 29 31)'
                    strike=[0,15,37,63][k]
                sway=[0,-6,-10,-16][k]
            else:
                root=f'translate({dx} {dy})'
            def rotate(a,pivot): return f'rotate({a} {pivot[0]} {pivot[1]})'
            far=use('limb','translate(8 -1) '+rotate(-foot,hip))
            if id in ('fauna-shardram','fauna-sporehound','fauna-tileback','fauna-reelcrab'):
                far+=use('limb','translate(16 0) '+rotate(-foot*.75,hip))
            torso=use('body')+use('arm',rotate(strike,shoulder))
            if eye:
                torso+=dot(*eye,1.5,accent)+dot(eye[0]+.4,eye[1],.55,INK)
            row.append(group(root,far+group(rotate(sway,hip),torso)+use('limb',rotate(foot,hip))))
        rows.append(row)
    atlas=sheet(id,64,48,rows,defs)
    DATA.append(dict(id=id,name=name,category=category,family='敌对',atlas=atlas,states=['待机','移动','攻击','受击','死亡'],anchor=[32,48],fps=[4,8,9,10,6],loop=[True,True,False,False,False]))

def parts(body,arm,limb):
    return ''.join(f'<g id="{key}">{drawing}</g>' for key,drawing in [('body',body),('arm',arm),('limb',limb)])

def generate():
    for key,name,color,body,mark,arm,leg,hx,hy,sx,sy in SPECIES:
        torso=p(body,color)+p(mark,GOLD,INK,.85)
        face_x,face_y,lines,highlights=FIELD_MARKS[key]
        fixed_face=key in ('sailmoth','ashray','reelcrab','lanternslug')
        gaze=dot(face_x,face_y,1.8,LIGHT)+dot(face_x+.35,face_y,.85,INK)
        movable=p(arm,color)+p(lines,'none',INK,.9)
        torso+=p(highlights,'none',LIGHT,.9)
        if fixed_face: torso+=gaze
        else: movable+=gaze
        limb=p(leg,IRON)+p(f'M{hx+1} {hy+3}l2 .5','none',STEEL,.9)
        rig('fauna-'+key,name,'变异生物',parts(torso,movable,limb),(hx,hy),(sx,sy),None,LIGHT)
    for i,(key,name,hood,gear,crest) in enumerate(RAIDERS):
        cloth=[TEAL,CLAY,IRON,'#847686','#958868','#786c62'][i]
        body=p('M19 33l2-13 5-5 9 1 6 6-3 8 2 5-8 4-13-2z',cloth)
        body+=p('M21 28l16-2 .4 3-17 2z',COPPER)+dot(30,28,1.5,GOLD)
        body+=p('M23 14q-2-10 5-12 10-2 13 7l-.5 6-4 5-7 .5z','#be906e')+p(hood,cloth)+p(crest,GOLD,INK,.7)
        arm=p('M23 19q-4 0-5 4l-2 7 5 3 9-2-.2-4-8 1 3-6z',cloth)+p(gear,STEEL,INK,1.05)+dot(26,29,2,'#ac8065')
        limb=p('M21 31l7 1-1 7 3 2 1 3-10 .2-.5-4z',IRON)+p('M21 39l6 1 4 2v2H20z','#5e5146',INK,.8)
        rig('foe-'+key,name,'人形敌人',parts(body,arm,limb),(23,33),(22,21),(36,11),GOLD)

RAIDERS=[
('shutter','百叶面罩客','M21 12l1-8 7-3 8 1 5 5-2 9-9 2-4-5z','M23 27l4-2 12-1 5-8 4 1-5 11-16 4z','M29 8l11-2-.2 2-10 2zm1 4 10-2-.5 2-9 2z'),
('toll','断桥收税人','M19 8l5-3 1-4 11 .5 3 3 5 2-4 2-12-.2-7 2z','M24 31l-2-3 19-12 3-7 4 1-2 8z','M26 3l10 .5 1 2-12 .3z'),
('sifter','沙筛背夫','M19 19Q15 2 26 1q12-2 15 6l-6-1q-9-1-8 10l-4 6z','M24 26l6-7 12 2 4 12-11 5-10-6z','M28 26l4-4 8 2 2 7-7 3-6-3z'),
('chime','悬铃引路人','M22 13l-2-6 4-5 4 3 3-4 3 3 5-2 1 6-9 3-5 7z','M22 34l18-21-.5-8 3 .2 1 7 5-2-.2 4-7 2-16 20z','M22 8l6-3 1 2-6 4z'),
('vane','风旗斥候','M20 11l5-9 9-.5 3 3 7-.5-4 4-13 2-5 6z','M23 31l3-5 13-3 9-4 2 3-9 5-12 4z','M22 7l-7-5 10 1 2 3z'),
('sink','沉井铁卫','M20 14l1-9 5-4 10 1 6 4-1 9-7 4-7-1-1-5z','M22 24l10-5 9 3-1 13-8 6-9-6z','M28 8l12-1-.5 4-11 2z')]


FIELD_MARKS = {
    'tileback':(50,27,'M48 31l6-1m-8-3 1-2','M17 24l6-5m6 6 5-7m4 6 4-5'),
    'sailmoth':(43,24,'M14 10l18 13m-14-8 2 4 9 3m8-1 5-11','M24 29l6-3m3 1 3-2'),
    'wellheron':(45,13,'M49 14l9 1m-16-4 2-2','M18 29l7-4m1 3 3-2m5 1 2-2'),
    'lanternslug':(48,25,'M45 15l1-3m7 7 2-3','M19 30q2-10 10-10m-4 11q-2-5 2-6m8 11 5-2'),
    'reelcrab':(42,24,'M45 24l4-5m-.5-4 4-2','M19 26l9-5m5 .5 6 2m-18 8 4 1'),
    'ashray':(49,28,'M12 12l20 11m-12-5 2 5 9 2','M19 27l9-4m6 4 5-2m-18 7 3-2'),
    'shardram':(48,20,'M40 8l4 2m-6 1 4 1m-5 2 4 .5m8 9 3-1','M18 23l5-3m7 3 5-1'),
    'sporehound':(50,24,'M44 23l3-3m3 9 6-1','M13 15q3-4 7-3m12-1q3-4 7-2m-12 19 5-2')
}

from art import *
import xml.etree.ElementTree as ET

# Torso patterns use the same 24-unit cutting table. Neck at (12,3).
CUTS=[
'M3 5L8 2Q12 8 16 2L20 4 20 17 22 26 3 26 5 16Z',
'M2 5L7 1 12 5 17 1 22 6 19 14 22 23 14 25 11 22 3 25 5 13Z',
'M2 6L8 2 11 4 16 1 21 4 19 15 23 31 14 28 12 25 8 29 1 30 5 16Z',
'M1 5L8 0 12 4 17 1 22 5 23 14 19 12 20 23 5 25 5 12 1 16Z',
'M4 2L7 2 8 9 16 9 17 2 20 3 19 12 23 28 2 28 6 12Z',
'M0 8L7 1 13 3 17 1 24 8 21 14 18 13 18 23 7 24 5 15 2 16Z',
]
# Role-specific fittings are full shapes, independent of the tailoring pattern.
CATALOG="""
mill 面粉工围裙 4 #b4a285 M6,14Q11,17,18,13L17,21,8,22Z
porter 索道搬运背心 0 #96775d M5,4L8,3,19,18,16,21ZM13,16L20,14,20,20,15,22Z
cook 炊事折襟 1 #d4ceac M8,3L16,7,10,17,7,17,12,8Z
scribe 誊图短衫 1 #809c94 M14,11H20L19,17H14ZM15,11L15,7,16,7,16,11Z
laundry 漂洗罩衫 3 #8199aa M4,9L8,5,12,10,17,5,21,8,13,15Z
patch 补缀马甲 0 #a78371 M4,16L10,14,12,21,5,23ZM16,7L20,8,19,12,15,11Z
greenhouse 苗床褂 2 #8a995f M8,14Q6,7,12,8Q15,10,11,14Q16,7,19,10Q19,15,12,16L10,21Z
lamplighter 点灯披肩 5 #ad8157 M6,6L12,12,17,5,20,8,13,17,3,10Z
binder 装订工背带 4 #a69375 M6,15L16,13,18,20,8,22ZM8,15L9,21M12,14L13,21
dock 码头粗呢衣 3 #647f8e M3,6L9,3,12,8,8,11ZM17,3L21,5,17,11,14,8Z
welder 烧釉隔热围裙 4 #af7961 M6,10L18,10,19,18,12,21,5,18ZM7,12H17
courier 邮路风衣 2 #9a946d M4,5L8,3,19,19,15,21ZM14,17L21,16,22,22,15,23Z
diver 潜井压力衣 3 #638d86 M6,6Q12,0,18,5L19,10Q13,16,6,10ZM8,7Q12,4,16,7L16,9H8Z
medic 随诊斜襟 2 #bac6b0 M18,4L20,7,10,18,5,18ZM13,17H20V23H13Z
radio 调频技师衫 1 #818ba1 M6,9H12V19H6ZM7,9L8,4,9,9ZM8,12H11V14H8Z
beekeeper 孢粉采样罩 5 #b5a16f M4,7L8,4,12,6,17,3,21,7,17,14,9,15ZM7,8L18,7,16,11,9,12Z
surveyor 等高线披风 5 #898f71 M2,9Q6,5,10,9T22,7L20,11Q16,14,10,12T3,13Z
chemist 蒸馏操作服 0 #728f94 M5,12H8V17Q10,21,7,22Q4,22,5,18ZM11,12H14V19Q13,23,11,20Z
turbine 透平检修服 4 #a28c62 M6,12H18V18H6ZM8,13V16M11,13V16M15,13V16
climber 攀岩索具衣 1 #a97767 M4,7L7,5,18,18,15,20ZM17,5L20,7,8,21,5,18Z
shale 页岩片甲 0 #707d76 M4,8L18,5,20,9,6,12ZM5,14L19,11,20,15,6,18ZM6,20L19,17,19,20,7,23Z
warden 闸门守卫甲 5 #738f8d M4,5L10,3,13,9,9,15,2,11ZM15,7L19,4,23,8,21,13,16,12Z
mirror 镜面护胸 0 #969e9c M6,7L15,4,20,8,18,16,11,20,5,14ZM8,8L14,6,10,15Z
mantis 螳肩防割服 3 #839261 M0,7L6,2,10,5,6,13ZM15,4L19,2,24,8,19,11Z
blast 避震褶甲 2 #8b7c75 M4,9L19,7,20,10,5,13ZM5,15L19,12,19,16,6,19Z
shell 螺壳护卫服 5 #9b8970 M5,10Q6,2,15,5Q22,8,17,15Q11,20,7,14Q6,9,12,8Q17,8,15,12L11,13Z
sled 雪橇护卫袄 2 #9faaa4 M2,6L7,1,10,4,13,2,15,4,18,1,22,5,19,10,16,9,13,12,9,9,6,11Z
mesh 环网衬衣 3 #7c8788 M4,9L7,6,17,16,14,19ZM9,6L12,5,20,12,18,15ZM5,15L15,5,18,6,8,18Z
bastion 垛墙重甲 3 #73838c M3,7L7,4,9,8,12,5,15,8,18,3,22,6,18,16,8,18Z
night 夜巡暗纹袍 2 #736e82 M5,4L10,2,15,7,12,11ZM17,4L20,6,12,17,7,18Z
""".strip().splitlines()

def garment(row):
    key,name,cut,color,detail=row.split()
    body=p(CUTS[int(cut)],color)+p('M5 23l4-9-1 8z','#445857','none')+p(detail,GOLD if int(cut)==4 else STEEL,INK,.85)
    body+=p('M7 4l4 3 5-4','none',LIGHT,.8)+dot(11.5,9,.8,COPPER)
    return key,name,body

def torso_pose(state,step):
    x=[0,-.25,0,.75][step] if state==0 else 0
    y=[0,-1.15,.45,-.35][step] if state==0 else [.25,-1.15,.25,-1.15][step]
    return f'translate({8+x} {22+y}) scale(.64)'

def outfits():
    for i,row in enumerate(CATALOG):
        key,name,body=garment(row)
        id='coat-'+key
        icon=svg(id,64,64,card(group('translate(14 10) scale(1.5)',body),TEAL))
        rows=[[use('cloth',torso_pose(s,k)) for k in range(4)] for s in range(2)]
        atlas=sheet(id+'-worn',32,54,rows,f'<g id="cloth">{body}</g>')
        DATA.append(dict(id=id,name=name,category='服装',family=['工作服','功能服','防护服'][i//10],icon=icon,atlas=atlas,anchor=[16,54],states=['待机','移动']))

HEADS="""
locks 灯芯 阿绫 M5,8Q4,2,11,2L11,6,9,7,9,15,6,17Z
badge 驿长 柏舟 M6,8L8,3,17,1,24,4,25,7,15,7,9,11Z
veil 采粉员 南乔 M4,8Q8,-1,18,2L24,6,18,7,10,6,7,17,4,19Z
clip 记谱员 余弦 M6,9L7,4,12,3,10,6,14,4,17,5,10,10Z
knots 织工 青禾 M4,9Q1,4,5,3Q8,1,11,4L12,8,9,11ZM7,10L10,9,9,18,6,21Z
pilot 渡手 井川 M5,8Q7,0,17,1L23,4,26,8,20,8,16,6,10,12,9,17,6,17Z
wrap 测绘员 远岑 M5,9L8,3,16,1,22,4,24,7,17,6,9,10,7,18,4,17Z
ear 听漏员 辛泉 M6,14Q4,6,10,3Q17,-1,23,4L22,6Q15,1,10,6L9,14Z
plait 种子员 鹿宁 M7,7Q3,7,4,11L2,14,5,17,3,20,6,23,9,20,7,17,10,14,8,11Z
brim 炉工 砚石 M3,9L7,6,8,3,18,1,22,4,23,6,28,7,24,9,16,7,6,11Z
kerchief 架线员 迟荻 M4,10Q5,0,16,2L24,5,21,8,14,6,8,11,6,18,3,15Z
hood 守夜人 朔北 M4,16Q2,0,15,1Q23,1,25,8L21,7Q10,2,10,15L8,21,4,20Z
""".strip().splitlines()

def residents():
    ns='{http://www.w3.org/2000/svg}'
    ET.register_namespace('',ns[1:-1])
    for i,line in enumerate(HEADS):
        key,role,name,hat=line.split()
        base=[1,0,3,2,5,4][i%6]
        tree=ET.parse(GAME/f'public/assets/art/person-{base}-anim.svg').getroot()
        cells=list(tree)[1:9]
        olddefs=list(tree[0])
        head=p(hat,[CLAY,IRON,TEAL][i%3],INK,.85)+p('M7 8q3-4 7-4','none',GOLD,.75)
        if key=='ear': head+=dot(8,13,3,IRON)+dot(8,13,1.5,GOLD)
        cloth=garment(CATALOG[[7,11,15,3,5,9,16,12,6,10,17,29][i]])[2]
        rows=[[] for _ in range(6)]
        layers=[]
        for j,cell in enumerate(cells):
            # Insert costume at the torso, below the front arm. Hair follows the head tilt.
            groups=cell.findall(ns+'g')
            head_group=groups[-1] if 'rotate' in groups[-1].get('transform','') else cell
            head_group.append(ET.Element(ns+'use',href='#headdress'))
            # Store the outfit replacement slot between the shirt and near arm.
            split=list(cell).index(groups[0])+1
            for layer,nodes in [('base',list(cell)[:split]),('front',list(cell)[split:])]:
                drawing=''.join(ET.tostring(c,encoding='unicode') for c in nodes)
                layers.append(f'<g id="{layer}{j}">{drawing}</g>')
            behind,front=use('base'+str(j)),use('front'+str(j))
            rows[j//4].append(behind+use('uniform',torso_pose(j//4,j%4))+front)
            rows[2+j//4].append(behind)
            rows[4+j//4].append(front)
        markup=''.join(layers)
        definitions={n.get('id'):ET.tostring(n,encoding='unicode') for n in olddefs}
        selected=set()
        while True:
            needed={key for key in definitions if f'#{key}"' in markup}-selected
            if not needed: break
            selected.update(needed)
            markup=''.join(definitions[key] for key in sorted(needed))
        defs=''.join(value for key,value in definitions.items() if key in selected)
        defs+=f'<g id="headdress">{head}</g><g id="uniform">{cloth}</g>'
        id='crew-'+key
        atlas=sheet(id,32,54,rows,defs+''.join(layers))
        DATA.append(dict(id=id,name=name,category='居民',layerRows=dict(base=2,front=4),family=role+' · '+('女' if base%2 else '男'),atlas=atlas,anchor=[16,54],states=['待机','移动']))

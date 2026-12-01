"""Pack editable shapes into one transparent SVG. Shared poses only refer to plate IDs."""
from pathlib import Path
import json,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]
src=json.loads((root/'source/plates.json').read_text())
ink='#303b38'
def path(d,fill,stroke=ink,w=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def circle(x,y,r,c):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" stroke="{ink}" stroke-width=".65"/>'
parts={}
def add(id,w,h,svg):
    assert id not in parts and svg
    parts[id]=(w,h,svg)
for i,pal in enumerate(src['palette']):
    skin,shade,hair,shirt,shadow,accent,_=pal
    add(f'torso{i}',32,24,'<g transform="translate(0 -18)">'+src['torsos'][i]+'</g>')
    head=src['heads'][i]
    add(f'hair{i}',32,28,head['hair'])
    if head['back']:add(f'back{i}',32,28,head['back'])
    for j,other in enumerate(src['palette']):
        forms=[1,.98,1.03,.96,1.055,.99]
        cheeks=['M13.1 17.6l1.1-.2','M13.6 17.3l.3 .1m1.3-.6 .3 .1','M10.4 16l1.4 1.1',
                'M13 17.7q.8 .5 1.5 .2','M16.5 21l2 .3','M13.4 17.8l.3-.2m1.4-.4 .2-.2']
        face=head['face'].replace(skin,other[0]).replace(shade,other[1])+path(cheeks[i],'none',other[1],.55)
        add(f'face{i}-{j}',32,27,f'<g transform="translate(16 0) scale({forms[i]} 1) translate(-16 0)">{face}</g>')
    add(f'sleeve{i}',12,10,path('M2 2q3-2 8 0l1 4-2 2-7 .3Q0 6 2 2z',shirt)+path('M7 2l.5 5','none',accent,.85))
    add(f'arm{i}',12,8,path('M2 2q3-1 8 .4l.2 3-8 .5q-1-2 0-4z',skin)+path('M4 5l5-.1','none',shade,.6))
    add(f'hand{i}',7,7,path('M1 2l2-1 2 .5.8 2-.6 2.1-2.5.4-1.5-1z',skin)+path('M3 2.4l2 1','none',shade,.65))
for i,(base,trim) in enumerate([('#70877a','#465e51'),('#957c62','#685742'),('#5e7386','#495765')]):
    add(f'leg{i}',13,10,path('M1 2Q5 .1 11 1.7l1 6-9 .3Q1 7 1 2z',base)+path('M3 6.8l8-.4','none',trim,1.4))
for i,(base,trim) in enumerate([('#53564b','#a59d7f'),('#7b5849','#c6a47b'),('#515f65','#a3aca3')]):
    add(f'boot{i}',13,9,path('M2 1l5-.2 1 3 3 1 1 2-1 1H1l-.2-3z',base)+path('M1.5 6.5h9.4m-7-3.7 2 .1','none',trim,.85))
for key,svg in [('bib',path('M1 2l5 2 7-3 .5 4-2 6-7-.5z','#758d85')+path('M4 5l6-.7m-5 3 4-.4','none','#c0c6a6',.9)),('strap',path('M2 0l2 1 9 10-2 2z','#af885a')+circle(8,7,1.6,'#dcbb78'))]:
    add(key,16,14,svg)
for entry in src['coats']:add(entry['id'],26,34,entry['svg'])
for entry in src['weapons']:add(entry['id'],62,36,entry['svg'])
for entry in src['looks']:add(entry['id'],32,28,entry['hat'])
# All handheld tools use the local grip (10,17), independent of hand orientation.
steel='#9eb3a8';copper='#b87d58';gold='#e6be70'; dark='#596b65'
tools={
'wrench':('M4 22l-2-3 15-12q-1-6 6-6l-2 4 3 2 4-3q1 8-7 7z','M6 18l10-8'),
'pan':('M3 21l-1-2 13-7q-4-7 4-10 10-3 13 4 3 9-11 10l-4-1z','M18 7q5-5 11-1'),
'valve':('M6 21l-3-3 8-5q-3-7 3-11 9-5 14 3 5 9-5 12-6 2-9-2z','M15 6l9 6m-10 0 10-8'),
'medical':('M5 22l-2-2 6-6-1-2 9-8 2 1 3-3 3 4-4 2 1 2-9 8-2-1z','M14 11l3 3m-1-6 3 3'),
'extinguisher':('M5 14l3-5h4l1-5 5-2 6 2 2 3-3 1-4-3-3 1-1 5 3 3v9l-12 .2z','M8 15h8m-6 3h4'),
'barbell':('M2 17l2-5 3 1-1 4 18-7-.2-4 4-1 2 8-4 2-1-2-19 7-1 3-4-1z','M9 16l14-5'),
'scope':('M4 20l-1-4 8-4 1 1 12-7-.5-2 4-2 4 8-4 2-1-1-14 7-1-1z','M15 12l8-4'),
'mic':('M6 22l-2-2 11-11q-3-6 3-8 7-2 8 5 1 6-7 6z','M18 4l5 4m-6-1 3 3'),
'probe':('M3 22l-1-3 9-8 2 1 8-7 2 1-9 9 .2 2z','M7 18l4-4'),
'token':('M8 13l5-2 5 3 1 5-5 3-6-2-2-4z','M10 16l3-2 3 2-2 3z'),
'lamp':('M5 20l2-7 5-2 2-6q5-6 10 0l2 7-2 7-11 1-2-2z','M17 7l5-.5 1 7-7 1z')}
for i,(key,(d,line)) in enumerate(tools.items()):
    add('tool-'+key,34,25,path(d,[steel,copper,dark,gold][i%4])+path(line,'none','#f6dfa9',1))
add('flash',12,12,path('M1 5l5-1 3-3-1 4 4 1-5 1 1 4-4-4-3 1z',gold,'#cc8155',.65))
add('spray',16,12,path('M1 8l13-6-7 6zm4 2 10-3-4 3z','#a3d1cd','none'))
# Shelf pack with a transparent gutter. Each nested viewport clips only its own plate.
x=y=row=0;rects={};cells=[]
for id,(w,h,svg) in parts.items():
    if x+w+2>512:x=0;y+=row+2;row=0
    rects[id]=[x,y,w,h]
    # IDs in each imported weapon are local to its SVG source; namespace before packing.
    svg=svg.replace('id="metal"',f'id="{id}-metal"').replace('url(#metal)',f'url(#{id}-metal)')
    cells.append(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{svg}</svg>')
    x+=w+2;row=max(row,h)
height=y+row
(root/'assets/parts.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="512" height="{height}" viewBox="0 0 512 {height}">'+''.join(cells)+'</svg>')
looks=[dict(id='look-'+str(i),name='居民 '+str(i+1),base=i,coat='none') for i in range(6)]
for i,e in enumerate(src['looks']):looks.append(dict(id=e['id'],name=e['name'],base=e['base'],coat=src['coats'][[7,11,15,3,5,9,16,12,6,10,17,29][i]]['id']))
metadata=dict(parts=rects,looks=looks,coats=[{k:e[k] for k in ('id','name')} for e in src['coats']],
              weapons=[{k:e[k] for k in ('id','name','family')} for e in src['weapons']])
for item in metadata['weapons']:
    item['grip']=[22,23]
    item['support']={'步枪':[40,13],'重型':[39,16]}.get(item['family'])
metadata['schema']=1
metadata['frame']={'width':80,'height':72,'origin':[40,66],'legacyOrigin':[16,54]}
(root/'catalog.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=1)+'\n')

"""Refresh editable vector inputs from two pinned Git objects. Run inside repository."""
from pathlib import Path
import subprocess,json,xml.etree.ElementTree as E, shutil,runpy,tempfile
root=Path(__file__).resolve().parents[1]
repo=root.parents[1]
BASE='4a5f20f6339ca25584d47c4d4e3744cb8c68a35e'
ART='746c930c0bed81fa934959a69d669e82e10c2a85'
def blob(ref,path):
    return subprocess.check_output(['git','-C',str(repo),'show',ref+':'+path])
def write(path,data): (root/path).write_bytes(data)
def group(ref,path,id):
    doc=E.fromstring(blob(ref,path))
    g=next(node for node in doc.iter() if node.get('id')==id)
    for n in g.iter(): n.tag=n.tag.split('}')[-1]
    return ''.join(E.tostring(n,encoding='unicode') for n in g)
for i in range(6):
    name=f'person-{i}-anim.svg'
    write('assets/'+name,blob(BASE,'public/assets/art/'+name))
for name in ['power','water','diner','strengthRoom']:
    write(f'assets/{name}.svg',blob(BASE,f'public/assets/art/{name}.svg'))
prefix='candidates/future-art/'
items=json.loads(blob(ART,prefix+'library.js').decode().split(' = ',1)[1].rstrip()[:-1])['items']
src=dict(coats=[],weapons=[],looks=[],heads=[],torsos=[])
# The baseline generator only writes under its __main__ guard.
with tempfile.TemporaryDirectory() as tmp:
    module=Path(tmp)/'population_v03.py'
    module.write_bytes(blob(BASE,'src/art/population_v03.py'))
    originals=runpy.run_path(str(module))
adult_head=originals['adult_head']
adult_back_hair=originals['adult_back_hair']
adult_torso=originals['adult_torso']
CREW_PALETTES=originals['CREW_PALETTES']
src['palette']=CREW_PALETTES
for i in range(6):
    # Keep hair, ear jewellery and headwear together. Mouth, eyes and brows remain with face.
    nodes=list(E.fromstring('<g>'+adult_head(i)+'</g>'))
    first=2+(i in (1,3,5))
    count=[4,3,3,2,2,5][i]
    face=[*nodes[:first],*nodes[first+count:]]
    xml=lambda ns: ''.join(E.tostring(n,encoding='unicode') for n in ns)
    src['heads'].append(dict(face=xml(face),back=adult_back_hair(i),hair=xml(nodes[first:first+count])))
    src['torsos'].append(adult_torso(i))
for item in items:
    cat=item['category']
    if cat not in ('居民','服装','武器'):continue
    path=prefix+item['atlas']['file']
    key=item['id']
    entry=dict(id=key,name=item['name'])
    if cat=='居民':
        src['looks'].append(dict(**entry,hat=group(ART,path,'headdress'),base=[1,0,3,2,5,4][len(src['looks'])%6]))
    elif cat=='服装':src['coats'].append(dict(**entry,svg=group(ART,path,'cloth')))
    else:src['weapons'].append(dict(**entry,svg=group(ART,path,'prop'),family=item['family']))
(root/'source/plates.json').write_text(json.dumps(src,ensure_ascii=False,indent=2)+'\n')
for name,source in [('phaser.min.js','dist/phaser.min.js'),('PHASER-LICENSE.txt','LICENSE.md')]:
    shutil.copyfile(repo/'node_modules/phaser'/source,root/'vendor'/name)

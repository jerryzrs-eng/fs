"""Run from any directory with Python 3.8+ and the v0.3.1 repository checkout."""
from art import *
import weapons, wardrobe, bestiary, locations

def main():
    DATA.clear()
    weapons.generate()
    wardrobe.outfits()
    wardrobe.residents()
    bestiary.generate()
    locations.generate()
    assert len(DATA)==98 and len({item['id'] for item in DATA})==98
    for item in DATA:
        if 'atlas' in item:
            count=len(item['states'])
            item.setdefault('fps',[4,8,1][:count])
            item.setdefault('loop',[True]*count)
    manifest=dict(version=1,baseline='4a5f20f6339ca25584d47c4d4e3744cb8c68a35e',
                  hand=dict(idle=IDLE,walk=WALK,stowed=[(6,32,91)]*4),items=DATA)
    (ROOT/'library.js').write_text('window.LIBRARY = '+json.dumps(manifest,ensure_ascii=False,indent=2)+';\n',encoding='utf8')

if __name__=='__main__':
    main()

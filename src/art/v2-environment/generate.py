"""Selected plates from #24 adapted to the production #28 room and battle grid."""
from pathlib import Path
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / 'public' / 'assets'
OUT = ASSETS / 'presentation-v2' / 'environment'
SVG = 'http://www.w3.org/2000/svg'
ET.register_namespace('', SVG)
ET.register_namespace('xlink', 'http://www.w3.org/1999/xlink')

# Cabinet, crate labels and the recessed dial use the shapes and pigments in
# 746c930c:candidates/future-art/source/locations.py. Keep the existing ward,
# shelves, doors and character workstations at their original world anchors.
def decorate(name, overlay):
    original = (ASSETS / 'art' / (name + '.svg')).read_text()
    plate, end = original.rsplit('</svg>', 1)
    (OUT / (name + '.svg')).write_text(plate + overlay + '</svg>' + end)


def dial(x, y, r):
    return f'''<g transform="translate({x} {y}) scale({r / 10})" stroke="#283737">
      <circle r="10" fill="#536763"/><circle r="7.8" fill="#e4dbc0"/>
      <path d="M-6 1h1.5m.8-5.5 1 1M0-6v1.5m4-3-.8 2M6 1H5" fill="none" stroke="#85574c"/>
      <path d="M-1 1 4.6-3.2" fill="none" stroke-width="1.4"/><circle r="1.1" fill="#bc7858"/>
    </g>'''


def tag(x, y, width):
    return f'''<g transform="translate({x} {y}) scale({width / 12})">
      <rect width="12" height="5" rx=".6" fill="#e4dbc0" stroke="#536763" stroke-width=".65"/>
      <path d="M2 1.7h7m-7 1.6h4" stroke="#536763" stroke-width=".6"/>
    </g>'''


def clinical():
    cart = '''<g stroke="#344944" stroke-linejoin="round">
      <path d="M162 84h23v2h-23zM165 79v10m17-10v10" fill="#8daba1"/>
      <rect x="162" y="72" width="23" height="12" rx="1.3" fill="#688a7d"/>
      <rect x="164" y="74" width="19" height="3.5" rx=".6" fill="#afbeb0"/>
      <rect x="164" y="79" width="19" height="3.5" rx=".6" fill="#97aa9e"/>
      <path d="M170 75h6m-6 5h6" stroke="#536763"/>
      <circle cx="165" cy="90" r="1.6" fill="#8a9487"/><circle cx="182" cy="90" r="1.6" fill="#8a9487"/>
      <path d="M174 70h9l2 2h-13z" fill="#d0bd93"/>
    </g>'''
    # Twin oxygen regulators share an exposed copper supply manifold.
    manifold = '''<path d="M181 33v11q0 3 3 3h6q4 0 4 4v11m-5-29v7q0 3-3 3h-5"
      fill="none" stroke="#445951" stroke-width="2.5"/>
      <path d="M181 34v9q0 4 4 4h5q4 0 4 4v10" fill="none" stroke="#c49a73" stroke-width="1.2"/>'''
    decorate('medbay', manifold + dial(181, 31, 4.2) + dial(189, 31, 3.1) + cart)
    decorate('medicalKit', tag(39, 43, 10))


def stowage():
    # Inventory labels sit on the front faces of the four existing storage bins.
    labels = ''.join(tag(x, y, width) for x, y, width in
                     [(36, 48, 8), (61, 48, 8), (34, 71, 12), (64, 71, 7)])
    trolley = '''<g stroke="#334a42" stroke-width="1" stroke-linejoin="round">
      <path d="M80 83h22l4 4H81z" fill="#829785"/><path d="M81 83v-9l2-1 2 1"
        fill="none" stroke-width="1.8"/><circle cx="83" cy="88" r="1.5" fill="#967b5e"/>
      <circle cx="102" cy="88" r="1.5" fill="#967b5e"/>
      <path d="M86 77l4-2h9l4 2-3 6H86z" fill="#c4ac83"/><path d="M86 77h17m-10-2v8"
        fill="none" stroke="#806e54"/>
    </g>'''
    decorate('storageRoom', labels + trolley)


def glow_moth():
    # Source cells are 64x48, facing right. The production combat grid faces
    # left, uses 64x44 and expects idle, attack, hit, fall in this order.
    source = ET.parse(HERE / 'fauna-sailmoth.svg').getroot()
    for node in source.iter():
        for attr in ('stroke', 'fill'):
            old = node.get(attr)
            if old in ('#b29386', '#e3b767'):
                node.set(attr, '#929eaa' if old == '#b29386' else '#d6da9a')
    for part in ('body', 'arm'):
        element = source.find(f".//*[@id='{part}']")
        ET.SubElement(element, f'{{{SVG}}}path', {
            'd': 'M21 31l4-1m2-1 3-1m2-1 3-1' if part == 'body' else 'M17 12l10 8m-3-8 7 9m7 1 4-11',
            'stroke': '#e5e2b2', 'stroke-width': '1.2', 'stroke-linecap': 'round', 'fill': 'none',
        })
    cells = source.findall(f'{{{SVG}}}svg')
    defs = ET.tostring(source[0], encoding='unicode')
    plates = []
    for row, old_row in enumerate((0, 2, 3, 4)):
        for col in range(4):
            # Mirror the whole rig at its centre, keep the same foot anchor.
            content = ET.tostring(cells[old_row * 4 + col][0], encoding='unicode')
            plate = f'<g transform="translate(64 -4) scale(-1 1)">{content}</g>'
            plates.append(f'<svg x="{col * 64}" y="{row * 44}" width="64" height="44" viewBox="0 0 64 44">{plate}</svg>')
    for filename, width, height, content in [('glowMoth-anim', 256, 176, ''.join(plates)),
                                             ('glowMoth', 64, 44, plates[0])]:
        (OUT / (filename + '.svg')).write_text(
            f'<svg xmlns="{SVG}" width="{width}" height="{height}" viewBox="0 0 {width} {height}">{defs}{content}</svg>\n')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    clinical()
    stowage()
    glow_moth()

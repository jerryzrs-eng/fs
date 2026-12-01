"""Small SVG vocabulary shared by the candidate plates. Coordinates are logical pixels."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT.parents[1]
INK, IRON, STEEL, LIGHT = '#283737', '#536763', '#8daba1', '#e4dbc0'
COPPER, GOLD, CLAY, TEAL = '#bc7858', '#e3b767', '#85574c', '#548f89'
DATA = []

def p(d, fill='none', edge=INK, w=1.25):
    return f'<path d="{d}" fill="{fill}" stroke="{edge}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>'

def rect(x,y,w,h,fill,edge=INK,r=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{edge}"/>'

def dot(x,y,r,fill,edge=INK):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{edge}" stroke-width=".8"/>'

def group(t,art):
    return f'<g transform="{t}">{art}</g>'

def use(key,t=''):
    return f'<use href="#{key}" xlink:href="#{key}" transform="{t}"/>'

def svg(id,w,h,art):
    dest = ROOT/'svg'/f'{id}.svg'
    dest.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{art}</svg>',encoding='utf8')
    return dict(file='svg/'+dest.name,width=w,height=h,bytes=dest.stat().st_size)

def card(body,accent):
    return rect(2,2,60,60,'#d5c6a6','#756e5c',9)+rect(5,5,54,54,'#e9dec3','#f8ebcc',7)+p('M7 40l11-9 8 4 12-14 5 4 13-10M10 46l10-9 8 4 12-14','none','#d3c6a9',.7)+body+p('M19 56h26','none',accent,2)

IDLE=[(7,36,14),(9.2,32.6,2),(7,36.5,16),(14.6,29.6,-5)]
WALK=[(3.4,36.5,27),(8.2,32.3,13),(17.8,33.4,-5),(10.8,32.1,4)]

def sheet(id,w,h,rows,defs=''):
    cols=len(rows[0])
    cells=''.join(f'<svg x="{x*w}" y="{y*h}" width="{w}" height="{h}" viewBox="0 0 {w} {h}" overflow="hidden">{cell}</svg>' for y,row in enumerate(rows) for x,cell in enumerate(row))
    return dict(**svg(id,w*cols,h*len(rows),'<defs>'+defs+'</defs>'+cells),frame=[w,h],columns=cols,rows=len(rows))

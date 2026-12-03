"""Original mountain raider atlas. All poses share the same sole at (34, 60)."""
from pathlib import Path
from math import sin, pi

def shape(d, color, stroke="#293d37", width=1.3):
    return f'<path d="{d}" fill="{color}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'

def limb(a,b,c,color,width):
    d=f"M{a[0]} {a[1]}L{b[0]} {b[1]} {c[0]} {c[1]}"
    return shape(d,"none","#283b37",width+2)+shape(d,"none",color,width)

def sprite(row,frame):
    walk,attack,hit,fall = row==1,row==2,row==3,row==4
    cycle = sin(frame*pi/2)
    stride=cycle*7 if walk else 1
    left=(31+stride,57-(2 if walk and stride<0 else 0)); right=(41-stride,57-(2 if walk and stride>0 else 0))
    body=limb((33,40),(30+stride*.5,48),left,"#535f54",5)
    body+=limb((37,40),(39-stride*.5,48),right,"#748174",5)
    for x,y in (left,right):
        body+=shape(f"M{x-2} {y-1}l4 .2 1 3h-7l-1-1z","#374740")
    dy=-1 if walk and frame%2 else 0
    top=shape("M39 18l5 2 6 16-4 5-8-3z","#677366")
    top+=shape("M41 22l4 1 2 5-5 1zm1 10l5-1 1 5-5 0z","#ae9b71")
    top+=shape("M32 18l9 3 2 12 3 9-9 1-4-4-4 4-5-3 3-13z","#986c50")
    top+=shape("M33 21l9 3-1 8-10 3-5-4 2-6z","#64746c")
    top+=shape("M35 22l3 1-4 13-3-.5z","#c0af87")
    top+=shape("M28 35l13-2 1 4-14 2z","#494d41")
    top+=shape("M30 35l4-1 .5 3-4 1z","#ba9c68")
    top+=shape("M31 7l9 2 3 6-5 8-9-2-3-5z","#9e6e4c")
    top+=shape("M26 14l2-7 5-3 8 2 4 7-3 4-5-5-9 3z","#6f7a6a")
    top+=shape("M28 10l5-4 6 1 2 2-7-1-4 3z","#a3a78c","none")
    top+=shape("M26 14l12-2 2 3-13 3z","#364843")
    top+=shape("M27 15l8-1-1 2-6 1z","#e3b86d","none")
    top+=shape("M27 18l8-1 3 4 7 1-9 4-6-3z","#a55e47")
    # Hooked survey staff is a single silhouette even at overview size.
    thrust=[1,5,12,3][frame] if attack else 0
    hand=(23-thrust,30+dy+(2 if hit else 0))
    top+=limb((37,24),(32,32),hand,"#9c7657",4.2)
    top+=shape(f"M{hand[0]+6} {hand[1]+1}l-17-5 -2-4 -3 2 1 4 21 7z","#68776b","#35473f")
    top+=shape(f"M{hand[0]-10} {hand[1]-4}l-2-4 -4 2 1 3z","#ccba89")
    top+=shape(f"M{hand[0]-1} {hand[1]-3}l5 1-1 4-4-1z","#b89a72")
    lean=([-6,-12,18,7][frame] if hit else [-1,-5,-8,1][frame] if attack else 0)
    body+=f'<g transform="translate(0 {dy}) rotate({lean} 35 40)">{top}</g>'
    if fall:
        angle=[-5,18,58,83][frame]
        body=f'<g transform="translate({frame*2} {frame*3}) rotate({angle} 36 49)">{body}</g>'
    return body

def main():
    cells=[]
    for row in range(5):
        for column in range(4):
            cells.append(f'<svg x="{column*72}" y="{row*66}" width="72" height="66" viewBox="0 0 72 66">{sprite(row,column)}</svg>')
    svg='<svg xmlns="http://www.w3.org/2000/svg" width="288" height="330" viewBox="0 0 288 330">'+''.join(cells)+'</svg>\n'
    (Path(__file__).resolve().parents[2]/"public/assets/art/raid-raider.svg").write_text(svg,encoding="utf-8")
if __name__=="__main__":
    main()

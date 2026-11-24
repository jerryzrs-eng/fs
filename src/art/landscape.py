"""Redraw the two original landscape textures with Python's standard library."""
from pathlib import Path
import math
import random

OUT = Path(__file__).resolve().parents[2] / "public/assets/art"


def polygon(points, color, extra=""):
    data = " ".join(f"{round(x, 1)},{round(y, 1)}" for x, y in points)
    return f'<polygon points="{data}" fill="{color}" {extra}/>'


def pine(x, y, height, width, shadow, light, rng):
    # Irregular overlapping boughs leave small openings on the ridge line.
    tip = y - height
    points = [(x, tip)]
    for ratio, spread in [(0.25, .25), (.23, .10), (.43, .48), (.38, .25),
                          (.64, .72), (.58, .39), (.84, .92), (.78, .56), (.95, 1)]:
        points.append((x + width * spread * rng.uniform(.86, 1.08), tip + height * ratio))
    points += [(x + width * .13, y - height * .09), (x + width * .1, y),
               (x - width * .11, y), (x - width * .11, y - height * .08)]
    for ratio, spread in [(.96, 1), (.76, .55), (.85, .88), (.55, .36), (.66, .65),
                          (.35, .2), (.44, .42), (.2, .07), (.28, .23)]:
        points.append((x - width * spread * rng.uniform(.9, 1.12), tip + height * ratio))
    tree = polygon(points, shadow)
    if light:
        for ratio, spread in [(.25, .23), (.44, .43), (.65, .62), (.85, .85)]:
            py = tip + height * ratio
            tree += polygon([(x - width * spread, py), (x + .8, py - height * .18),
                             (x - width * spread * .34, py - height * .026)], light)
    return tree


def ridge(rng, color, knots, noise, step):
    """Interpolate the silhouette; retain crags at several spatial frequencies."""
    points = []
    for (x, y), (xx, yy) in zip(knots, knots[1:]):
        count = max(1, int((xx - x) / step))
        for i in range(count):
            t = i / count
            points.append((x + t*(xx-x), y + t*(yy-y) + rng.uniform(-noise, noise)))
    points.append(knots[-1])
    return polygon(points + [(1980, 440), (-60, 440)], color)


def landscape():
    rng = random.Random(70581)
    out = ['''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-800 0 3520 440" width="3520" height="440">
<defs><linearGradient id="sky" x2=".3" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#7faeb1"/><stop offset=".52" stop-color="#bad3c2"/><stop offset="1" stop-color="#e9dfae"/></linearGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#fff1b1"/><stop offset="1" stop-color="#f8d48e"/></linearGradient>
<clipPath id="tile"><rect width="1920" height="440"/></clipPath></defs>
<g id="valley" clip-path="url(#tile)"><rect width="1920" height="440" fill="url(#sky)"/>
<circle cx="1120" cy="123" r="67" fill="#f1e5b2" opacity=".18"/>
<circle cx="1120" cy="123" r="50" fill="url(#sun)"/>
<path fill="#e0e0bd" opacity=".75" d="M80 110h173l15-5h74l5-4h-26l8-4h-69l-19-4h-52l-28 8h-53zM1230 92h99l28-5h71l-19-3h-48l-16-3h-61l-22 7h-27zM735 49h55l23-3h59l-15-3h-80z"/>
<g fill="#d8e1cb" opacity=".58"><path d="M423 148h181l23-6h33l-12-4h-94l-17 4h-77zM1646 126h150l40-6h57l-24-4h-152z"/></g>''']
    out.append(ridge(rng, "#a6bdb1", [(-20,248),(95,189),(189,211),(307,170),(417,202),(515,151),(612,196),(730,173),(820,213),(975,181),(1085,209),(1200,166),(1350,195),(1520,135),(1675,186),(1820,152),(1950,189)], 2.8, 14))
    mountain = [(-20,278),(70,217),(134,235),(240,168),(272,182),(346,133),(365,145),(403,113),(436,131),(470,159),(527,178),(614,230),(694,214),(748,231),(802,200),(847,212),(922,244),(1000,231),(1072,252),(1166,211),(1218,219),(1268,173),(1304,183),(1371,127),(1400,136),(1440,105),(1460,112),(1524,160),(1561,151),(1646,205),(1726,177),(1793,207),(1900,161),(1960,191)]
    out.append(ridge(rng, "#88a99f", mountain, 2.5, 9))
    # Faceted mountain ribs and eroded pale spurs. The snowline stays high.
    lit = [
        [(239,170),(186,226),(224,204),(241,202),(269,228),(244,190)],
        [(346,135),(294,199),(326,178),(333,186),(348,163),(362,168)],
        [(402,114),(349,171),(362,167),(345,199),(390,155),(406,145),(419,171),(432,177),(423,133)],
        [(435,133),(466,162),(477,190),(456,177)],
        [(801,202),(758,239),(785,222),(797,225),(811,217)],
        [(1267,174),(1225,222),(1255,202),(1266,203),(1283,219)],
        [(1371,129),(1305,197),(1344,171),(1348,176),(1372,153),(1382,158)],
        [(1440,106),(1393,158),(1399,158),(1376,190),(1427,150),(1438,148),(1457,166),(1464,165),(1450,135)],
        [(1460,115),(1471,148),(1516,191),(1497,158)],
        [(1561,153),(1533,181),(1550,178),(1564,165),(1581,187)],
    ]
    out.extend(polygon(face, "#acbeb0") for face in lit)
    for peakx, peaky, width in [(402,114,41),(1440,106,56),(1371,129,31),(345,135,32)]:
        out.append(polygon([(peakx-width*.53,peaky+width*.63),(peakx,peaky),(peakx+width*.56,peaky+width*.5),
                            (peakx+width*.22,peaky+width*.37),(peakx+width*.22,peaky+width*.51),(peakx-width*.05,peaky+width*.24),(peakx-width*.2,peaky+width*.42)],"#ced2bb"))
    for x,y in [(382,204),(425,172),(460,194),(1470,183),(1425,170),(1362,188),(306,201),(748,231)]:
        out.append(polygon([(x-17,y+14),(x+5,y-10),(x+12,y-13),(x,y)],"#779d94"))
    out.append(ridge(rng,"#72978c",[(-40,196),(100,238),(204,228),(341,272),(469,251),(566,266),(652,247),(770,277),(911,259),(1030,287),(1205,254),(1341,266),(1455,222),(1577,244),(1670,209),(1780,243),(1970,205)],2,8))
    out.append('''<path d="M770 287c120-19 182-6 288-20s224-14 312-27c-83 17-152 24-238 29s-124 18-177 20" fill="#a2b7a2" opacity=".62"/>''')
    # Three belts of conifers provide atmospheric depth behind the buildings.
    for level, base, shadow, light, spacing, hmin, hmax in [
        (0, 300, "#658c80", None, 8, 9, 26),
        (1, 345, "#456f62", None, 12, 15, 44),
        (2, 388, "#2e594e", "#456f59", 17, 24, 72),
    ]:
        curve = lambda x: base + 17*math.sin(x/135+level) + 16*math.cos(x/270-level) - 17*(x/960-1)**2
        pts = [(x,curve(x)) for x in range(-50,1981,11)]
        out.append(polygon(pts+[(1980,440),(-50,440)],shadow))
        for x in range(-30,1960,spacing):
            x += rng.uniform(-spacing/3, spacing/3)
            h = rng.uniform(hmin,hmax)
            out.append(pine(x, curve(x)+7, h, h*rng.uniform(.16,.23), shadow, light, rng))
    # A tiny flock is deliberately silhouetted in the open sky.
    for x,y,s in [(1030,145,1.1),(1047,137,.82),(1064,144,.62),(1014,144,.67),(1080,133,.5)]:
        out.append(f'<path d="M{x-5*s:.1f} {y:.1f}q{2*s:.1f} {-1.5*s:.1f} {5*s:.1f} {1.6*s:.1f}q{3*s:.1f} {-3.5*s:.1f} {6*s:.1f} {-3*s:.1f}" fill="none" stroke="#567a73" stroke-width="{1.4*s:.1f}" stroke-linecap="round"/>')
    # Survey outpost on the crest, copper roof and lookout panels.
    out.append('''<g stroke-linejoin="round" stroke-linecap="round">
<path d="M839 411l19-93m26 94l-24-94m-14 64h29l-23-36h15l-15 35 23 25m-30-1 29-23" fill="none" stroke="#263f39" stroke-width="4"/>
<path d="M842 323l36 2 3-6-39-3z" fill="#283f39"/><path d="M846 300l28 2v16l-28-2z" fill="#42574a" stroke="#253d37" stroke-width="2"/>
<path d="M849 303l8 .5v10l-8-.5zm11 1 10 1v10l-10-1z" fill="#e1b46a"/>
<path d="M840 299l17-7 22 7-2 4-36-2z" fill="#a86e45" stroke="#344c40" stroke-width="2"/>
<path d="M859 292v-18m0 5 7-4m-7 10-5-5" stroke="#364f46" stroke-width="1.8"/><circle cx="859" cy="274" r="2" fill="#efba67"/>
<path d="M866 300q67 29 115 39" fill="none" stroke="#344f44" stroke-width="1.3"/>
<path d="M982 367v-30m-5 1 10 2" fill="none" stroke="#354e41" stroke-width="2.5"/>
<path d="M917 404v-33l31-10 44 13v30z" fill="#566754" stroke="#294039" stroke-width="2.8"/>
<path d="M948 362v43h44v-32z" fill="#46594c"/>
<path d="M912 372l28-18 49 10 8 11-49-10-29 11z" fill="#ad7a52" stroke="#324b3e" stroke-width="2.6"/>
<path d="M940 357l46 9m-37-8-5 6m15-4-4 6m14-4-4 6m13-4-4 6" fill="none" stroke="#d09c65" stroke-width="1.5"/>
<path d="M926 380l12-3v11l-12 2zm27-5 9 2v10l-9-2zm18 3 11 2v10l-11-2z" fill="#e4b867" stroke="#36483c" stroke-width="2"/>
<path d="M963 358v-11l5 1v12" fill="#475549"/><path d="M964 342q-12-9-7-14t-11-15" fill="none" stroke="#bbcab6" stroke-width="4" opacity=".5"/>
</g>''')
    # Dark close trees frame the screen, leaving the survey hut uncovered.
    for x in [180,210,248,291,324,355,386,421,526,550,571,667,687,1192,1221,1286,1307,1368,1401,1512,1548,1578,1640,1712,1811]:
        h = rng.uniform(48,105)
        out.append(pine(x,407+rng.uniform(-9,7),h,h*.21,"#284a40","#46634b",rng))
    out.append('''<path d="m0 394 55-5 43 7 83-2 75 7 49-5 58 2 80 4 68-4 67 6 88-8 71 1 92-4 112 10 88-4 71 6 75-8 89 1 60-5 73 8 71-3 81 5 56-6 77 3 72-8 65 5 68-6 66 3v49H0z" fill="#2d4738"/>
<path d="M0 425q230 8 445 1t401 0 321 0 390 2 363-3v15H0z" fill="#28372d"/>
<path d="M0 435q200 5 400 0t400 0 400 1 360 0 360-1v5H0z" fill="#534a36"/>''')
    for _ in range(170):
        x,y = rng.uniform(0,1920),rng.uniform(408,434)
        out.append(polygon([(x-5,y+1),(x-3,y-1),(x+4,y-1),(x+7,y+1)],rng.choice(["#42523d","#354737","#4d563e"])))
    for x in [103,146,444,484,650,797,1120,1404,1642,1767]:
        y=rng.uniform(410,420)
        out.append(polygon([(x-16,y+1),(x-11,y-6),(x-2,y-10),(x+9,y-7),(x+14,y+1)],"#536150"))
        out.append(polygon([(x-2,y-10),(x+9,y-7),(x+14,y+1),(x+2,y)],"#394c3d"))
    # Continue the forest at the edges so wide phone screens can preserve its aspect ratio.
    out.append('</g><use xlink:href="#valley" transform="scale(-1 1)"/>'
               '<use xlink:href="#valley" transform="translate(3840 0) scale(-1 1)"/></svg>')
    (OUT/"landscape.svg").write_text("\n".join(out))


def earth():
    rng = random.Random(334)
    w,h=512,384
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 384" width="512" height="384"><rect width="512" height="384" fill="#222d2d"/>']
    # Wrap translucent motifs across both tile boundaries.
    def wrapped(points, color):
        for dx in [-w,0,w]:
            for dy in [-h,0,h]:
                moved=[(x+dx,y+dy) for x,y in points]
                if max(x for x,y in moved)>=0 and min(x for x,y in moved)<=w and max(y for x,y in moved)>=0 and min(y for x,y in moved)<=h:
                    out.append(polygon(moved,color))
    for _ in range(34):
        x,y=rng.uniform(0,w),rng.uniform(0,h)
        width=rng.uniform(18,78)
        height=width*rng.uniform(.16,.42)
        points=[(x-width*.45,y+height*.43),(x-width*.22,y-height*.38),(x+width*.32,y-height*.65),(x+width*.51,y-height*.16),(x+width*.16,y+height*.38)]
        color=rng.choice(["#283232","#263030","#293333","#202a2a"])
        wrapped(points,color)
        if rng.random()<.55:
            wrapped([points[0],points[1],points[2],(x+width*.1,y-height*.2)],"#303838")
    for _ in range(92):
        x,y=rng.uniform(0,w),rng.uniform(0,h)
        width=rng.uniform(1.3,7)
        wrapped([(x-width,y+1),(x-.15*width,y-width*.37),(x+.8*width,y-width*.47),(x+width,y+1)],rng.choice(["#303838","#34403d","#1d2728"]))
    out.append("</svg>")
    (OUT/"earth.svg").write_text("\n".join(out))


if __name__ == "__main__":
    landscape()
    earth()

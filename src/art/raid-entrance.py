"""Original cutaway ramp and steel door plates, drawn in shelter world pixels."""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/assets/art"

def save(name, width, height, drawing):
    (OUT / f"raid-{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n'
        + drawing + '\n</svg>\n', encoding="utf-8")

def path(d, fill="none", line="none", w=1):
    return f'<path d="{d}" fill="{fill}" stroke="{line}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>'

def rect(x,y,w,h,fill):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>'

def bolt(x,y):
    return f'<circle cx="{x}" cy="{y}" r="1.45" fill="#394540"/><circle cx="{x-.3}" cy="{y-.5}" r=".7" fill="#d3cbb2"/>'

def surface():
    a = [path("M1 86l21-6 8-26 16-23 31-6 12 3 21 8 17 13 21 6 20 7 36 14 34 7-2 6H3z", "#586451"),
         path("M5 85l18-8 13-24 15-17 28-4 17 6 26 15 26 7 25 8 44 14-26 5H8z", "#879078"),
         path("M2 87l27-9 12-25 14-18 20-3 36 12 22 12 35 9 27 11 31 6-18 1-52-11-45-11-57-5-18 25z", "#a7a78a"),
         path("M21 88l5-26 18-34 32-8 26 5 8 10-35 26-38 27z", "#737d6a","#344741",2),
         path("M25 64l19-32 34-8 20 3-19 6-28 6-14 28z", "#bdbaa1"),
         path("M24 82l9-22 10-15-3 12-12 29zM77 26l16-3 9 3-16 4z", "#9fa58a"),
         path("M39 83l31-30 30-8 20 8 38 9 47 14 33 6-6 6H25z", "#535e52"),
         path("M87 72l22-10 16-5 30 6 42 12 33 7-25 3-49-6-48 6-42 1z", "#a9a38a"),
         path("M105 80l29-11 33 2 34 8 16 2-55-6-29-1z", "#85866d"),
         path("M111 66l21-7 25 5m-47 10l29-11 24 5m-39 9l21-7 29 5", "none","#d2c7a4",1),
         path("M18 84l7-14m0 11l6-21M113 48l12 5 28 7 39 12", "none","#535f50",1.4)]
    # Bolted service vent, retired cable duct and a painted altitude tick on the retaining wall.
    a += [path("M28 55l10-17 9-4-11 20z","#384a43"),path("M30 52l8-13m-5 13l7-13","none","#a9ac91",1),
          path("M101 31l19 6 9 9 20 6m-47-19l17 6 8 9 22 6","none","#b6a78b",1.5),
          path("M121 45l-1 4m8-1l-1 4m12-1l-1 4","none","#485447",1.7),
          path("M161 63l2-9 7 2-2 9z","#5c6958"),path("M164 55l4 1-1 2-4-1z","#e4b775")]
    return "".join(a)

def front():
    a = [path("M4 89l24-5 15-4 28 1 13 4 15 1 30-8 41-7 34 5 34 8-3 6H3z","#586556","#354943",1.2),
         path("M6 87l31-8 25-2 26 4 12 1 30-8 39-6 34 5 35 9-2 3-39-8-28-4-39 7-30 9-34-5-22-1-34 8z","#c5baa0"),
         path("M28 88l16-6 25 1 24 5m15-2l24-7 14-2m38-3l10 2","none","#8b9077",1)]
    # Low guard rail follows the descent. It covers passing boots, leaving faces and door clear.
    for x,y in [(112,79),(140,72),(169,69),(196,73)]:
        a.extend([rect(x-1,y-8,2,10,"#43564c"),rect(x-2,y-9,4,2,"#ceac78")])
    a.append(path("M112 72l28-7 29-3 27 4","none","#6e7460",1))
    return "".join(a)

def plate(level, broken):
    # Every frame occupies 112 x 74. Lamp centre is (28, 16); door threshold is (58, 71).
    a=[path("M9 71l5-36 13-19 16-7h35l14 8 12 20 3 34z","#46544d","#2d403b",2),
       path("M14 67l5-30 12-17 16-7h30l14 8 9 16 3 31H87V35l-8-11H48L34 36v32z","#a4a28b"),
       path("M18 45l5-13 11-12 13-5h29l14 8 6 10-11-9-11-5H48L36 24 25 42z","#cfc5a6"),
       path("M31 69V37l12-17h37l12 18v32z","#34453e"),
       path("M38 69V38l9-12h29l8 13v30z","#192b2a"),
       path("M39 66V40l10-12h24l8 13v23l-6-5V41l-7-8H52l-7 8v19z","#35483f"),
       path("M42 65l12-9h16l13 8-5 5H42z","#5f6956")]
    if not broken:
        colors=[("#7f8d7d","#52695e"),("#729185","#425f55"),("#788b8e","#42575a")]
        lt,dk=colors[level-1]
        a += [path("M38 68V39l9-13h29l9 13v29z",dk,"#293d37",2),
              path("M40 65V39l9-10h25l8 11v25z",lt),
              path("M58 29h4v36h-4z","#3f514a"),
              path("M39 64h44v4H39z","#3f5249")]
        if level==1:
            a += [path("M43 38h11v6H43zm22 0h12v6H65z","#465c50"),path("M44 39h9m13 0h10","none","#b7b69a"),
                  path("M42 49h11v10H42zm23 0h13v10H65z",dk),rect(54,48,3,7,"#d1ad77")]
        elif level==2:
            a += [path("M41 37l6-7h26l7 7z","#95a697"),
                  path("M42 42l11-6 4 6-13 8zm23 0l5-5 9 9-3 6z","#bec3a7","#52685b",1),
                  path("M41 56h39v7H41z","#476157"),rect(55,47,12,8,"#cfaf76"),rect(58,49,6,4,"#54675c")]
        else:
            a += [path("M38 44l10-14h8v33H42zm26-14h8l10 14-4 19H64z","#455b5b"),
                  path("M41 43l10-10h4l-2 6-9 8zm25-10h5l9 10-3 4-10-9z","#a3b2a5"),
                  path("M40 46l16 8v6l-16-7zm39 0v7l-14 7v-6z","#839c91"),
                  path("M53 46l5-4h8l5 5-5 9h-9l-5-5z","#bf9f65","#394d48",1.5),
                  path("M58 47l4-2 4 3-2 4-5 0z","#4e6458")]
    else:
        a += [path("M37 41l11-16h28l9 13-4 4-4-6-3 3-7-8-5 5-5-6-6 4-4-2-9 14z","#627369","#34463f",1.3),
              path("M41 68l6-8 12 7zm25 0l5-5 9 2 2 3z","#898f79")]
    if level>=2:
        a += [path("M9 71l6-34 11-16 7 3-11 18-4 29zM91 22l12 16 5 33h-9l-4-30-9-14z","#566c61","#34483e",1.2),
              path("M16 66l4-20 2 2-3 18zm85-18l-2-4 3 21 2 1z","#a4ac94")]
    if level==3:
        a += [path("M4 69l2-20 7-7 9 2-6 26zm92 1l-3-26 9-3 7 9 2 20z","#586c68","#344741",1.4),
              path("M8 51l5-5 4 1-3 7h-5zm90-4l4-2 4 6-1 4-5-3z","#a3af98"),
              path("M27 20l15-13h37l11 11-6 4-11-8H47l-16 11z","#82918a","#3e514b",1.6)]
    for x,y in [(25,39),(23,59),(94,41),(95,59),(41,21),(80,21)]:
        a.append(bolt(x,y))
    # Chevron identification is legible at small scale, independent of text rendering.
    a.append(rect(46,15,26,7,"#364e45"))
    for n in range(level):
        x=55+(n-(level-1)/2)*5
        a.append(path(f"M{x} 20l2-4 2 4h-1.2l-.9-1.8L{x+1} 20z","#e9c27c"))
    a += [path("M22 19l2-7h9l1 6z","#394b40"),rect(25,13,6,3,"#d6c082")]
    return ''.join(a)

def gates():
    return ''.join(f'<g transform="translate({112*c} {74*r})">{plate(r+1,bool(c))}</g>'
                   for r in range(3) for c in range(2))

if __name__ == "__main__":
    save("surface",240,92,surface())
    save("parapet",240,92,front())
    save("doors",224,222,gates())

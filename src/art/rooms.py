"""Art source for the six cutaway room plates. No runtime drawing dependencies."""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/assets/art"
INK = "#222e32"


def rect(x, y, w, h, fill, stroke="none", line=1, r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def path(d, fill="none", stroke="none", line=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linejoin="round" stroke-linecap="round"/>'


def circ(x,y,r,fill,stroke="none",line=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def horizontal_pipe(x, y, w, color, shadow):
    parts=[rect(x,y,w,6,color,shadow,1.6),rect(x+1,y+1,w-2,1,"#ffffff40")]
    for dx in range(8,w-5,26):
        parts.extend([rect(x+dx,y-1,3,8,color,shadow,1),rect(x+dx+1,y,1,5,"#ffffff45")])
    return ''.join(parts)


def bulb(x,y,color):
    return circ(x,y,4.2,color+'28')+circ(x,y,1.65,color,INK,.65)+circ(x-.3,y-.4,.6,"#ffffcb")


def fixtures(x,y,w,shade,glow):
    return (path(f"M{x-3} {y+4}l3-4h{w}l3 4-3 3h-{w}z",shade,INK,1.2)
            +rect(x+2,y+3,w-4,2.3,glow,r=1)
            +path(f"M{x+2} {y+7}l-12 28h{w+20}l-11-28z",glow+"0f"))


def bolts(x,y,w):
    return ''.join(circ(xx,y,1,"#a6a69a")+circ(xx+.2,y+.2,.4,"#4a504c") for xx in [x,x+w])


def gauge(x,y,outer="#b9ac87",screen="#e3d4ae"):
    return (circ(x,y,5.3,outer,INK,1.1)+circ(x,y,3.7,screen,INK,.65)
            +path(f"M{x-2} {y-1}h.6m1.2-1.2v.7m2 .4-.4.4",stroke="#53635c",line=.6)
            +path(f"M{x} {y+.8}l1.9-2.4",stroke="#a4513d",line=.9)+circ(x,y+.8,.65,INK))


def vent(x,y,w,h,color,edge):
    return rect(x,y,w,h,color,edge,1.3,1)+''.join(path(f"M{x+3} {yy}h{w-6}",stroke=edge,line=1.1) for yy in range(y+3,y+h-1,3))


def frame(w,colors):
    back,top,side,floor,metal,highlight,trim = colors
    # The recessed bulkhead is seen straight on, with four surfaces returning to the front.
    return (rect(0,0,w,116,INK)+rect(4,4,w-8,105,side)
            +path(f"M4 5h{w-8}l-13 12H17z",top)
            +rect(17,17,w-34,68,back)
            +path(f"M4 5l13 12v68L4 104z",side)
            +path(f"M{w-4} 5l-13 12v68l13 19z",top)
            +path(f"M4 104l13-19h{w-34}l13 19z",floor)
            +path(f"M17 18v67h{w-34}",stroke=INK+"a0",line=1.4)
            +path(f"M17 16h{w-34}",stroke=highlight,line=1.4)
            +''.join(path(f"M{x} 86l{round((x-w/2)*.105,1)} 17",stroke=INK+"4f",line=.85) for x in range(23,w-17,29))
            +path(f"M7 99h{w-14}",stroke=highlight+"58",line=.7)
            +''.join(path(f"M{x} 17v65m-1-64v64",stroke=side+"a0",line=.65) for x in range(33,w-16,33))
            +path(f"M17 75h{w-34}",stroke=side,line=4)
            +rect(17,78,w-34,5,metal)
            +path(f"M19 79h{w-40}",stroke=highlight+"62",line=.85))


def trim_frame(w,colors):
    back,top,side,floor,metal,highlight,trim=colors
    out=[path(f"M1 1h{w-2}v5H1z",INK),rect(3,2,w-6,3,metal),
         path(f"M4 3h{w-8}",stroke=highlight,line=.8),
         path(f"M1 6h4v98H1zm{w-6} 0h4v98h-4z",metal),
         path(f"M5 9v90m{w-10} 0V9",stroke=trim,line=1.2),
         path(f"M0 104h{w}v12H0z",INK),rect(3,105,w-6,7,metal),
         rect(4,105,w-8,1.2,highlight),rect(4,112,w-8,1,side)]
    for x in range(9,w-8,29):
        out.extend([path(f"M{x} 108h9",stroke=side,line=1.4),circ(x+16,108.8,.85,highlight)])
    for x in [3,w-6]:
        out += [rect(x,15,3,4,side),rect(x,78,3,3,side),circ(x+1,48,.8,highlight)]
    return ''.join(out)


def power():
    metal="#a0784e"; dark="#4c4e42"; brass="#dfad66"
    out=[horizontal_pipe(20,20,200,"#9a7956","#574b3c"),
         path("M186 23h18v24m-153-25v18l13 8",stroke=INK,line=6),
         path("M186 22h18v25M51 22v18l13 8",stroke="#c49860",line=3.1),
         path("M60 28h116v4H60z","#524f3f"),
         vent(66,35,28,8,"#696452",INK),vent(101,35,26,8,"#696452",INK),
         fixtures(85,10,44,"#775f43","#ffe1a1")]
    # Left-hand switchgear: recessed screens, knife switches, cable spool.
    out += [path("M17 46l8-6h24l4 5v42H17z","#696b58",INK,1.7),rect(20,45,28,38,"#89917d",INK,1.3,1),
            rect(23,47,22,10,"#384d47",INK,1),
            path("M24 53h4l2-3 3 5 2-4h8",stroke="#a3e1ae",line=1.15),
            vent(23,72,21,8,"#686f60","#444d45"),gauge(28,64),bulb(39,62,"#f4be61"),bulb(39,67,"#83c58c"),
            path("M27 85v7h18v-7",stroke=INK,line=3)]
    # Two coupled copper alternators, each with a flywheel, ribs and mounting skid.
    for x in [58,130]:
        out += [path(f"M{x-2} 89l7-6h62l4 7-4 3H{x-2}z","#484d40",INK,1.6),
                path(f"M{x+5} 82V59l6-9h38l9 8v24z","#ab7850",INK,2),
                path(f"M{x+10} 51l5-4h33l6 4z","#d6a264",INK,1.3),
                path(f"M{x+11} 55h35v23H{x+11}z","#c08a50",INK,1.4),
                path(f"M{x+13} 58h29",stroke="#e9b776",line=1.5)]
        for t in [16,22,28,34,40]:
            out += [path(f"M{x+t} 56v23",stroke="#765c45",line=2.4),
                    path(f"M{x+t+1.3} 56v22",stroke="#e0a966",line=1)]
        cx=x+54;cy=68
        out += [circ(cx,cy,16,"#697263",INK,2),circ(cx,cy,12,"#333e38",INK,1.25)]
        for angle in [0,72,144,216,288]:
            out.append(f'<g transform="rotate({angle} {cx} {cy})">'+path(f"M{cx+1} {cy-3}q0-7 4-7 4 1 5 6-5-3-8 2z","#c8a575",INK,.8)+"</g>")
        out += [circ(cx,cy,4.4,"#828b72",INK,1.1),circ(cx,cy,1.7,"#d1ab72"),
                rect(x+7,79,41,4,"#c59a64",INK,1),bolts(x+12,81,31),
                rect(x+15,44,9,6,metal,INK,1),gauge(x+20,44)]
    out += [path("M207 54v29l8 5h10",stroke=INK,line=5),path("M207 54v28l8 5h9",stroke=brass,line=2.5),
            path("M212 58h11v19h-11z","#77775d",INK,1.3),
            path("M217 61l-3 7h3l-1 5 5-8h-3l2-4z","#efbf6a")]
    # Steel sill and painted safety tread in the foreground.
    for a in [17,194]:
        out += [path(f"M{a} 95h24l3 4h-28z","#3e483d",INK,.7)]
        for dx in [1,8,15]:
            out.append(path(f"M{a+dx} 98l2-3h3l-2 3z","#c29250"))
    return ''.join(out)


def diner():
    out=[rect(18,24,204,38,"#b9826a"),rect(18,39,204,23,"#d2ae88")]
    # Painted wall tiles and a striped enamel trim.
    for x in range(20,223,13):
        out.append(path(f"M{x} 40v20",stroke="#bc977d",line=.65))
    out.extend([path("M19 47h201m-201 8h201",stroke="#bc977d",line=.65),
                rect(17,34,206,5,"#6e9291"),rect(17,35,206,1,"#a9beb0")])
    # The hatch with stacks of cups, a shelf, coffee urn and grill.
    out += [path("M58 58V27l4-4h95l4 4v32z","#67564d",INK,1.6),
            rect(62,27,95,28,"#63716b",INK,1.2),rect(65,29,89,17,"#817e6a"),
            path("M65 43h88v3H65z","#c69775",INK,.7),
            path("M66 30h27l-20 11h-7zm66 0h17l-24 11h-6z","#a9ac8c",line=0)]
    for x,c in [(77,"#dfc9ab"),(83,"#c8b39e"),(91,"#d7b28d"),(126,"#b26554"),(132,"#cca86f"),(141,"#dbd2ac")]:
        out += [rect(x,38,4,4,c,INK,.55,.7),path(f"M{x+4} 39h1.5v2h-1",stroke=INK,line=.55)]
    out += [path("M68 54v-6h17v6", "#485a55",INK,1),
            path("M69 48h14l-2-2H71z","#a6b1a0",INK,.9),
            path("M106 52V40l2-2h7l2 2v12z","#bdc1a6",INK,1.1),
            rect(106,50,12,4,"#4d5753",INK,.8),rect(110,42,3,6,"#886e56"),
            path("M118 44h3v5h-3",stroke=INK,line=1.25),
            path("M101 37l-2-3 2-4m11 5 1-2-1-3",stroke="#c5d2b3",line=.9),
            path("M55 56h109l2 4-2 3H54l-2-4z","#dad3ab",INK,1.6),
            path("M59 64h99v16H59z","#ae6554",INK,1.3),
            path("M63 67h90m-91 8h93",stroke="#d98d70",line=1.1),
            path("M64 79h90",stroke="#6e6b5b",line=2.3)]
    # Bell pendant lights on three dark cords.
    for x,dy in [(39,0),(112,-2),(191,1)]:
        out += [path(f"M{x} 9v{12+dy}",stroke="#444e49",line=1.3),
                path(f"M{x-7} {28+dy}q1-7 7-7t7 7z","#769a8b",INK,1.1),
                path(f"M{x-8} {28+dy}h16l-2 2h-12z","#f2ca8c",INK,.7)]
    # Round wall clock and an original enamel mountain medallion.
    out += [circ(181,42,7.2,"#668782",INK,1.2),circ(181,42,5.4,"#ead6ac",INK,.7),
            path("M181 38v4l3 1",stroke=INK,line=1.1),
            path("M26 50l8-6 8 6-3 5h-10z","#cca878","#7d6857",.9),
            path("M28 51l4-4 2 2 2-3 4 5z","#678e7e")]
    # Easy-to-read booth silhouette: padded seats facing a shared tabletop.
    for x in [21,166]:
        out += [path(f"M{x} 87v-19l3-3h8l3 3v11h12v9z","#9c594e",INK,1.5),
                path(f"M{x+3} 68h8v10h-8z","#d78871",INK,.8),
                rect(x+3,79,20,4,"#dd957a",INK,.8,1),
                path(f"M{x+37} 87v-8h11V68l3-3h6l3 4v19z","#985747",INK,1.4),
                rect(x+49,69,8,10,"#d58a72",INK,.8,1),
                rect(x+37,79,20,4,"#df997c",INK,.8,1),
                path(f"M{x+30} 76v12m-5 2h10",stroke=INK,line=2.5),
                path(f"M{x+14} 74l4-3h26l3 3-3 3H{x+16}z","#e7d0a4",INK,1.35),
                rect(x+29,67,2.7,5,"#a35144",INK,.6,.5),
                path(f"M{x+29.5} 67v-1h1.5v1",stroke=INK,line=.6)]
    for x in [92,111,130]:
        out += [path(f"M{x} 78v11m-4 1h8",stroke=INK,line=1.8),
                f'<ellipse cx="{x}" cy="77" rx="5" ry="2.8" fill="#d69172" stroke="{INK}" stroke-width="1"/>']
    return ''.join(out)


def water():
    out=[horizontal_pipe(19,20,201,"#709c99","#384e50"),
         fixtures(78,9,36,"#45696c","#c1f0d0"),
         path("M18 35h24l6 6v8m98-24v15h43v17",stroke=INK,line=5),
         path("M18 35h24l6 6v8m98-24v15h43v17",stroke="#9bb7a2",line=2.7)]
    # Tall, rounded filtration vessels with a transparent water-level sight glass.
    for x,level in [(35,56),(90,50),(145,59)]:
        out += [path(f"M{x+8} 87v-9h20v10m-28 0v-9h36v9",stroke=INK,line=2.3),
                path(f"M{x+2} 77V46q0-10 16-11t18 11v30q-1 7-16 7T{x+2} 77z","#72a39c",INK,1.75),
                path(f"M{x+4} 45q12-9 30-1v32q-8 6-17 4V43z","#8db6a5"),
                path(f"M{x+23} 40q8 0 11 5v31q-4 3-9 3z","#608a88"),
                path(f"M{x+4} 47q13 5 29 0m-29 26q15 5 29 0",stroke="#4f7472",line=1.2),
                path(f"M{x+2} 51q15 5 34 0v4q-18 4-34-1z","#a3b8a3","#3e5a5c",.85),
                rect(x+9,48,5,26,"#33575a",INK,.85,2),
                rect(x+10.25,level,2.5,73-level,"#96e4cd",r=1),
                rect(x+8,47,7,2.5,"#a7bcab",INK,.6,.6),rect(x+8,73,7,2,"#a7bcab",INK,.6,.6),
                path(f"M{x+16} 35v-8h12",stroke=INK,line=5),
                path(f"M{x+16} 35v-8h12",stroke="#8db0a3",line=2.7),
                rect(x+13,33,7,3,"#a5b9a7",INK,.75),gauge(x+25,61,"#a1afa1","#d4d4b1")]
    # Pipework in front and a red handwheel for visual contrast.
    out += [path("M22 67v15l5 4h169l5-5V68",stroke=INK,line=6),
            path("M22 67v15l5 4h169l5-5V68",stroke="#7ca6a1",line=3.4),
            path("M30 85h158",stroke="#b7c8ae",line=.8),
            rect(191,39,29,40,"#77928a",INK,1.55,1.5),
            rect(194,43,22,12,"#385756",INK,1),path("M196 51h4l2-5 3 7 3-5h6",stroke="#99d8bc",line=1),
            vent(194,65,21,10,"#708982","#455c59"),
            bulb(198,60,"#f3c277"),bulb(207,60,"#88d7b8"),
            circ(82,85,5.8,"#9b6551",INK,1.1),circ(82,85,3.55,"#557977",INK,.7),
            path("M82 81v8m-4-4h8",stroke="#c38965",line=1.4),
            path("M94 96h43l4 3H91z","#496b67",INK,.8)]
    for xx in range(98,134,5):
        out.append(path(f"M{xx} 97l-1 1",stroke="#77938a",line=.8))
    return ''.join(out)


def quarters():
    out=[fixtures(89,10,40,"#786c74","#f5cc98"),
         path("M17 38h206v4H17z","#997e84"),path("M18 40h203",stroke="#b09996",line=.85)]
    # Slatted wood bunks, quilt color blocks, visible pillows and access ladders.
    for x in [20,157]:
        out += [path(f"M{x+1} 82V33q0-2 2-2h4v52zm57 0V32h5v51z","#715e61",INK,1.4),
                path(f"M{x+5} 48v-5l3-6h48l3 6v6z","#b69992",INK,1.3),
                path(f"M{x+7} 44l3-5h15l2 5z","#e2cbb5",INK,.9),
                path(f"M{x+26} 45l2-7h24l5 4v6z","#829f99",INK,1),
                path(f"M{x+46} 39v6h4v-6",stroke="#bed0b1",line=.9),
                path(f"M{x+4} 49h55v5H{x+4}z","#9e7f75",INK,1),path(f"M{x+6} 50h50",stroke="#c2a090",line=.8),
                path(f"M{x+5} 77v-5l4-5h47l3 4v6z","#be9a8c",INK,1.3),
                path(f"M{x+7} 73l3-5h14l2 5z","#ead0ad",INK,.9),
                path(f"M{x+26} 74l2-7h24l5 4v6z","#b68079",INK,1),
                path(f"M{x+46} 68v6h4v-6",stroke="#ddb29b",line=.9),
                path(f"M{x+4} 78h55v5H{x+4}z","#997d76",INK,1.1),
                path(f"M{x+45} 84V45m8 39V44m-8 9h8m-8 8h8m-8 8h8m-8 8h8",stroke=INK,line=2.3),
                path(f"M{x+45} 84V45m8 39V44m-8 9h8m-8 8h8m-8 8h8m-8 8h8",stroke="#bc9c87",line=1.05)]
    # A little lived-in shared cabin: books, desk lamp, framed hills and a plant.
    out += [rect(92,28,30,20,"#a98a7c",INK,1.3),rect(95,31,24,14,"#a6b7ad",INK,.65),
            path("M96 44l7-7 4 5 4-8 7 10z","#697e79"),circ(100,35,2.1,"#e5c49a"),
            rect(127,36,22,2.5,"#a18779",INK,.8)]
    for x,h,c in [(129,7,"#9db9ac"),(133,9,"#bd8a7d"),(137,6,"#ccb08a"),(142,8,"#99889a")]:
        out+= [rect(x,36-h,3,h,c,INK,.6)]
    out += [rect(98,69,46,4,"#bd9c81",INK,1.1),path("M101 73v10m39-10v10",stroke=INK,line=2.5),
            rect(128,65,11,3,"#899d8b",INK,.65),rect(130,63,10,2,"#d5b49a",INK,.65),
            path("M108 68v-12l4-5m-9 17h10",stroke="#443e46",line=1.8),
            path("M107 54l2-6 7 2 2 6z","#ddb77f",INK,1),
            path("M112 56l-8 12h22l-8-12z","#ecd09a33"),
            path("M113 78v-7q0-2 3-2h9q2 0 2 2v7z","#9a7874",INK,1.1),
            path("M114 79v6m12-6v6",stroke=INK,line=1.8),
            path("M84 79h9l-2 6h-5z","#b0836b",INK,1),
            path("M89 79q-8-4-6-11 5 3 6 7-1-9 4-12 1 6-2 12 3-6 6-5-2 7-8 9z","#789d83",INK,.75),
            path("M87 92h63l8 7H79z","#997f82",INK,1),
            path("M89 94h59l3 3H85z","none","#c19c8b",.8)]
    return ''.join(out)


def entrance():
    out=[horizontal_pipe(20,20,199,"#768373","#404e47")]
    # Broad hexagonal pressure hatch with overlapping leaves and an asymmetric latch.
    out += [path("M54 87V47l15-16h77l16 15v41z","#67776c",INK,2),
            path("M61 85V48l11-11h68l13 12v36z","#96a18c",INK,1.6),
            path("M67 84V51l8-9h61l11 10v32z","#65796f",INK,1.8),
            path("M70 82V53l6-8h28v37z","#829585",INK,1),
            path("M106 82V45h28l9 9v28z","#75897e",INK,1.3),
            path("M76 50h20l-6 7H71zm37 1h20l6 6h-19z","#a5b29a",INK,.9),
            path("M72 75l19-13h11v7l-17 12H72zm36-8v-5h8l24 14v5h-9z","#536961",INK,1),
            path("M85 56h38v7H85z","#b19e79",INK,1.5),
            rect(89,57,28,2,"#d1b58a"),bolts(88,61,32),
            circ(105,60,7.5,"#ab9978",INK,1.3),circ(105,60,4.5,"#677b70",INK,.9),
            path("M101 58l8 4m-6 2 4-8",stroke="#d0b58d",line=1.5),
            rect(80,31,51,3,"#77897d",INK,.8),rect(91,31,29,2,"#b9dfaa"),
            rect(26,52,17,21,"#899585",INK,1.3,1.5),rect(29,55,11,8,"#3d5650",INK,.75),
            path("M31 60l3-3 4 3",stroke="#a6d2a9",line=1),
            bulb(33,68,"#a4d9a0"),path("M34 74v9l6 3h13",stroke=INK,line=2.5)]
    # Cargo, compressed-air bottle and wall-mounted status board.
    out += [rect(176,38,32,22,"#526b64",INK,1.4,1),rect(179,41,26,15,"#9bafa1",INK,.8),
            path("M181 52l5-4 3 1 5-6 8 3m-16 3 1 4h9",stroke="#526c66",line=1.15),
            circ(194,43,1.2,"#b27859"),
            path("M173 79v-11q0-4 4-5 4 0 4 5v11z","#a18567",INK,1.1),
            path("M207 84V65q0-6 5-6t5 6v19z","#879889",INK,1.3),
            rect(210,55,5,5,"#a89c7a",INK,.8),
            path("M163 84l4-5h25l5 5v7h-34z","#9c8366",INK,1.5),
            path("M164 85h32v7h-32z","#7f735e",INK,1),rect(169,83,3,8,"#bba47e",INK,.65),rect(186,83,3,8,"#bba47e",INK,.65)]
    for x in [60,148]:
        out += [path(f"M{x} 45l4-4v12l-4 4z","#ceb277",INK,.7),
                path(f"M{x+1} 48l2-2v3l-2 2z","#55584c")]
    return ''.join(out)


def lift():
    out=[horizontal_pipe(18,19,84,"#918973","#434d46"),
         path("M28 28v56m4-56v56m54-56v56m5-56v56",stroke=INK,line=2.2),
         path("M32 33l5-5h45l5 5v54H32z","#8b8671",INK,1.8),
         rect(37,36,45,47,"#58655c",INK,1.4),
         path("M39 39h19v42H39z","#b2a17d",INK,1),path("M61 39h19v42H61z","#9a9279",INK,1),
         path("M42 43h12v23H42zm23 0h11v23H65z","#687971",INK,1.1),
         path("M43 45h10v11l-10 5zm23 0h9v10l-9 5z","#a4b8a1"),
         path("M42 70h12m-12 3h12m11-3h12m-12 3h12",stroke="#777763",line=1),
         rect(44,29,30,5,"#44554b",INK,.9,1),
         path("M50 32l2-1.8 2 1.8m9-2 2 1.8 2-1.8",stroke="#ecd18b",line=1),
         rect(90,49,6,16,"#a29b82",INK,.85,1),bulb(93,53,"#e4bc6d"),circ(93,60,1.1,INK),
         rect(31,83,56,3,"#a9a18b",INK,.8),
         path("M24 88h66l5 4H19z","#797b67",INK,.9)]
    for x in range(24,88,9):
        out.append(path(f"M{x} 91l4-3h4l-4 3z","#c7ad77"))
    return ''.join(out)


palettes = {
    "power": ("#8c8262","#625e4b","#535644","#77745a","#677063","#a3a185","#c5a36f"),
    "diner": ("#ba9078","#876e5d","#806e5e","#a79c78","#71847a","#b4b49a","#aa886b"),
    "water": ("#76938b","#516e6c","#4a6564","#728b7d","#577473","#9fb2a0","#80a69d"),
    "quarters": ("#aa9298","#786973","#6e6268","#97887e","#756f78","#b6a29e","#a38b91"),
    "entrance": ("#859387","#637369","#52655a","#82907b","#5d7168","#a6af98","#af9d77"),
    "lift": ("#828776","#657064","#596356","#898875","#69736a","#a6a893","#b79e74"),
}
def lighting(name, width):
    tints = {"power": "#ffcb71", "diner": "#ffce93", "water": "#9ce6d5",
             "quarters": "#f8cd99", "entrance": "#cee2b1", "lift": "#d5cf98"}
    tint = tints[name]
    return (f'<defs><radialGradient id="lamp" cx=".49" cy=".08" r=".69">'
            f'<stop stop-color="{tint}" stop-opacity=".24"/>'
            f'<stop offset=".58" stop-color="{tint}" stop-opacity=".07"/>'
            f'<stop offset="1" stop-color="{tint}" stop-opacity="0"/></radialGradient>'
            '<linearGradient id="recess"><stop stop-color="#0b2227" stop-opacity=".29"/>'
            '<stop offset=".15" stop-color="#0b2227" stop-opacity="0"/>'
            '<stop offset=".85" stop-color="#0b2227" stop-opacity="0"/>'
            '<stop offset="1" stop-color="#0b2227" stop-opacity=".25"/></linearGradient></defs>'
            + rect(5, 6, width-10, 97, "url(#lamp)") + rect(5, 6, width-10, 97, "url(#recess)"))


for name,illustrate in [("power",power),("diner",diner),("water",water),("quarters",quarters),("entrance",entrance),("lift",lift)]:
    width=120 if name=="lift" else 240
    svg=(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="116" viewBox="0 0 {width} 116">\n'
         +frame(width,palettes[name])+'\n'+illustrate()+'\n'+lighting(name,width)+'\n'+trim_frame(width,palettes[name])+'\n</svg>')
    (OUT/f"{name}.svg").write_text(svg)

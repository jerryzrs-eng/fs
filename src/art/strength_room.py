"""Original vector art for v0.2 strength training room, work gloves, and resident training poses.
Independent source script: preserves all v0.1.0 room plates, character atlases, frame names, and foot anchors.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/assets/art"
ROOM_INK = "#222e32"
CREW_INK = "#303535"


def rect(x, y, w, h, fill, stroke="none", line=1, r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def rpath(d, fill="none", stroke="none", line=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linejoin="round" stroke-linecap="round"/>'


def circ(x, y, r, fill, stroke="none", line=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def ell(x, y, rx, ry, fill, stroke="none", line=1):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def horizontal_pipe(x, y, w, color, shadow):
    parts = [rect(x, y, w, 6, color, shadow, 1.6), rect(x + 1, y + 1, w - 2, 1, "#ffffff40")]
    for dx in range(8, w - 5, 26):
        parts.extend([rect(x + dx, y - 1, 3, 8, color, shadow, 1), rect(x + dx + 1, y, 1, 5, "#ffffff45")])
    return "".join(parts)


def bulb(x, y, color):
    return circ(x, y, 4.2, color + "28") + circ(x, y, 1.65, color, ROOM_INK, 0.65) + circ(x - 0.3, y - 0.4, 0.6, "#ffffcb")


def fixtures(x, y, w, shade, glow):
    return (
        rpath(f"M{x-3} {y+4}l3-4h{w}l3 4-3 3h-{w}z", shade, ROOM_INK, 1.2)
        + rect(x + 2, y + 3, w - 4, 2.3, glow, r=1)
        + rpath(f"M{x+2} {y+7}l-12 28h{w+20}l-11-28z", glow + "12")
    )


def gauge(x, y, outer="#9fb0ba", screen="#dfdec0"):
    return (
        circ(x, y, 5.1, outer, ROOM_INK, 1.1)
        + circ(x, y, 3.5, screen, ROOM_INK, 0.65)
        + rpath(f"M{x-1.8} {y-0.9}h.6m1.2-1.1v.7m1.9.4-.4.4", stroke="#4d6066", line=0.6)
        + rpath(f"M{x} {y+0.8}l1.8-2.3", stroke="#b3543e", line=0.9)
        + circ(x, y + 0.8, 0.65, ROOM_INK)
    )


def room_frame(w, colors):
    back, top, side, floor, metal, highlight, trim = colors
    return (
        rect(0, 0, w, 116, ROOM_INK)
        + rect(4, 4, w - 8, 105, side)
        + rpath(f"M4 5h{w-8}l-13 12H17z", top)
        + rect(17, 17, w - 34, 68, back)
        + rpath("M4 5l13 12v68L4 104z", side)
        + rpath(f"M{w-4} 5l-13 12v68l13 19z", top)
        + rpath(f"M4 104l13-19h{w-34}l13 19z", floor)
        + rpath(f"M17 18v67h{w-34}", stroke=ROOM_INK + "a0", line=1.4)
        + rpath(f"M17 16h{w-34}", stroke=highlight, line=1.4)
        + "".join(
            rpath(f"M{x} 86l{round((x-w/2)*.105,1)} 17", stroke=ROOM_INK + "4f", line=0.85)
            for x in range(23, w - 17, 29)
        )
        + rpath(f"M7 99h{w-14}", stroke=highlight + "58", line=0.7)
        + "".join(rpath(f"M{x} 17v65m-1-64v64", stroke=side + "a0", line=0.65) for x in range(33, w - 16, 33))
        + rpath(f"M17 75h{w-34}", stroke=side, line=4)
        + rect(17, 78, w - 34, 5, metal)
        + rpath(f"M19 79h{w-40}", stroke=highlight + "62", line=0.85)
    )


def trim_frame(w, colors):
    back, top, side, floor, metal, highlight, trim = colors
    out = [
        rpath(f"M1 1h{w-2}v5H1z", ROOM_INK),
        rect(3, 2, w - 6, 3, metal),
        rpath(f"M4 3h{w-8}", stroke=highlight, line=0.8),
        rpath(f"M1 6h4v98H1zm{w-6} 0h4v98h-4z", metal),
        rpath(f"M5 9v90m{w-10} 0V9", stroke=trim, line=1.2),
        rpath(f"M0 104h{w}v12H0z", ROOM_INK),
        rect(3, 105, w - 6, 7, metal),
        rect(4, 105, w - 8, 1.2, highlight),
        rect(4, 112, w - 8, 1, side),
    ]
    for x in range(9, w - 8, 29):
        out.extend([rpath(f"M{x} 108h9", stroke=side, line=1.4), circ(x + 16, 108.8, 0.85, highlight)])
    for x in [3, w - 6]:
        out += [rect(x, 15, 3, 4, side), rect(x, 78, 3, 3, side), circ(x + 1, 48, 0.8, highlight)]
    return "".join(out)


def lighting(width, tint="#ffe0a3"):
    return (
        '<defs><radialGradient id="lamp" cx=".5" cy=".08" r=".72">'
        f'<stop stop-color="{tint}" stop-opacity=".24"/>'
        f'<stop offset=".58" stop-color="{tint}" stop-opacity=".07"/>'
        f'<stop offset="1" stop-color="{tint}" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="recess"><stop stop-color="#0b2227" stop-opacity=".28"/>'
        '<stop offset=".15" stop-color="#0b2227" stop-opacity="0"/>'
        '<stop offset=".85" stop-color="#0b2227" stop-opacity="0"/>'
        '<stop offset="1" stop-color="#0b2227" stop-opacity=".24"/></linearGradient></defs>'
        + rect(5, 6, width - 10, 97, "url(#lamp)")
        + rect(5, 6, width - 10, 97, "url(#recess)")
    )


def weight_plate(x, y, h, fill="#353f43", rim="#6c7b82"):
    return (
        rect(x, y - h / 2, 3.6, h, fill, ROOM_INK, 1, 1)
        + rpath(f"M{x+1.1} {y-h/2+1.5}v{h-3}", stroke=rim, line=0.7)
    )


def strength_room():
    # Steel-cobalt acoustic wall with warm timber wainscot & brass athletic stripe
    palette = ("#748896", "#536673", "#465864", "#73786e", "#637580", "#aebfc7", "#cfa063")
    out = [
        # Timber impact wainscot + brass athletic stripe along back wall
        rect(18, 53, 204, 22, "#a78c70"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#dca862"),
        rect(18, 50, 204, 1, "#f4d399"),
        "".join(rpath(f"M{x} 54v20", stroke="#8b7259", line=0.65) for x in range(26, 220, 16)),
        horizontal_pipe(19, 20, 202, "#798f9c", "#3b4c56"),
        fixtures(48, 9, 38, "#516573", "#ffe3a3"),
        fixtures(152, 9, 38, "#516573", "#ffe3a3"),
    ]

    # Shock-absorbing dark rubber gym floor mats under the three training zones
    for mx, mw in [(20, 74), (97, 48), (150, 69)]:
        out += [
            rpath(f"M{mx+3} 88h{mw-6}l4 8H{mx-1}z", "#384344", ROOM_INK, 1.15),
            rpath(f"M{mx+4} 90h{mw-8}", stroke="#5c6c6d", line=0.8),
            rpath(f"M{mx+2} 95h{mw-4}", stroke="#dca862", line=0.8),
        ]

    # LEFT STATION (x=24..90): Heavy Power Squat & Bench Rack + Olympic Barbell
    out += [
        # Base skids
        rect(29, 83, 10, 4, "#4b585e", ROOM_INK, 1, 0.8),
        rect(73, 83, 10, 4, "#4b585e", ROOM_INK, 1, 0.8),
        # Rear uprights (depth)
        rect(36, 33, 3.2, 51, "#4e5e67", ROOM_INK, 1),
        rect(72, 33, 3.2, 51, "#4e5e67", ROOM_INK, 1),
        # Pull-up crossbeam + gussets
        rpath("M31 31h50l2 4H29z", "#5c707b", ROOM_INK, 1.3),
        rpath("M43 33h26", stroke="#e3b168", line=1.6),
        # Padded leather bench in center of rack
        rpath("M51 77v9m10-9v9m-13 0h16", stroke=ROOM_INK, line=2.1),
        rpath("M46 72l3-4h14l3 4-2 4H48z", "#a85648", ROOM_INK, 1.3),
        rpath("M49 70h14", stroke="#dc8b76", line=1.2),
        # Front heavy uprights with pin holes
        rect(31, 32, 4.5, 52, "#6a808c", ROOM_INK, 1.25),
        rect(76.5, 32, 4.5, 52, "#6a808c", ROOM_INK, 1.25),
        "".join(
            circ(33.2, yy, 0.55, ROOM_INK) + circ(78.7, yy, 0.55, ROOM_INK)
            for yy in range(40, 78, 6)
        ),
        # Loaded Olympic barbell on J-cups (y=55)
        rect(21, 54, 70, 2.4, "#cfd6ca", ROOM_INK, 0.95, 0.8),
        rect(29, 55.5, 6, 2.5, "#dfa85b", ROOM_INK, 0.8),
        rect(77, 55.5, 6, 2.5, "#dfa85b", ROOM_INK, 0.8),
        weight_plate(25.5, 55.2, 16, "#313a3e", "#76878f"),
        weight_plate(22.2, 55.2, 12, "#404b50", "#8999a1"),
        weight_plate(83.0, 55.2, 16, "#313a3e", "#76878f"),
        weight_plate(86.3, 55.2, 12, "#404b50", "#8999a1"),
        circ(33.2, 55.2, 1.5, "#e8b86b", ROOM_INK, 0.6),
        circ(78.7, 55.2, 1.5, "#e8b86b", ROOM_INK, 0.6),
    ]

    # CENTER WALL & STATION (x=96..146): Interval Pace Clock + Crest + 2-Tier Dumbbell Rack + Chalk Stand
    out += [
        # Digital gym pace timer & status panel
        rect(97, 29, 30, 15, "#4c5f69", ROOM_INK, 1.3, 1.5),
        rect(100, 32, 18, 9, "#243b39", ROOM_INK, 0.9, 1),
        rpath(
            "M102.5 34.5h3v4h-3zm5.2 0h2.8v1.9h-2.8v2.1h2.8m2.4-3.2v.2m0 2.1v.2m2.2-3.3h3v4h-3z",
            stroke="#9be8ba",
            line=0.95,
        ),
        bulb(122.5, 34.5, "#92dfb0"),
        bulb(122.5, 39.5, "#f2be68"),
        # Mountain-barbell emblem plaque
        rect(131, 30, 15, 14, "#b89c78", ROOM_INK, 1.1, 1),
        rpath("M133 41l4-6 3 4 2-3 3 5z", "#556d78"),
        circ(136, 34, 1.4, "#eab96e"),
        # Two-tier horizontal hex dumbbell rack (y=60..85)
        rpath("M99 85l4-24h4l-3 24zm39 0-4-24h-4l3 24z", "#536570", ROOM_INK, 1.25),
        rect(100, 65, 41, 3, "#6d808b", ROOM_INK, 1, 0.8),
        rect(98, 75, 45, 3, "#6d808b", ROOM_INK, 1, 0.8),
    ]
    # Graduated pairs of hex dumbbells on top and bottom shelves
    for dx in [104, 115, 126]:
        out += [
            rect(dx, 61.5, 3.2, 4.5, "#333c40", ROOM_INK, 0.8, 0.6),
            rect(dx + 6.2, 61.5, 3.2, 4.5, "#333c40", ROOM_INK, 0.8, 0.6),
            rect(dx + 3, 63, 3.4, 1.6, "#ccd3c6", ROOM_INK, 0.6),
        ]
    for dx in [102, 114, 126]:
        out += [
            rect(dx, 70.5, 3.8, 5.4, "#2d363a", ROOM_INK, 0.85, 0.7),
            rect(dx + 7, 70.5, 3.8, 5.4, "#2d363a", ROOM_INK, 0.85, 0.7),
            rect(dx + 3.6, 72.4, 3.6, 1.7, "#ccd3c6", ROOM_INK, 0.6),
        ]
    # Gym chalk bowl on slim stand (x=145)
    out += [
        rpath("M145 73v12m-3 0h6", stroke=ROOM_INK, line=1.7),
        rpath("M141.5 70h7l-1.2 3.5h-4.6z", "#b9a889", ROOM_INK, 1),
        rpath("M142.5 70q2.5-2.4 5 0z", "#f5f2e4", ROOM_INK, 0.7),
    ]

    # RIGHT STATION (x=152..218): Hanging Heavy Bag + Cable Pulley Weight-Stack Tower
    out += [
        # Ceiling mount & V-chains + Reinforced leather heavy punching bag
        rect(160, 25, 9, 3, "#5a6b74", ROOM_INK, 0.9),
        rpath("M164.5 28l-4 8m4-8 4 8", stroke="#d8ae6c", line=1.25),
        rect(157.5, 35, 14, 40, "#b97352", ROOM_INK, 1.55, 5),
        rpath("M160 37v36", stroke="#d8926f", line=1.4),
        rpath("M168.5 37v36", stroke="#8d5239", line=1.5),
        rect(157.5, 43, 14, 3.5, "#4c3c36", ROOM_INK, 0.85),
        rect(157.5, 63, 14, 3.5, "#4c3c36", ROOM_INK, 0.85),
        rpath("M161 53h7", stroke="#e8c391", line=1.1),
        # Cable pulley weight-stack tower (x=180..217)
        rpath("M179 85l4-4h32l3 4-2 2h-37z", "#46545b", ROOM_INK, 1.3),
        rect(183, 33, 31, 50, "#627682", ROOM_INK, 1.5, 1.5),
        rect(187, 37, 23, 43, "#3b4a52", ROOM_INK, 1.1),
        # Guide rods & stacked iron plates
        rpath("M192 38v41m13-41v41", stroke="#aebdc2", line=1.2),
        "".join(
            rect(189.5, yy, 18, 3.2, "#2c3539" if idx < 4 else "#53636b", ROOM_INK, 0.75, 0.5)
            for idx, yy in enumerate(range(54, 79, 4))
        ),
        # Selector pin + pulley wheel + lat bar
        circ(207.5, 66, 1.3, "#eab661", ROOM_INK, 0.6),
        circ(198.5, 34, 4.2, "#c6a063", ROOM_INK, 1.1),
        circ(198.5, 34, 1.5, ROOM_INK),
        rpath("M198.5 38v9m-8 2l8-2 8 2", stroke="#d9dfd2", line=1.4),
        gauge(211, 45),
    ]

    # Foreground safety tread sills matching power.svg
    for a in [17, 194]:
        out += [rpath(f"M{a} 95h24l3 4h-28z", "#3d494d", ROOM_INK, 0.7)]
        for dx in [1, 8, 15]:
            out.append(rpath(f"M{a+dx} 98l2-3h3l-2 3z", "#d4a059"))

    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="116" viewBox="0 0 240 116">\n'
        + room_frame(240, palette)
        + "\n"
        + "".join(out)
        + "\n"
        + lighting(240)
        + "\n"
        + trim_frame(240, palette)
        + "\n</svg>\n"
    )
    (OUT / "strengthRoom.svg").write_text(svg, encoding="utf-8")


def work_gloves():
    """64x64 illustrated reinforced leather-and-brass work gloves icon for Resident Profile."""
    out = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
        '<defs><radialGradient id="gbg" cx=".45" cy=".35" r=".7">',
        '<stop stop-color="#f5e7c4"/><stop offset="1" stop-color="#d7c399"/></radialGradient></defs>',
        rect(3, 3, 58, 58, "url(#gbg)", "#6f6043", 1.8, 12),
        rect(6, 6, 52, 52, "none", "#fbf3de", 1.1, 9),
        # Back glove (left, slightly tilted)
        '<g transform="rotate(-11 24 34)">',
        rpath(
            "M13 43V27q0-4 3.5-4 2.2 0 2.8 2V19q0-3.2 3-3.2 2.6 0 2.9 2.6v-1.2q0-3 2.9-3 2.8 0 2.8 3.2v1.8q2.6-.8 3.4 2.2v11l3.2-3q2.4-1.8 4 .6 1.3 2.1-1.3 5.2L34 44z",
            "#be8345",
            ROOM_INK,
            1.8,
        ),
        rpath("M11.5 42h23.5l1.5 8.5H10z", "#e3cca1", ROOM_INK, 1.8),
        rpath("M13.5 45.5h19.5", stroke="#8d6238", line=1.2),
        "</g>",
        # Forefront glove (right, crisp detail + grip pad + brass rivet)
        '<g transform="rotate(8 38 35)">',
        rpath(
            "M25 44V26q0-3.8 3.4-3.8 2.4 0 2.9 2.2V18.5q0-3.3 3.1-3.3 2.8 0 3 2.8v-1.2q0-3 3-3 2.9 0 2.9 3.3v2.2q2.8-.7 3.5 2.4v10l3.4-3.2q2.5-1.7 4.1.8 1.3 2.3-1.5 5.4L46.5 44z",
            "#d99d56",
            ROOM_INK,
            2,
        ),
        # Highlight along fingers
        rpath("M28.2 25v10m6.2-15v13m6-12v12", stroke="#f2c684", line=1.2),
        # Reinforced dark palm/knuckle patch
        rect(28.5, 31, 15.5, 8.5, "#594c42", ROOM_INK, 1.4, 2.5),
        circ(32, 35.2, 1.1, "#eab969"),
        circ(40.5, 35.2, 1.1, "#eab969"),
        # Stitched canvas safety cuff + brass buckle strap
        rpath("M23.5 43h24.5l1.8 10H22z", "#efe0be", ROOM_INK, 2),
        rect(24.5, 45.2, 22.5, 3.4, "#9c5743", ROOM_INK, 1.1, 1),
        circ(35.8, 46.9, 1.8, "#f3c571", ROOM_INK, 1),
        rpath("M25 50.5h21.5", stroke="#9e8b69", line=1.1),
        "</g>",
        "</svg>\n",
    ]
    (OUT / "workGloves.svg").write_text("".join(out), encoding="utf-8")


# Exact character palettes from crew.py to preserve 100% character identity
CREW_PALETTES = [
    ("#c99067", "#ab7051", "#4a3d34", "#728e85", "#536c65", "#eab860", "#ba8b46"),
    ("#bb8161", "#975e49", "#534039", "#cc8b70", "#9c6455", "#c1c3a8", "#829b8b"),
    ("#e1ac85", "#bc8867", "#494441", "#6d9eae", "#517b87", "#aac4ae", "#779a90"),
    ("#8b5e4c", "#724b40", "#413833", "#b9a1b0", "#877786", "#eac188", "#c29a68"),
    ("#d5a47c", "#b78262", "#9c9b8b", "#96a074", "#697951", "#c8886b", "#a16c57"),
    ("#c99370", "#a57154", "#4b3c34", "#c69d62", "#96794f", "#84ad9e", "#628e85"),
]


def cpath(d, fill="none", stroke=CREW_INK, line=1.25):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linecap="round" stroke-linejoin="round"/>'


def dumbbell(cx, cy, tilt=0):
    """Cast-iron hex dumbbell centered at (cx, cy) for 32x54 resident scale."""
    body = (
        cpath(f"M{cx-4.6} {cy}h9.2", stroke="#d8ded0", line=1.7)
        + rect(cx - 6.4, cy - 3.1, 2.9, 6.2, "#2f383c", CREW_INK, 1.0, 0.7)
        + rect(cx + 3.5, cy - 3.1, 2.9, 6.2, "#2f383c", CREW_INK, 1.0, 0.7)
        + cpath(f"M{cx-5.0} {cy-1.8}v3.6m10.0-3.6v3.6", stroke="#7f9099", line=0.65)
    )
    return f'<g transform="rotate({tilt} {cx} {cy})">{body}</g>' if tilt else body


def head_elements(i, dy=0.0):
    skin, shade, hair, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    out = [
        cpath(
            "M8.4 11.5Q8 5.4 15.1 4.7q7-.8 9.4 5.3l-.2 3.9 1.8 2.2q.5 1.2-1.7 1.6l-.4 2.1q-1 3.6-7.1 3.4l-4.8-1.6-2.6-3.9q-3-.3-3.1-3.2-.2-2 2-2z",
            skin,
        ),
        cpath("M9.5 15.5q-.2-2-1.4-1.5m4.2 5.8q2.2 2.5 5.8 2.5", stroke=shade, line=0.9),
    ]
    if i in [1, 3, 5]:
        out.append(ell(14.5, 17.3, 1.4, 0.8, "#e08b7866"))
    if i == 0:
        out += [
            cpath("M8.3 14.6l-1-3.6 2.9-3 2.1 4.1-2.2.3-.4 3.9z", hair),
            cpath("M6.2 11.9q-.4-7.4 6.3-9.1l2-.5q7.5-.9 9.8 6.5l2.9 1.2-.2 2.2-12.2-.3-7.7 1.5z", accent),
            cpath("M11 10.7q-.1-5.5 2.8-8.1l2.3-.1q-1.9 4.5-1 7.6z", "#f4c979", line=0.65),
            cpath("M6.5 11.9l9-1.7 11 .5", stroke=accent_shadow, line=1.1),
        ]
    elif i == 1:
        out += [
            cpath("M7.3 13.2q-2-6 3-9.6 6-4.3 12.8 1.1l1.6 5.7q-4-1-6-4.2-4 4.3-8 5l-.1 3.7-2-.3-.2-1.6z", hair),
            cpath("M9 6.8q6-5.8 12.5-1.1", stroke=accent, line=1.9),
            ell(9.4, 17.7, 0.85, 0.95, "#e8bd75"),
        ]
    elif i == 2:
        out += [
            cpath("M7.6 13.4l-1-5.8q2-5.2 8-5.4 6-1 9.6 3.9l-.9 2.5-4 1.4-2-.8-4 2.4-.9 2.5-1.6-.5-.6-1.5z", hair),
            cpath("M6.6 9.8q1-6.9 7.9-7.8 6.8-1.2 9.2 4.6l4.1.6.7 1.4-6.4 1.5-6.4-1.2-7.8 2.3z", accent),
            cpath("M17.2 8.2l6.7-1.2 3.6.8", stroke=accent_shadow, line=0.85),
        ]
    elif i == 3:
        out += [
            cpath(
                "M6.6 12.5q-3.4-3 .2-6.2-.2-3.6 3.3-3.1 2.5-3.4 5.6-1.8 3.4-1.9 5.3.8 4.4-.1 4.1 3.5 2.8 2.6-.6 5.5-1.7 1.1-3.2-1.1-2.1 2-4.2-.7-1.3 3.3-4.3 2.1-.2 2.6-2.3 2.9l-1.3-1.9z",
                hair,
            ),
            cpath("M6.4 8.1q2.3-1.8 4.1-1.4m7.1-2q2.1-.8 3.4.6", stroke="#695344", line=0.8),
        ]
    elif i == 4:
        out += [
            cpath(
                "M6.4 13.4l.3-5.2-1.4-.3L8 4.6l2.7-.7-.8-1.4q4.3-2.3 7.1-.8l4 .3-.3 1.4q3.8-1 5 2.3l-2 1.8q-4.5.7-7.5 2.1l-4.6 2.4-1.3 4.5-1.4-.3-.1-2.7z",
                hair,
            ),
            cpath("M16.4 19.4q1-2 4.2-1.2l1.3-.4 2 1.8-2.4-.2-1.2.6-1.9-.6z", hair, line=0.65),
        ]
    else:
        out += [
            cpath("M7.3 13l-.6-4.1q0-7 8.5-7 8.8.1 9.4 6.1l-4.5 2.1-1.7-.5-4.8 2.7-1.4 5.2-2.6-.5-.3-3.2z", hair),
            cpath("M6.6 9.3q1-5 6.1-6.7l-.3-1.4 5-.2.2 1.6q5.3-.1 7.1 4.7l-.3 2.6-8-.9-9.2 3.2z", accent),
            cpath("M7 9.6l8.6-3.2 8.6.2.2 2-8.1.4-9 2.9z", "#5b6c62", line=0.75),
            cpath("M14.5 6.7l4-.9 1.1 3-4 .9zm5.6-1 3.5.1.6 2.7-3.2.4z", "#b8d0be", line=0.8),
            ell(9.4, 17.6, 0.85, 0.9, "#e89a7e"),
        ]
    if i not in [3, 5]:
        out += [cpath("M15.2 12.8l2.9-.5m3.4-.6 1.7-.1", stroke=hair, line=0.85)]
    out += [cpath("M16.2 19.2q2.5 2 4.9.2", stroke="#784f40", line=0.9)]
    if i == 4:
        out += [
            cpath(
                "M12 14l2.2-.2m.6-.7 4-.2.3 2.5q-2.8 2-4.2-.2zm4.4 1 1.6-.3m0-1.3 3.2.1.2 1.9q-1.6 1.8-3 .1z",
                "none",
                "#57574e",
                0.8,
            )
        ]
    if i in [1, 3, 5]:
        out += [cpath("M16.5 14.2l-.9-.4m7.6-.2.8-.4", stroke=CREW_INK, line=0.65)]
    out += [ell(17.1, 14.7, 0.79, 1.16, CREW_INK), ell(22.7, 14.0, 0.63, 1.02, CREW_INK)]
    body = "".join(out)
    return f'<g transform="translate(0 {dy})">{body}</g>' if dy else body


def training_frame(i, pose):
    """3-pose strength training strip (32x54 each):
    0: Athletic rack ready stance (heavy dumbbell held at chest/shoulder)
    1: Overhead barbell press (bar lifted high behind/above cap crown, zero face obstruction)
    2: Deep power squat + heavy curl exertion
    Foot soles stay anchored at y ≈ 51.0 to match crew.py exactly.
    """
    skin, shade, hair, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    dy = 2.0 if pose == 2 else (0.6 if pose == 1 else 0.0)
    out = []

    # Overhead barbell shaft + plates sit slightly behind top of crown in pose 1 so face/hat stay 100% crisp
    if pose == 1:
        out += [
            cpath("M2.0 5.4h28.0", stroke="#d5dbd0", line=1.8),
            rect(1.1, 1.4, 3.0, 8.0, "#2f383c", CREW_INK, 1.0, 0.8),
            rect(4.1, 2.6, 2.2, 5.6, "#465358", CREW_INK, 0.9, 0.6),
            rect(27.9, 1.4, 3.0, 8.0, "#2f383c", CREW_INK, 1.0, 0.8),
            rect(25.7, 2.6, 2.2, 5.6, "#465358", CREW_INK, 0.9, 0.6),
            # Far right raised arm & work-gloved grip reaching up to the bar
            cpath("M19.2 24.0l4.4-5.8 1.4-11.2 3.2.5-1.5 12.2-4.4 6.2z", shadow),
            rect(24.0, 4.0, 3.4, 3.4, "#c88e4b", CREW_INK, 0.95, 0.8),
            # Left raised arm behind/beside cheek reaching up to the bar
            cpath("M9.6 24.8l-3.6-6.2-.6-11.4 3.3-.3.9 10.6 2.8 5.2z", shirt),
            rect(4.8, 4.0, 3.4, 3.4, "#d99d56", CREW_INK, 0.95, 0.8),
        ]

    if i == 1:
        out += [f'<g transform="translate(0 {dy})">' + cpath("M10 13q-6-1-7 3t2 5q2 3-1 6 7 0 8-6z", hair) + "</g>"]
    if i == 3:
        out += [f'<g transform="translate(0 {dy})">' + cpath("M8 9q-5 2-3 6-4 3-.5 5-1 4 4 5l6-4 2-10z", hair) + "</g>"]
    if i == 5:
        out += [
            f'<g transform="translate(0 {dy})">'
            + cpath("M9.6 13.4q-4.8.5-5.3 4.3-.5 3.1 2.1 4.6-1.1 2.9 2.5 3.3 3.1-.7 3.3-5.2z", hair)
            + cpath("M5.6 21.4h3.2l-.3 1.7H5.4z", "#d97b66", line=0.75)
            + "</g>"
        ]

    if pose == 2:
        out += [
            cpath("M9.2 37.8l6.8.7-2.5 4.8-1.3 3.7-4.9-.3 1.5-4.7z", shadow),
            cpath("M7.3 46.2l5.8.5-.6 4.1H6.0q-1.5-1.6 1.3-3.2z", "#494b44"),
            cpath("M15.6 37.5l7.0-.4 1.9 4.9-1.0 4.9h-5.2l-1.5-4.7z", shirt),
            cpath("M17.4 46.7h5.3l1.4 1.7 2 .7.2 1.9h-9z", "#4b4e46"),
        ]
    else:
        out += [
            cpath("M9.6 36l6.8 1-1.2 8-1.8 4-5-.4 1.2-6z", shadow),
            cpath("M8.4 46l6 .6-.7 4H6.6q-1.6-1.6 1.5-3.2z", "#494b44"),
            cpath("M15.4 36l6.8-.4-.2 7 .1 6h-5.1l-1.1-6z", shirt),
            cpath("M16.8 46.7h5.1l1.3 1.7 2 .7.2 1.9h-8.8z", "#4b4e46"),
        ]

    if pose != 1:
        out += [
            cpath("M19 23.5q3.2-.4 4.2 2.2l2.2 3.2 2.4-2.2 2 1.8-3.4 4.8-4.2-.8-2.8-3.8z", shadow),
            rect(25.2, 26.2, 3.2, 3.2, "#c88e4b", CREW_INK, 0.95, 0.8),
        ]

    torso = [
        cpath("M8.5 25l3.2-3.7 6.9-.7 3.4 3.6-.1 7.6 1.4 5.8-2.8 3.1-11-.4-2-2.5 1.7-7.4z", shirt),
        cpath("M9.7 26l3.4-2.6-.6 8.7 1.1 6.8-4.3-.5-.8-1.4 1.2-7.3z", shadow, stroke="none"),
        cpath("M8.8 34.8l13.2-.2.4 2.4-14.2.2z", "#4c463b", line=0.9),
        cpath("M15.8 34.6h3.8v2.8h-3.8z", "#d8be86", line=0.7),
        cpath("M12.1 20.1l.2 3.7 4.4 2.2 2.7-3.5-.7-3z", shade),
        cpath("M11.1 22l5.6 3.1-2.4 2-3.8-3.7zm8.2-.7-2.6 3.8 2.6 1.1 2-3.2z", accent, line=0.9),
    ]
    out.append(f'<g transform="translate(0 {dy})">' + "".join(torso) + "</g>")
    out.append(head_elements(i, dy))

    if pose == 2:
        out += [
            cpath("M9.8 26.6q-3.4-.2-3.8 2.8l.4 5.6 3.2 1.5 5.8-3.4-1.6-2.9-3.8 1.8 1.2-3.8z", shirt),
            rect(13.8, 30.2, 3.5, 3.3, "#d99d56", CREW_INK, 0.95, 0.8),
            dumbbell(20.2, 32.0, -8),
        ]
    elif pose == 0:
        out += [
            cpath("M10.2 25.0q-3.6-.3-4 2.7l.2 5.4 3.4 1.4 5.2-4.2-1.8-2.6-3.2 2.2 1.2-3.5z", shirt),
            rect(13.0, 26.4, 3.5, 3.3, "#d99d56", CREW_INK, 0.95, 0.8),
            dumbbell(19.4, 27.6, -12),
        ]

    return "".join(out)


def training_poses():
    for index in range(len(CREW_PALETTES)):
        poses = [training_frame(index, pose) for pose in range(3)]
        strip = "".join(f'<g transform="translate({32*pose} 0)">{art}</g>' for pose, art in enumerate(poses))
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="54" viewBox="0 0 96 54">{strip}</svg>\n'
        (OUT / f"person-{index}-train.svg").write_text(svg, encoding="utf-8")


if __name__ == "__main__":
    strength_room()
    work_gloves()
    training_poses()

"""Original procedural vector art for v0.3.0:
- Six new SPECIAL training room cutaways (perceptionRoom, agilityRoom, intelligenceRoom,
  enduranceRoom, charismaRoom, luckRoom) with seamless 1..3-unit merge geometry and (122.5, 34.5) pace LEDs.
- Child portrait plates: person-{0..5}-child.svg (32x54).
- Multi-row v0.3 character pose atlases: person-{0..5}-v03.svg (96x486 = 3 cols x 9 rows of 32x54 frames):
    row 0 (child): 0 standing, 1 fire-evasion crouch, 2 walking
    row 1 (pair):  0 chat wave, 1 warm clasp, 2 leaning nod
    row 2 (preg):  0 standing/working maternity, 1 fire-evasion shield, 2 maternity walk
    row 3 (P):     0 scope ready, 1 sighting spyglass, 2 logging range
    row 4 (A):     0 sprint crouch, 1 vault tuck jump, 2 reflex lunge
    row 5 (I):     0 reading schematic, 1 probing circuit, 2 eureka module
    row 6 (E):     0 steady jog, 1 runner stride A, 2 runner stride B
    row 7 (C):     0 cue poise, 1 broadcast mic gesture, 2 open-arm bow
    row 8 (L):     0 lucky token ready, 1 high toss, 2 triumphant catch
Preserves all v0.1.0 and v0.2.0 assets untouched.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/assets/art"
ROOM_INK = "#222e32"
CREW_INK = "#303535"

CREW_PALETTES = [
    ("#c99067", "#ab7051", "#4a3d34", "#728e85", "#536c65", "#eab860", "#ba8b46"),
    ("#bb8161", "#975e49", "#534039", "#cc8b70", "#9c6455", "#c1c3a8", "#829b8b"),
    ("#e1ac85", "#bc8867", "#494441", "#6d9eae", "#517b87", "#aac4ae", "#779a90"),
    ("#8b5e4c", "#724b40", "#413833", "#b9a1b0", "#877786", "#eac188", "#c29a68"),
    ("#d5a47c", "#b78262", "#9c9b8b", "#96a074", "#697951", "#c8886b", "#a16c57"),
    ("#c99370", "#a57154", "#4b3c34", "#c69d62", "#96794f", "#84ad9e", "#628e85"),
]


def rect(x, y, w, h, fill, stroke="none", line=1, r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def rpath(d, fill="none", stroke="none", line=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linejoin="round" stroke-linecap="round"/>'


def circ(x, y, r, fill, stroke="none", line=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def ell(x, y, rx, ry, fill, stroke="none", line=1):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{line}"/>'


def horizontal_pipe(x, y, w, color, shadow):
    parts = [rect(x, y, w, 5.5, color, shadow, 1.5), rect(x + 1, y + 1, w - 2, 1, "#ffffff3c")]
    for dx in range(10, w - 6, 28):
        parts.extend([rect(x + dx, y - 1, 3, 7.5, color, shadow, 1), rect(x + dx + 1, y, 1, 5, "#ffffff42")])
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
        circ(x, y, 5.0, outer, ROOM_INK, 1.1)
        + circ(x, y, 3.4, screen, ROOM_INK, 0.65)
        + rpath(f"M{x-1.8} {y-0.9}h.6m1.2-1.1v.7m1.8.4-.4.4", stroke="#4d6066", line=0.6)
        + rpath(f"M{x} {y+0.8}l1.7-2.2", stroke="#b3543e", line=0.9)
        + circ(x, y + 0.8, 0.65, ROOM_INK)
    )


def pace_board(code_glyph_d, frame_fill="#4c5f69", screen_fill="#223836", stroke_color="#9be8ba"):
    """Shared telemetry pace clock placing active LED at exact (122.5, 34.5) for Chamber pulse."""
    return (
        rect(97, 29, 30, 15, frame_fill, ROOM_INK, 1.25, 1.5)
        + rect(100, 32, 18, 9, screen_fill, ROOM_INK, 0.85, 1)
        + rpath(code_glyph_d, stroke=stroke_color, line=0.95)
        + bulb(122.5, 34.5, "#92dfb0")
        + bulb(122.5, 39.5, "#f2be68")
    )


def floor_mats(zones, mat_fill="#394445", rim_stroke="#607172", stripe="#d8a862"):
    out = []
    for mx, mw in zones:
        out += [
            rpath(f"M{mx+3} 88h{mw-6}l4 8H{mx-1}z", mat_fill, ROOM_INK, 1.1),
            rpath(f"M{mx+4} 90h{mw-8}", stroke=rim_stroke, line=0.8),
            rpath(f"M{mx+2} 95h{mw-4}", stroke=stripe, line=0.8),
        ]
    return "".join(out)


def safety_sills(tread="#d4a059"):
    out = []
    for a in [17, 194]:
        out.append(rpath(f"M{a} 95h24l3 4h-28z", "#3d494d", ROOM_INK, 0.7))
        for dx in [1, 8, 15]:
            out.append(rpath(f"M{a+dx} 98l2-3h3l-2 3z", tread))
    return "".join(out)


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


def write_room(name, palette, parts, tint="#ffe0a3"):
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="116" viewBox="0 0 240 116">\n'
        + room_frame(240, palette)
        + "\n"
        + "".join(parts)
        + "\n"
        + lighting(240, tint)
        + "\n"
        + trim_frame(240, palette)
        + "\n</svg>\n"
    )
    (OUT / f"{name}.svg").write_text(svg, encoding="utf-8")


def perception_room():
    """P · 感知训练室 — Optical Rangefinder & Acoustic Signal Observatory."""
    palette = ("#6c8782", "#4b6461", "#3e5553", "#6f776c", "#5d7370", "#adc7c1", "#d4ae6a")
    out = [
        rect(18, 53, 204, 22, "#8c9c92"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#c8a362"),
        horizontal_pipe(19, 20, 202, "#75928e", "#384d4b"),
        fixtures(46, 9, 38, "#496360", "#d8f5dc"),
        fixtures(154, 9, 38, "#496360", "#d8f5dc"),
        floor_mats([(20, 72), (96, 48), (150, 69)], "#364443", "#5c7370", "#d4ae6a"),
        # Sighting range lane markings on floor
        rpath("M32 92h48m88 0h38", stroke="#9ec4ba", line=0.9),
        # LEFT STATION (x=24..88): Brass Theodolite / Optical Rangefinder Tripod + Illuminated Target Drum
        rpath("M43 85l7-23 7 23m-7-23v24", stroke=ROOM_INK, line=2.1),
        rpath("M43 85l7-23 7 23", stroke="#c79d5e", line=1.1),
        rect(46, 56, 8, 6, "#556c69", ROOM_INK, 1.1, 1),
        rpath("M39 53l18-3 2 5-18 3z", "#d8ad65", ROOM_INK, 1.2),
        circ(58, 52, 3.2, "#9be8db", ROOM_INK, 0.9),
        # Illuminated bulls-eye target board on rail (x=70..91)
        rpath("M80 34v51m-6 0h12", stroke="#4d6360", line=2.0),
        circ(80, 50, 11.5, "#e8dec0", ROOM_INK, 1.3),
        circ(80, 50, 8.0, "#4c6d6b", ROOM_INK, 0.9),
        circ(80, 50, 4.6, "#d97a58", ROOM_INK, 0.8),
        circ(80, 50, 1.8, "#f7e59b", ROOM_INK, 0.6),
        # CENTER: Telemetry pace board + Topographic wind/optics chart
        pace_board("M102 38l3-3 3 4 3-5 3 4h3", "#49625f", "#1e3533", "#97ebd7"),
        rect(130, 29, 17, 15, "#dfd3b2", ROOM_INK, 1.1, 1),
        circ(138.5, 36.5, 4.8, "none", "#51706c", 0.9),
        rpath("M133.5 36.5h10m-5-5v10", stroke="#b5644a", line=0.75),
        # Center calibration lens rack
        rect(102, 63, 40, 21, "#5c7370", ROOM_INK, 1.25, 1.5),
        rect(105, 66, 34, 6, "#374b49", ROOM_INK, 0.85),
        circ(111, 69, 2.2, "#9be8db", ROOM_INK, 0.6),
        circ(121, 69, 2.2, "#f0c775", ROOM_INK, 0.6),
        circ(131, 69, 2.2, "#9be8db", ROOM_INK, 0.6),
        rect(105, 75, 34, 6, "#809691", ROOM_INK, 0.8),
        # RIGHT STATION (x=152..216): Acoustic Parabolic Dish & Oscilloscope Signal Desk
        rpath("M164 85V57", stroke=ROOM_INK, line=2.4),
        rpath("M156 85h16", stroke="#526865", line=2.2),
        rpath("M170 42q-14 4-14 15t14 15q-5-8-5-15t5-15z", "#c8b996", ROOM_INK, 1.3),
        rpath("M165 57h9", stroke="#d8a25e", line=1.3),
        circ(174, 57, 2.0, "#e58463", ROOM_INK, 0.7),
        # Signal oscilloscope console (x=181..216)
        rect(181, 56, 34, 29, "#5b726f", ROOM_INK, 1.4, 1.5),
        rect(184, 41, 28, 16, "#465b59", ROOM_INK, 1.3, 1.5),
        rect(187, 44, 16, 10, "#1d3633", ROOM_INK, 0.9, 1),
        rpath("M188.5 49h3l2-3.5 2.5 6.5 2.5-5 2 2h2", stroke="#92f0d4", line=1.0),
        gauge(208, 49, "#b9ad88", "#e8dcb8"),
        rect(185, 61, 26, 8, "#829994", ROOM_INK, 0.9),
        bulb(189, 75, "#92dfb0"),
        bulb(197, 75, "#f2be68"),
        circ(207, 75, 3.0, "#c89f60", ROOM_INK, 0.9),
        safety_sills("#d4ae6a"),
    ]
    write_room("perceptionRoom", palette, out, "#dff5e4")


def agility_room():
    """A · 敏捷训练室 — Reflex Balance Beam, Vault Horse & Speed Hurdle Course."""
    palette = ("#8b7d6b", "#695d4f", "#594e42", "#787264", "#756a5c", "#cbbba2", "#e2955a")
    out = [
        rect(18, 53, 204, 22, "#ab9478"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#e08d55"),
        horizontal_pipe(19, 20, 202, "#8f816f", "#4c4339"),
        fixtures(48, 9, 38, "#6a5c4d", "#ffe3ac"),
        fixtures(152, 9, 38, "#6a5c4d", "#ffe3ac"),
        floor_mats([(20, 76), (100, 44), (148, 71)], "#3e3d38", "#6f6c61", "#e2955a"),
        # LEFT STATION (x=24..92): Pommel Vaulting Box + Low Reflex Hurdles
        rpath("M31 85l4-16h26l4 16", stroke=ROOM_INK, line=2.2),
        rect(29, 63, 38, 8, "#b86b4b", ROOM_INK, 1.35, 3),
        rpath("M32 65h32", stroke="#df9472", line=1.2),
        rpath("M41 63v-3h4v3m6 0v-3h4v3", stroke=ROOM_INK, line=1.3),
        rect(34, 71, 28, 6, "#9e8568", ROOM_INK, 1.1, 1),
        # Twin speed hurdles (x=71..93)
        rpath("M73 85V73h18v12m-20 0h5m13 0h5", stroke=ROOM_INK, line=1.8),
        rect(72, 71, 20, 3.5, "#f0b365", ROOM_INK, 0.9, 1),
        rpath("M75 72.7h4m6 0h4", stroke="#9e4933", line=1.3),
        # CENTER: Electronic Reflex Light Matrix + Pace Board + Balance Beam
        pace_board("M102 39l4-5 4 5m3-2h5", "#63574a", "#2b2a22", "#f6c979"),
        rect(130, 29, 16, 15, "#544b41", ROOM_INK, 1.15, 1.5),
        circ(135, 34, 1.8, "#f29d5c", ROOM_INK, 0.6),
        circ(141, 34, 1.8, "#95dfb2", ROOM_INK, 0.6),
        circ(135, 40, 1.8, "#95dfb2", ROOM_INK, 0.6),
        circ(141, 40, 1.8, "#f5d378", ROOM_INK, 0.6),
        # Precision balance beam in center (x=101..143)
        rpath("M106 85l3-9m29 9-3-9", stroke=ROOM_INK, line=2.2),
        rect(100, 73, 44, 4.5, "#d4ad7d", ROOM_INK, 1.15, 1.2),
        rect(102, 73.8, 40, 1.1, "#f0d4aa"),
        # RIGHT STATION (x=152..216): Overhead Gymnastic Rings Frame + Reflex Speed-Ball Stand
        rect(154, 31, 40, 3.8, "#6c6358", ROOM_INK, 1.25, 1),
        rect(155, 34, 3.6, 51, "#5d554b", ROOM_INK, 1.2),
        rect(189.4, 34, 3.6, 51, "#5d554b", ROOM_INK, 1.2),
        # Twin wooden gymnastic rings on straps
        rpath("M167 35v15m14-15v15", stroke="#d9c39e", line=1.4),
        circ(167, 53.5, 4.2, "none", "#d99858", 2.0),
        circ(167, 53.5, 4.2, "none", ROOM_INK, 0.7),
        circ(181, 53.5, 4.2, "none", "#d99858", 2.0),
        circ(181, 53.5, 4.2, "none", ROOM_INK, 0.7),
        # Spring-mounted reflex speed-ball (x=205)
        ell(205, 85, 8, 2.8, "#45423c", ROOM_INK, 1.1),
        rpath("M205 84V59", stroke="#c9b99b", line=1.8),
        rpath("M203 75h4m-4 3h4m-4 3h4", stroke=ROOM_INK, line=1.0),
        circ(205, 54, 6.2, "#cf6549", ROOM_INK, 1.3),
        rpath("M201 51q4-2 7 1", stroke="#f09d7e", line=1.1),
        safety_sills("#e2955a"),
    ]
    write_room("agilityRoom", palette, out, "#ffe2b0")


def intelligence_room():
    """I · 智力训练室 — Outpost Engineering Drafting Studio & Logic Terminal Lab."""
    palette = ("#6d7d8e", "#4e5d6d", "#414e5c", "#6c726d", "#5d6c7a", "#b4c5d4", "#d6b26b")
    out = [
        rect(18, 53, 204, 22, "#8f7a66"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#caa563"),
        horizontal_pipe(19, 20, 202, "#768899", "#3a4652"),
        fixtures(48, 9, 38, "#4c5d6e", "#e4f0ff"),
        fixtures(152, 9, 38, "#4c5d6e", "#e4f0ff"),
        floor_mats([(20, 72), (96, 48), (150, 69)], "#37414a", "#5c6c7a", "#d6b26b"),
        # LEFT STATION (x=24..90): Tilted Blueprint Drafting Desk + Articulated Brass Lamp + Bookshelf
        rect(22, 31, 24, 34, "#6f5949", ROOM_INK, 1.3, 1),
        rect(24, 34, 20, 9, "#4d3e33", ROOM_INK, 0.8),
        rect(24, 45, 20, 9, "#4d3e33", ROOM_INK, 0.8),
        rect(24, 56, 20, 7, "#4d3e33", ROOM_INK, 0.8),
        "".join(
            rect(bx, by, 3.2, 7.5, bc, ROOM_INK, 0.6)
            for bx, by, bc in [
                (25.5, 35, "#b86b58"),
                (29.2, 35, "#749c92"),
                (33.0, 35, "#d4ae6a"),
                (37.2, 35, "#798eb0"),
                (26.0, 46, "#8aa67e"),
                (30.0, 46, "#c78b63"),
                (34.5, 46, "#d9cfa8"),
            ]
        ),
        # Tilted drafting table with cyan blueprint (x=48..90)
        rpath("M52 85l4-18m26 18-4-18m-23 9h20", stroke=ROOM_INK, line=2.1),
        rpath("M47 68l6-13h35l-5 13z", "#345d7a", ROOM_INK, 1.3),
        rpath("M52 65l4-8h26l-3 8z", "none", "#9fd9f2", 0.85),
        rpath("M57 61h16m-11-3v6", stroke="#bceaff", line=0.8),
        rpath("M80 55v-9l-5-3", stroke="#d4aa63", line=1.5),
        rpath("M71 43l5-3 4 4z", "#e8c47a", ROOM_INK, 0.9),
        # CENTER: Slate Formula Chalkboard + Pace Board + Specimen Rack
        pace_board("M103 34.5h4m-2 0v4.5m-2 0h4m4-4.5h5v4.5h-5z", "#4b5c6c", "#1e3038", "#9ee6f5"),
        rect(130, 29, 18, 15, "#2d423e", ROOM_INK, 1.2, 1),
        rpath("M133 34h6m-6 4h11m-8 3h7", stroke="#d8ead8", line=0.85),
        # Lab bench with glowing flasks in center (x=101..143)
        rect(101, 68, 42, 17, "#647584", ROOM_INK, 1.25, 1),
        rect(99, 65, 46, 3.5, "#c5b293", ROOM_INK, 1.0, 0.8),
        rpath("M109 65l2.5-7h3l2.5 7z", "#8be6de", ROOM_INK, 0.9),
        rpath("M122 65v-8h4v8z", "#f2cb78", ROOM_INK, 0.9),
        circ(134, 60, 3.6, "#9ed8f5", ROOM_INK, 0.9),
        rpath("M134 63.6V65", stroke=ROOM_INK, line=1.4),
        # RIGHT STATION (x=152..216): Dual Mainframe CRT Logic Console & Tape Reels
        rect(153, 35, 30, 50, "#556675", ROOM_INK, 1.45, 1.5),
        circ(161.5, 45, 5.2, "#2f3942", ROOM_INK, 1.0),
        circ(174.5, 45, 5.2, "#2f3942", ROOM_INK, 1.0),
        circ(161.5, 45, 1.8, "#d4b26b"),
        circ(174.5, 45, 1.8, "#d4b26b"),
        rect(157, 54, 22, 9, "#24383b", ROOM_INK, 0.9),
        rpath("M159 58.5h6l2-2.5 2 4.5 2-2h5", stroke="#92efb8", line=0.95),
        bulb(160, 68, "#92dfb0"),
        bulb(168, 68, "#8ad8f5"),
        bulb(176, 68, "#f2be68"),
        # Operator desk & glowing CRT terminal (x=185..217)
        rpath("M188 85V69h26v16", stroke=ROOM_INK, line=2.1),
        rect(185, 66, 32, 3.5, "#b89c78", ROOM_INK, 1.1, 0.8),
        rect(190, 49, 21, 16, "#697b89", ROOM_INK, 1.25, 2),
        rect(193, 52, 15, 10, "#1d3538", ROOM_INK, 0.9, 1),
        rpath("M195 55h8m-8 3h11m-11 2.5h6", stroke="#9ef0d8", line=0.9),
        safety_sills("#d6b26b"),
    ]
    write_room("intelligenceRoom", palette, out, "#dcecff")


def endurance_room():
    """E · 耐力训练室 — Incline Mechanical Treadmill, Stationary Ergometer & Cardio Chamber."""
    palette = ("#748573", "#546454", "#465446", "#6f7568", "#627261", "#b7cab4", "#dc9e5b")
    out = [
        rect(18, 53, 204, 22, "#978a72"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#d69554"),
        horizontal_pipe(19, 20, 202, "#7d917b", "#3c4a3c"),
        # Heavy ventilation grille for oxygen/stamina training
        rect(52, 28, 34, 9, "#556655", ROOM_INK, 1.1, 1),
        "".join(rpath(f"M55 {yy}h28", stroke="#334033", line=1.0) for yy in [31, 34]),
        fixtures(46, 9, 38, "#526452", "#ffe5ad"),
        fixtures(154, 9, 38, "#526452", "#ffe5ad"),
        floor_mats([(20, 74), (98, 46), (149, 70)], "#374239", "#5f7161", "#dc9e5b"),
        # LEFT STATION (x=24..90): Heavy Mechanical Incline Treadmill
        rpath("M25 84l6-5h54l4 5-3 3H27z", "#3b453e", ROOM_INK, 1.4),
        rpath("M31 82h48", stroke="#d89b56", line=1.1),
        "".join(rpath(f"M{tx} 80l-2 5", stroke="#68786c", line=0.9) for tx in range(33, 79, 7)),
        # Front motor hood + upright console & brass safety handrails
        rpath("M26 79l4-9h14l3 9z", "#647864", ROOM_INK, 1.25),
        rpath("M35 70l5-25h4l-5 25z", "#556756", ROOM_INK, 1.2),
        rpath("M42 48h24l2 4H43", stroke=ROOM_INK, line=2.4),
        rpath("M42 48h24", stroke="#dfab65", line=1.3),
        rect(36, 41, 13, 8, "#3e4f40", ROOM_INK, 1.1, 1.2),
        rect(38, 43, 9, 4, "#203830", ROOM_INK, 0.7),
        # CENTER: Cardio Heart-Rate Monitor + Hydration & Towel Station
        pace_board("M102 37h3l2-3 2.5 5.5 2.5-4.5 1.5 2h3.5", "#4f6250", "#1f3528", "#9ef2b4"),
        rect(130, 29, 16, 15, "#c9b998", ROOM_INK, 1.1, 1),
        rpath("M138 40l-4-4q-2-2.5.5-4 2-1.2 3.5 1.2 1.5-2.4 3.5-1.2 2.5 1.5.5 4z", "#c95b49", ROOM_INK, 0.7),
        # Hydration cooler & towel shelf (x=103..141)
        rect(104, 66, 36, 19, "#657764", ROOM_INK, 1.2, 1),
        rect(109, 51, 12, 15, "#96dce0", ROOM_INK, 1.05, 3),
        rect(111, 56, 8, 9, "#5fc3cc"),
        rect(125, 60, 12, 5, "#ead9b7", ROOM_INK, 0.85, 1.2),
        rect(125, 56, 12, 4, "#d9896c", ROOM_INK, 0.85, 1.2),
        # RIGHT STATION (x=152..216): Flywheel Ergometer Bike & Oxygen Pressure Tank
        rpath("M156 85h38", stroke=ROOM_INK, line=2.4),
        circ(165, 75, 9.5, "#4c5c4e", ROOM_INK, 1.4),
        circ(165, 75, 6.2, "#c99f61", ROOM_INK, 0.9),
        circ(165, 75, 2.0, ROOM_INK),
        rpath("M165 75l12-16m-3 16 11-12m-12-7h7", stroke="#6c7f6c", line=2.0),
        rpath("M183 61h8l-1 3h-7z", "#a65946", ROOM_INK, 1.0),
        rpath("M174 58l-3-10h6", stroke="#dfb06a", line=1.6),
        # Twin high-pressure oxygen/air cylinders + gauge (x=199..216)
        rect(199, 48, 7.5, 37, "#678f86", ROOM_INK, 1.2, 3.5),
        rect(208, 48, 7.5, 37, "#678f86", ROOM_INK, 1.2, 3.5),
        rect(198, 63, 18.5, 3, "#46544c", ROOM_INK, 0.8),
        gauge(207, 41, "#b8ac86", "#e6dabb"),
        safety_sills("#dc9e5b"),
    ]
    write_room("enduranceRoom", palette, out, "#e6f5cc")


def charisma_room():
    """C · 魅力训练室 — Outpost Broadcast Studio, Rhetoric Podium & Lounge."""
    palette = ("#8e7479", "#6c555a", "#5b464b", "#786b68", "#755f64", "#d6bcc0", "#e3b469")
    out = [
        # Warm acoustic wood-slat wall & velvet stage valence
        rect(18, 53, 204, 22, "#a9826c"),
        "".join(rpath(f"M{x} 54v20", stroke="#876451", line=0.75) for x in range(24, 220, 10)),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#e3b469"),
        # Acoustic burgundy stage drapes framing top corners
        rpath("M18 18h20l-4 32H18zm184 0h20v32h-16z", "#8f494f", ROOM_INK, 1.1),
        fixtures(48, 9, 38, "#6e555a", "#ffe4b5"),
        fixtures(152, 9, 38, "#6e555a", "#ffe4b5"),
        # Plush woven studio rugs
        floor_mats([(20, 74), (98, 46), (149, 70)], "#5b3e44", "#8f686e", "#e3b469"),
        # LEFT STATION (x=24..90): Rhetoric Wooden Podium + Vintage Brass Ribbon Microphone
        rpath("M36 85l3-24h20l3 24z", "#8b624c", ROOM_INK, 1.35),
        rpath("M33 61l3-4h26l3 4-2 3H35z", "#b98968", ROOM_INK, 1.25),
        rect(42, 66, 14, 12, "#a6785c", ROOM_INK, 0.9, 1),
        circ(49, 72, 2.8, "#e6be73", ROOM_INK, 0.7),
        # Tall vintage studio ribbon microphone on weighted stand (x=74)
        ell(74, 85, 6.5, 2.2, "#463d3f", ROOM_INK, 1.0),
        rpath("M74 84V49", stroke="#dfb269", line=1.7),
        rect(71, 40, 6, 9.5, "#d8ded6", ROOM_INK, 1.05, 2.8),
        rpath("M72 43h4m-4 2.5h4", stroke="#596366", line=0.8),
        rpath("M69.5 45q0 6 4.5 6t4.5-6", stroke="#dfb269", line=1.1),
        # CENTER: Illuminated "ON AIR" Broadcast Sign + Pace Board + Acoustic Mixing Console
        pace_board("M102.5 35q2.5-2 5 0t5 0 5 0m-15 3.5q2.5-2 5 0t5 0 5 0", "#695156", "#2b2024", "#f7ce86"),
        rect(130, 29, 17, 15, "#9c4447", ROOM_INK, 1.2, 1.5),
        rect(132.5, 32, 12, 9, "#f5d08a", ROOM_INK, 0.8, 1),
        circ(138.5, 36.5, 2.2, "#c94c44"),
        # Studio VU mixing desk (x=101..143)
        rect(101, 67, 42, 18, "#6a5559", ROOM_INK, 1.25, 1),
        rect(104, 70, 15, 6, "#eadab8", ROOM_INK, 0.8),
        rect(123, 70, 15, 6, "#eadab8", ROOM_INK, 0.8),
        rpath("M111 75l2-4m17 4-2-4", stroke="#b34d3e", line=0.9),
        # RIGHT STATION (x=152..216): Full-Length Gilded Rehearsal Mirror + Broadcast Lounge Armchair & Radio
        rect(154, 34, 24, 49, "#c99f62", ROOM_INK, 1.35, 2),
        rect(157, 37, 18, 43, "#9ec2c4", ROOM_INK, 0.9, 1),
        rpath("M159 43l10-4-10 14zm4 18 10-12v7l-8 10z", "#d7ecec", line=0),
        # Cozy studio armchair & vacuum-tube transceiver cabinet (x=183..216)
        rpath("M183 85V68q0-4 4-4h14q4 0 4 4v17z", "#a85c52", ROOM_INK, 1.3),
        rect(185, 74, 18, 5, "#cf7c6d", ROOM_INK, 0.9, 1.2),
        rect(206, 52, 12, 33, "#6e5346", ROOM_INK, 1.2, 1.2),
        circ(212, 60, 3.6, "#d9c59e", ROOM_INK, 0.85),
        bulb(212, 70, "#f2be68"),
        safety_sills("#e3b469"),
    ]
    write_room("charismaRoom", palette, out, "#ffe4c4")


def luck_room():
    """L · 幸运训练室 — Brass Probability Wheel, Star Crest & Mechanical Baize Game Table."""
    palette = ("#668273", "#496155", "#3c5147", "#6d7468", "#587063", "#b2cebe", "#e8bd64")
    out = [
        rect(18, 53, 204, 22, "#8f755d"),
        rpath("M18 53h204", stroke=ROOM_INK, line=1.1),
        rect(18, 50, 204, 3, "#e8bd64"),
        horizontal_pipe(19, 20, 202, "#6f8d7d", "#35473e"),
        fixtures(48, 9, 38, "#486154", "#ffebb3"),
        fixtures(152, 9, 38, "#486154", "#ffebb3"),
        floor_mats([(20, 74), (98, 46), (149, 70)], "#33453c", "#587566", "#e8bd64"),
        # LEFT STATION (x=24..90): Large Brass-Rimmed Probability Fortune Wheel on Pedestal
        rpath("M50 85l7-24 7 24m-11 0h18", stroke=ROOM_INK, line=2.3),
        rpath("M51 85l6-22 6 22", stroke="#c99c58", line=1.2),
        circ(57, 51, 17.5, "#e6bd68", ROOM_INK, 1.5),
        circ(57, 51, 14.5, "#365949", ROOM_INK, 1.0),
        # 8 alternating wheel sectors
        rpath("M57 36.5v29M42.5 51h29M46.8 40.8l20.4 20.4M67.2 40.8L46.8 61.2", stroke="#e8bd64", line=1.0),
        circ(57, 51, 4.0, "#d96b52", ROOM_INK, 1.0),
        circ(57, 51, 1.5, "#fff0be"),
        # Top pointer clapper
        rpath("M55 31h4l-2 5z", "#e0644c", ROOM_INK, 0.9),
        # Brass tally pedestal (x=80)
        rect(78, 66, 11, 19, "#5b7365", ROOM_INK, 1.15, 1),
        rect(79.5, 69, 8, 5, "#eadbb8", ROOM_INK, 0.7),
        # CENTER: Score Reel Pace Board + Four-Point Star / Clover Plaque + Token Chest
        pace_board("M102.5 34.5h3v4.5h-3zm5.5 0h3v4.5h-3zm5.5 0h3v4.5h-3z", "#486154", "#1d3328", "#f7dc88"),
        rect(130, 29, 17, 15, "#d8c49b", ROOM_INK, 1.15, 1),
        rpath("M138.5 31.5l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z", "#d99b38", ROOM_INK, 0.75),
        # Center token & dice cabinet (x=102..142)
        rect(102, 67, 40, 18, "#6a5444", ROOM_INK, 1.25, 1.2),
        rect(104, 64, 36, 4, "#3b6e56", ROOM_INK, 1.0, 0.8),
        rect(111, 59, 5, 5, "#f5eed8", ROOM_INK, 0.85, 0.8),
        circ(113.5, 61.5, 0.7, ROOM_INK),
        rect(119, 59, 5, 5, "#f5eed8", ROOM_INK, 0.85, 0.8),
        circ(120.5, 60.5, 0.6, ROOM_INK),
        circ(122.5, 62.5, 0.6, ROOM_INK),
        circ(131, 61.5, 2.6, "#eab95c", ROOM_INK, 0.8),
        # RIGHT STATION (x=152..216): Emerald-Baize Mechanical Pinball / Probability Table & Score Backbox
        rpath("M158 85l3-15m46 15-3-15", stroke=ROOM_INK, line=2.3),
        rpath("M154 68l6-7h46l6 7-3 5h-52z", "#7a5c46", ROOM_INK, 1.35),
        rpath("M160 66l4-4h38l4 4z", "#3d7c5e", ROOM_INK, 0.9),
        circ(173, 64, 1.6, "#f2c66d"),
        circ(183, 63, 1.6, "#e37056"),
        circ(193, 64, 1.6, "#f2c66d"),
        # Illuminated backbox score marquee (x=194..216)
        rect(194, 37, 21, 25, "#597364", ROOM_INK, 1.35, 1.5),
        rect(197, 40, 15, 11, "#223b30", ROOM_INK, 0.9, 1),
        rpath("M200 48l2.5-5 2.5 5 2.5-5 2.5 5", stroke="#f5ce73", line=1.0),
        bulb(200.5, 56, "#92dfb0"),
        bulb(208.5, 56, "#f2be68"),
        safety_sills("#e8bd64"),
    ]
    write_room("luckRoom", palette, out, "#fff0be")


# ==============================================================================
# Character Poses: Child Portraits + Multi-Row v0.3 Atlas (person-{0..5}-v03.svg)
# ==============================================================================

def cpath(d, fill="none", stroke=CREW_INK, line=1.25):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linecap="round" stroke-linejoin="round"/>'


def adult_back_hair(i, dy=0.0, is_child=False):
    _, _, hair, _, _, _, _ = CREW_PALETTES[i]
    if is_child and i == 4:
        hair = "#5c4638"
    if i == 1:
        return f'<g transform="translate(0 {dy})">' + cpath("M10 13q-6-1-7 3t2 5q2 3-1 6 7 0 8-6z", hair) + "</g>"
    if i == 3:
        return f'<g transform="translate(0 {dy})">' + cpath("M8 9q-5 2-3 6-4 3-.5 5-1 4 4 5l6-4 2-10z", hair) + "</g>"
    if i == 5:
        return (
            f'<g transform="translate(0 {dy})">'
            + cpath("M9.6 13.4q-4.8.5-5.3 4.3-.5 3.1 2.1 4.6-1.1 2.9 2.5 3.3 3.1-.7 3.3-5.2z", hair)
            + cpath("M5.6 21.4h3.2l-.3 1.7H5.4z", "#d97b66", line=0.75)
            + "</g>"
        )
    return ""


def adult_head(i, dy=0.0, alert=False, happy=False, is_child=False, blink=False):
    skin, shade, hair, _, _, accent, accent_shadow = CREW_PALETTES[i]
    if is_child and i == 4:
        hair = "#5c4638"
    out = [
        cpath(
            "M8.4 11.5Q8 5.4 15.1 4.7q7-.8 9.4 5.3l-.2 3.9 1.8 2.2q.5 1.2-1.7 1.6l-.4 2.1q-1 3.6-7.1 3.4l-4.8-1.6-2.6-3.9q-3-.3-3.1-3.2-.2-2 2-2z",
            skin,
        ),
        cpath("M9.5 15.5q-.2-2-1.4-1.5m4.2 5.8q2.2 2.5 5.8 2.5", stroke=shade, line=0.9),
    ]
    if happy or is_child or i in (1, 3, 5):
        out.append(ell(14.6, 17.3, 1.5, 0.85, "#e08b7880"))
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
        ]
        if not is_child:
            out.append(cpath("M16.4 19.4q1-2 4.2-1.2l1.3-.4 2 1.8-2.4-.2-1.2.6-1.9-.6z", hair, line=0.65))
    else:
        out += [
            cpath("M7.3 13l-.6-4.1q0-7 8.5-7 8.8.1 9.4 6.1l-4.5 2.1-1.7-.5-4.8 2.7-1.4 5.2-2.6-.5-.3-3.2z", hair),
            cpath("M6.6 9.3q1-5 6.1-6.7l-.3-1.4 5-.2.2 1.6q5.3-.1 7.1 4.7l-.3 2.6-8-.9-9.2 3.2z", accent),
            cpath("M7 9.6l8.6-3.2 8.6.2.2 2-8.1.4-9 2.9z", "#5b6c62", line=0.75),
            cpath("M14.5 6.7l4-.9 1.1 3-4 .9zm5.6-1 3.5.1.6 2.7-3.2.4z", "#b8d0be", line=0.8),
            ell(9.4, 17.6, 0.85, 0.9, "#e89a7e"),
        ]
    if i not in [3, 5]:
        out.append(cpath("M15.2 12.8l2.9-.5m3.4-.6 1.7-.1", stroke=hair, line=0.85))
    if alert:
        out.append(ell(18.8, 19.4, 1.3, 1.0, "#784f40"))
    else:
        out.append(cpath("M16.0 19.1q2.6 2.3 5.2.1" if (happy or is_child) else "M16.2 19.2q2.4 1.8 4.8.2", stroke="#784f40", line=0.9))
    if i == 4:
        out.append(
            cpath(
                "M12 14l2.2-.2m.6-.7 4-.2.3 2.5q-2.8 2-4.2-.2zm4.4 1 1.6-.3m0-1.3 3.2.1.2 1.9q-1.6 1.8-3 .1z",
                "none",
                "#57574e",
                0.8,
            )
        )
    if blink:
        out.append(cpath("M15.9 14.9q1.2.9 2.4 0m3.3-.5q1.1.8 2.1 0", stroke=CREW_INK, line=0.95))
    else:
        if i in (1, 3, 5):
            out.append(cpath("M16.5 14.2l-.9-.4m7.6-.2.8-.4", stroke=CREW_INK, line=0.65))
        ry = 1.32 if alert else 1.16
        out += [ell(17.1, 14.7, 0.79, ry, CREW_INK), ell(22.7, 14.0, 0.63, ry * 0.88, CREW_INK)]
    body = "".join(out)
    return f'<g transform="translate(0 {dy})">{body}</g>' if dy else body


def adult_legs(shirt, shadow, mode="stand"):
    """Modes: stand, walk, squat, leap, run_a, run_b. All ground modes plant soles at y ≈ 51.0."""
    if mode == "walk":
        return "".join([
            cpath("M10 37l6 1-2 6-5 5-3-2 4-6z", shadow),
            cpath("M7 45l4 3-3 3-5-.5q-1-3 2-3z", "#454b45"),
            cpath("M15 37l6-1 2 7 4 4-3 3-6-5z", shirt),
            cpath("M22 48l4-2 2 2 2 1-.2 2-6 .4z", "#51544a"),
        ])
    if mode == "squat":
        return "".join([
            cpath("M9.2 37.8l6.8.7-2.5 4.8-1.3 3.7-4.9-.3 1.5-4.7z", shadow),
            cpath("M7.3 46.2l5.8.5-.6 4.1H6.0q-1.5-1.6 1.3-3.2z", "#494b44"),
            cpath("M15.6 37.5l7.0-.4 1.9 4.9-1.0 4.9h-5.2l-1.5-4.7z", shirt),
            cpath("M17.4 46.7h5.3l1.4 1.7 2 .7.2 1.9h-9z", "#4b4e46"),
        ])
    if mode == "leap":
        # Airborne tuck jump (boots around y=45..46 so resident visibly clears hurdle!)
        return "".join([
            cpath("M9.5 34l6 .5-3 6-4 2-2-2.5 3-6z", shadow),
            cpath("M5.5 40.5l4 2-2.5 3-3.5-1.5z", "#454b45"),
            cpath("M15.5 33.5l6.5-.5 3.5 5-2.5 5-4.5-1 1-4z", shirt),
            cpath("M21 42.5l5 .5 1.5 2.5-5.5 1z", "#51544a"),
        ])
    if mode == "run_a":
        return "".join([
            cpath("M10 36.5l5.5 1-3.5 6.5-4.5 4-2.5-2 4.5-6z", shadow),
            cpath("M4.8 45.2l4 2.5-2.8 3.1-3.8-1.2z", "#454b45"),
            cpath("M15.2 36l6.5-.5 3.5 5.5-1 5.5-4.5-.2-.5-5z", shirt),
            cpath("M21.5 46.5l5.5.3 1.8 2.2-6.5 1.5z", "#51544a"),
        ])
    if mode == "run_b":
        return "".join([
            cpath("M10.5 36.5l6 .5 2.5 6.5-1 4.5-4.5-.2-.8-5z", shadow),
            cpath("M14.5 47.2l5.2.3 1.5 2.5-6.2 1z", "#454b45"),
            cpath("M14.8 36.5l5.8-.5-3 6.5-4.8 4.2-2.5-2.2 4.2-5.5z", shirt),
            cpath("M8.8 45.5l4.2 2.5-2.8 3-4-1.2z", "#51544a"),
        ])
    return "".join([
        cpath("M9.6 36l6.8 1-1.2 8-1.8 4-5-.4 1.2-6z", shadow),
        cpath("M8.4 46l6 .6-.7 4H6.6q-1.6-1.6 1.5-3.2z", "#494b44"),
        cpath("M15.4 36l6.8-.4-.2 7 .1 6h-5.1l-1.1-6z", shirt),
        cpath("M16.8 46.7h5.1l1.3 1.7 2 .7.2 1.9h-8.8z", "#4b4e46"),
    ])


def adult_torso(i, dy=0.0):
    _, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    parts = [
        cpath("M8.5 25l3.2-3.7 6.9-.7 3.4 3.6-.1 7.6 1.4 5.8-2.8 3.1-11-.4-2-2.5 1.7-7.4z", shirt),
        cpath("M9.7 26l3.4-2.6-.6 8.7 1.1 6.8-4.3-.5-.8-1.4 1.2-7.3z", shadow, stroke="none"),
        cpath("M8.8 34.8l13.2-.2.4 2.4-14.2.2z", "#4c463b", line=0.9),
        cpath("M15.8 34.6h3.8v2.8h-3.8z", "#d8be86", line=0.7),
        cpath("M12.1 20.1l.2 3.7 4.4 2.2 2.7-3.5-.7-3z", shade),
        cpath("M11.1 22l5.6 3.1-2.4 2-3.8-3.7zm8.2-.7-2.6 3.8 2.6 1.1 2-3.2z", accent, line=0.9),
    ]
    body = "".join(parts)
    return f'<g transform="translate(0 {dy})">{body}</g>' if dy else body


def child_frame(i, pose):
    """Youthful child frame (32x54, soles anchored at y ≈ 51.0, top of head at y ≈ 14):
    pose 0: curious standing holding wooden glider/sketchpad
    pose 1: fire-evasion protective crouch (hands shielding head, alert eyes)
    pose 2: playful skipping/walking stride
    """
    skin, shade, hair, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    crouch = 2.2 if pose == 1 else 0.0
    out = []

    # Shorter child legs & boots planted at y ≈ 51.0
    if pose == 2:
        out += [
            cpath("M11.2 41.5l4.2.5-1.6 4.5-3.2 3.2-2.2-1.4 2.6-4.5z", shadow),
            cpath("M8.5 47.6l3.4 1.8-2 1.8-3.6-.4q-.8-2 1.6-2.4z", "#474c45"),
            cpath("M15.2 41.2l4.5-.4 1.8 4.8 2.6 2.6-2 2.2-4.6-3.5z", shirt),
            cpath("M20.2 48.6l3.4-1.2 1.8 1.8-.2 1.8-4.8.2z", "#50544a"),
        ]
    elif pose == 1:
        out += [
            cpath("M10.4 42.6l5.0.5-1.5 4.2-3.5-.2.6-3.5z", shadow),
            cpath("M8.8 47.4l4.8.4-.4 3.2H7.6q-1.2-1.4 1.2-2.8z", "#474c45"),
            cpath("M15.4 42.4l5.2-.3.8 4.5-4.4.2-.8-3.5z", shirt),
            cpath("M16.2 47.6h4.6l1.6 1.6.2 1.8h-6.8z", "#50544a"),
        ]
    else:
        out += [
            cpath("M11.0 41.2l4.8.6-.7 5.6-3.8-.2.5-4.5z", shadow),
            cpath("M9.6 47.2l4.8.4-.5 3.4H8.4q-1.2-1.3 1.2-2.8z", "#474c45"),
            cpath("M15.4 41.2l4.8-.3-.2 6.0h-4.2l-.4-4.5z", shirt),
            cpath("M16.0 47.4h4.5l1.6 1.8.2 1.8h-6.6z", "#50544a"),
        ]

    # Far arm
    if pose == 0:
        out += [
            cpath("M18.8 31.2q2.6-.2 3.2 2.2l1.2 4.2-2.8.8-1.6-4.5z", shadow),
            # Tiny wooden toy glider / sketchbook in hand
            rect(20.6, 35.8, 5.2, 4.0, accent, CREW_INK, 0.9, 0.8),
            rpath("M21.8 37.8h2.8", stroke="#fff6dc", line=0.8),
        ]
    elif pose == 1:
        # Shielding far arm raised toward head
        out += [
            cpath("M18.8 32.8l3.6-3.8.8-4.5 2.4.8-.8 5.4-4.0 4.2z", shadow),
            circ(24.0, 24.4, 1.7, skin, CREW_INK, 0.9),
        ]
    else:
        out += [cpath("M18.6 31.0l3.6 2.8 1.5 3.2-2.4 1.2-2.7-4.5z", shadow)]

    # Cozy child jumper + overall straps
    jumper = [
        cpath("M10.2 31.5l2.5-2.8 5.8-.5 2.7 2.8-.2 5.6.9 4.2-2.2 2.0-8.8-.2-1.6-2.0 1.0-5.5z", shirt),
        cpath("M12.2 29.0l.6 11.5m5.2-11.7-.4 11.7", stroke=accent_shadow, line=1.25),
        circ(12.8, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        circ(17.4, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        cpath("M10.2 39.2h10.8", stroke="#5a5345", line=0.9),
    ]
    out.append(f'<g transform="translate(0 {crouch})">' + "".join(jumper) + "</g>")

    # Child scaled head (0.84 scale positioned so neck meets y ≈ 29 + crouch)
    head_y = 11.4 + crouch
    out.append(
        f'<g transform="translate(2.5 {head_y}) scale(0.84)">'
        + adult_back_hair(i, is_child=True)
        + adult_head(i, alert=(pose == 1), happy=(pose != 1), is_child=True)
        + "</g>"
    )

    # Near arm
    if pose == 1:
        out += [
            cpath(f"M10.8 {33.2+crouch}q-3.2-.4-3.6 2.2l1.2-6.2 2.6-.6.8 4.6z", shirt),
            circ(9.2, 27.6 + crouch, 1.8, skin, CREW_INK, 0.9),
        ]
    elif pose == 2:
        out += [
            cpath("M10.8 31.5q-2.8-.2-3.5 2.4l-1.2 3.8 2.5 1.0 2.8-4.5z", shirt),
            circ(6.8, 38.2, 1.6, skin, CREW_INK, 0.9),
        ]
    else:
        out += [
            cpath("M10.8 31.5q-2.8-.4-3.3 2.2l-.4 4.2 2.8.8 1.5-4.6z", shirt),
            circ(8.4, 38.6, 1.6, skin, CREW_INK, 0.9),
        ]
    return "".join(out)


def pair_frame(i, pose):
    """Warm resident pairing poses in Quarters (0 wave, 1 warm heart-clasp, 2 leaning nod)."""
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = 0.5 if pose == 2 else 0.0
    out = [
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "stand"),
    ]
    if pose == 0:
        out += [
            cpath("M19 23.2l4.2-2.8 2.4-4.2 2.5 1.2-2.8 5.4-4.5 3.2z", shadow),
            circ(27.2, 16.8, 2.0, skin, CREW_INK, 0.95),
        ]
    else:
        out += [cpath("M19 23.5q3 0 3.8 2.8l.8 5.6-3.4.8-1.6-5.4z", shadow)]
    out.append(adult_torso(i, dy))
    out.append(adult_head(i, dy, happy=True))
    if pose == 1:
        out += [
            cpath("M10.2 25.0q-3.2-.2-3.4 2.8l1.2 4.8 6.4-1.6-.8-2.8-3.4.8.8-2.8z", shirt),
            circ(15.6, 30.2, 2.1, skin, CREW_INK, 0.95),
            rpath("M24.5 19.5l-1.8-1.8q-1-1.2.3-2 1-.6 1.5.6.5-1.2 1.5-.6 1.3.8.3 2z", "#e37266", CREW_INK, 0.65),
        ]
    elif pose == 2:
        out += [
            cpath("M10.4 25.4q-3.2-.3-3.6 2.6l.4 5.0 4.8 1.2 1.8-2.4-3.4-.8.6-3.8z", shirt),
            circ(13.2, 33.4, 1.9, skin, CREW_INK, 0.95),
        ]
    else:
        out += [
            cpath("M10.4 24.9q-3.5-.6-4.2 2.5l-.5 5.2 3.8.8 1.8-6.2z", shirt),
            circ(7.8, 33.8, 1.8, skin, CREW_INK, 0.95),
            cpath("M6.2 31.2l3.8.6", stroke=accent, line=1.2),
        ]
    return "".join(out)


def preg_frame(i, pose):
    """Maternity silhouette:
    pose 0: dignified standing / working maternity
    pose 1: fire-evasion protective shield stance (stepping safe, cradling belly + shielding heat)
    pose 2: gentle maternity walk
    """
    skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = 0.8 if pose == 1 else 0.0
    out = [
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "walk" if pose == 2 else ("squat" if pose == 1 else "stand")),
    ]
    # Far arm: raised shield in fire-evasion pose 1, gentle balance otherwise
    if pose == 1:
        out += [
            cpath("M19.2 24.2l4.2-3.5 1.6-4.8 2.6.9-1.8 5.8-4.5 4.0z", shadow),
            circ(26.4, 16.4, 2.0, skin, CREW_INK, 0.95),
        ]
    else:
        out += [cpath("M19.2 23.6q3.0.2 3.8 3.0l.8 5.8-3.4.8-1.6-5.8z", shadow)]

    # Maternity tunic with warm empire-waist sash & rounded front silhouette
    tunic = [
        cpath(
            "M8.5 25l3.2-3.7 6.9-.7 3.6 3.6q3.6 4.6 2.8 10.2l-.9 4.4-13.2-.3-2.2-2.5 1.4-7.6z",
            shirt,
        ),
        cpath("M9.6 26l3.2-2.4-.5 8.8.8 5.8-4.0-.4-.8-1.4 1.3-7.0z", shadow, stroke="none"),
        cpath("M9.4 29.8q7.2-1.0 13.6.8", stroke=accent, line=1.5),
        cpath("M12.1 20.1l.2 3.7 4.4 2.2 2.7-3.5-.7-3z", shade),
        cpath("M11.1 22l5.6 3.1-2.4 2-3.8-3.7zm8.2-.7-2.6 3.8 2.6 1.1 2-3.2z", accent, line=0.9),
    ]
    out.append(f'<g transform="translate(0 {dy})">' + "".join(tunic) + "</g>")
    out.append(adult_head(i, dy, alert=(pose == 1), happy=(pose == 0)))

    # Near arm cradling rounded belly / supporting back
    out += [
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.4 6.8 2.0 1.4-2.4-5.2-1.6.6-4.2z", shirt),
        circ(16.6, 34.4 + dy, 2.0, skin, CREW_INK, 0.95),
    ]
    return "".join(out)


def stat_train_frame(i, stat, pose):
    """Specialty training frames (P, A, I, E, C, L), 3 poses each, soles anchored at y ≈ 51.0."""
    skin, _, _, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]

    if stat == "P":
        # Optical brass spyglass & telemetry slate
        dy = 0.4 if pose == 1 else 0.0
        out = [adult_back_hair(i, dy), adult_legs(shirt, shadow, "stand"), adult_torso(i, dy), adult_head(i, dy)]
        if pose == 1:
            # Spyglass raised to eye
            out += [
                cpath("M10.4 25.0l3.8-4.8 4.2-3.2 1.8 2.2-4.5 3.8-2.8 4.2z", shirt),
                rect(19.5, 13.6, 9.5, 3.0, "#d8aa5e", CREW_INK, 0.95, 0.8),
                circ(29.2, 15.1, 1.8, "#9be8db", CREW_INK, 0.8),
            ]
        elif pose == 2:
            # Logging onto range slate
            out += [
                cpath("M19.2 24.0l4.8 3.2 2.2 1.2-1.6 2.6-5.4-3.4z", shadow),
                rect(21.2, 24.5, 6.5, 7.5, "#dfd3b2", CREW_INK, 0.9, 0.8),
                cpath("M10.2 25.2q-3.2-.2-3.4 2.8l1.2 4.6 6.8-1.8-.8-2.6-3.6 1.0z", shirt),
            ]
        else:
            out += [
                cpath("M10.2 25.0q-3.4-.3-3.6 2.7l.6 5.0 5.6 1.0 1.4-2.5-3.8-.8.6-3.6z", shirt),
                rect(15.2, 29.5, 8.2, 2.8, "#d8aa5e", CREW_INK, 0.9, 0.8),
            ]
        return "".join(out)

    if stat == "A":
        # Agility crouch, airborne tuck leap, reflex lunge
        mode = "leap" if pose == 1 else ("squat" if pose == 0 else "run_a")
        dy = -3.0 if pose == 1 else (1.8 if pose == 0 else 0.6)
        out = [
            adult_back_hair(i, dy),
            adult_legs(shirt, shadow, mode),
            cpath(f"M19 {23.5+dy}l5.5-3.2 2.5 2.0-5.2 4.2z", shadow),
            adult_torso(i, dy),
            adult_head(i, dy, happy=(pose == 1)),
            cpath(f"M10.2 {24.8+dy}l-4.5 2.8-1.2 3.8 2.8 1.2 3.5-4.8z", shirt),
            circ(5.6, 32.4 + dy, 1.8, skin, CREW_INK, 0.9),
        ]
        return "".join(out)

    if stat == "I":
        # Blueprint scroll, diagnostic probe, glowing eureka module
        dy = 0.5 if pose == 1 else 0.0
        out = [adult_back_hair(i, dy), adult_legs(shirt, shadow, "stand"), adult_torso(i, dy), adult_head(i, dy, happy=(pose == 2))]
        if pose == 0:
            out += [
                cpath("M10.2 25.2q-3.2-.2-3.4 2.8l1.0 4.6 5.4.8 1.2-2.4-3.8-.6z", shirt),
                rpath("M15.0 26.5l8.5-1.5 1.2 7.2-8.5 1.5z", "#386888", CREW_INK, 0.95),
                rpath("M16.8 28.5h5m-4.5 2.5h4", stroke="#aee8ff", line=0.8),
            ]
        elif pose == 1:
            out += [
                cpath("M10.2 25.5q-3.2 0-3.2 2.8l1.4 4.8 6.4-1.2-.6-2.5-3.8.6z", shirt),
                rect(18.0, 27.5, 6.2, 5.0, "#243b3e", CREW_INK, 0.9, 0.8),
                circ(21.1, 30.0, 1.5, "#92f2dc"),
                rpath("M15.2 30.8l4.2-1.2", stroke="#eab965", line=1.2),
            ]
        else:
            out += [
                cpath("M19.0 23.2l4.4-5.2 1.2-4.8 2.6.6-1.4 5.8-4.2 5.4z", shadow),
                circ(26.2, 11.2, 3.0, "#9eeff0", CREW_INK, 0.95),
                rect(25.0, 14.0, 2.4, 2.0, "#d8aa5e", CREW_INK, 0.8),
                cpath("M10.4 25.0q-3.4-.4-3.8 2.6l-.2 4.8 3.4.8 1.4-5.6z", shirt),
            ]
        return "".join(out)

    if stat == "E":
        # Cardio jog & full runner strides
        mode = "run_a" if pose == 1 else ("run_b" if pose == 2 else "stand")
        dy = -0.8 if pose in (1, 2) else 0.4
        out = [
            adult_back_hair(i, dy),
            adult_legs(shirt, shadow, mode),
            cpath(
                f"M18.8 {23.8+dy}l{'5.2 2.8 2.0-2.4-4.2-3.6' if pose == 1 else ('-2.0 5.2 3.2 1.2 2.2-4.8' if pose == 2 else '3.6 3.6-2.2 2.0-2.6-3.2')}z",
                shadow,
            ),
            adult_torso(i, dy),
            adult_head(i, dy),
            # Athletic headband accent on capless hairstyles
            cpath(f"M8.5 {11.2+dy}q7.5-2.0 15.2-.2", stroke="#e28d55", line=1.4) if i in (1, 3) else "",
            cpath(
                f"M10.2 {24.8+dy}q-3.2 0-3.4 2.8l{'.8 4.4 5.8-2.2-1.2-2.4-3.0 1.2' if pose != 2 else '4.6 3.4 2.0-2.2-3.8-2.6'}z",
                shirt,
            ),
        ]
        return "".join(out)

    if stat == "C":
        # Broadcast poise, ribbon mic speech, charismatic open gesture
        dy = 0.0 if pose != 2 else 0.5
        out = [adult_back_hair(i, dy), adult_legs(shirt, shadow, "stand")]
        if pose == 2:
            out.append(cpath("M19.0 23.4l5.6-3.4 2.8-1.4 1.2 2.4-4.2 2.6-4.0 2.6z", shadow))
        else:
            out.append(cpath("M19.0 23.6l4.2 2.4 1.8 2.8-2.6 1.4-3.4-4.0z", shadow))
        out += [adult_torso(i, dy), adult_head(i, dy, happy=True)]
        if pose == 1:
            out += [
                cpath("M10.2 25.0q-3.0-.2-3.2 2.6l1.4 4.4 6.8-2.4-1.0-2.4-4.0 1.4z", shirt),
                rpath("M20.8 27.5v-5.5", stroke="#dfb269", line=1.5),
                rect(19.3, 18.2, 3.2, 4.6, "#d9e0d8", CREW_INK, 0.9, 1.4),
            ]
        elif pose == 2:
            out += [
                cpath("M10.0 24.8l-5.2-1.8-2.4 2.2 4.6 3.2 3.2-1.2z", shirt),
                circ(2.8, 24.2, 1.8, skin, CREW_INK, 0.9),
            ]
        else:
            out += [
                cpath("M10.2 25.0q-3.2-.2-3.4 2.6l.8 4.6 5.2.8 1.0-2.4-3.6-.6z", shirt),
                rect(14.8, 28.4, 5.6, 4.2, "#f2e7c9", CREW_INK, 0.85, 0.6),
            ]
        return "".join(out)

    # stat == "L": Lucky token ready, high toss, triumphant catch
    dy = -0.6 if pose == 1 else 0.0
    out = [adult_back_hair(i, dy), adult_legs(shirt, shadow, "stand")]
    if pose in (1, 2):
        out.append(cpath(f"M19.0 {23.5+dy}l4.6-4.8 1.6-4.2 2.5.9-1.8 5.2-4.5 4.8z", shadow))
    else:
        out.append(cpath("M19.0 23.8l3.6 3.2-2.2 2.2-2.4-3.2z", shadow))
    out += [adult_torso(i, dy), adult_head(i, dy, happy=True)]
    if pose == 1:
        # High tossed golden star + tumbling die above hand
        out += [
            cpath("M10.2 24.6q-3.2-.2-3.4 2.6l.6 4.6 3.4.8 1.2-5.4z", shirt),
            rpath("M26.5 4.2l1.2 2.4 2.4 1.2-2.4 1.2-1.2 2.4-1.2-2.4-2.4-1.2 2.4-1.2z", "#f4c65d", CREW_INK, 0.75),
            rect(21.2, 8.8, 3.6, 3.6, "#f7f0dc", CREW_INK, 0.8, 0.6),
        ]
    elif pose == 2:
        out += [
            cpath("M10.0 24.4l-3.8-4.2-.8-4.2 2.6-.4.8 3.6 2.8 3.2z", shirt),
            circ(26.5, 14.5, 2.5, "#f4c65d", CREW_INK, 0.85),
        ]
    else:
        out += [
            cpath("M10.2 25.0q-3.2-.2-3.4 2.6l.8 4.6 5.6.8 1.2-2.4-3.8-.6z", shirt),
            rect(16.2, 28.6, 4.0, 4.0, "#f7f0dc", CREW_INK, 0.85, 0.7),
            circ(18.2, 30.6, 0.65, CREW_INK),
            circ(22.2, 29.6, 2.2, "#f4c65d", CREW_INK, 0.8),
        ]
    return "".join(out)


V03_ROWS = ["child", "pair", "preg", "P", "A", "I", "E", "C", "L"]


def generate_character_atlases():
    for i in range(len(CREW_PALETTES)):
        # 1) Standalone 32x54 child portrait for DOM roster & profile
        child_svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="54" viewBox="0 0 32 54">'
            f"{child_frame(i, 0)}</svg>\n"
        )
        (OUT / f"person-{i}-child.svg").write_text(child_svg, encoding="utf-8")

        # 2) Multi-row 96x486 atlas (3 cols x 9 rows of 32x54 frames)
        cells = []
        for row_idx, key in enumerate(V03_ROWS):
            y = row_idx * 54
            for pose in range(3):
                x = pose * 32
                if key == "child":
                    art = child_frame(i, pose)
                elif key == "pair":
                    art = pair_frame(i, pose)
                elif key == "preg":
                    art = preg_frame(i, pose)
                else:
                    art = stat_train_frame(i, key, pose)
                cells.append(f'<g transform="translate({x} {y})">{art}</g>')
        atlas_svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="486" viewBox="0 0 96 486">\n'
            + "\n".join(cells)
            + "\n</svg>\n"
        )
        (OUT / f"person-{i}-v03.svg").write_text(atlas_svg, encoding="utf-8")


if __name__ == "__main__":
    perception_room()
    agility_room()
    intelligence_room()
    endurance_room()
    charisma_room()
    luck_room()
    generate_character_atlases()

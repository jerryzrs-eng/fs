"""Original quartermaster stores, enamel inventory cards and held props."""
from strength_room import OUT, ROOM_INK as INK, circ, fixtures, lighting, rect, room_frame, rpath, trim_frame

BRASS = "#d6ad71"
CREAM = "#f2dba6"
TEAL = "#9edbc9"


def group(transform, *pieces):
    return f'<g transform="{transform}">' + "".join(pieces) + "</g>"


def svg(name, w, h, *pieces):
    body = "\n".join(pieces)
    (OUT / f"{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n{body}\n</svg>\n',
        encoding="utf-8",
    )


# One grip at (22,23) for all three drawings: the same issued prop appears on
# the pegboard, the resident's hand and the inventory card.
def signal_pistol():
    return "".join([
        rpath("M17 11l7-4 9 1 3 3 12-1 5 3-1 8-18 1-5-2-2 8-5 2-5-4 3-8-4-1z", "#b37150", INK, 2),
        rpath("M20 20l5 1-2 6-4-2z", "#655547", INK, 1),
        rpath("M29 8l17-1 5 3-1 9-20 1-3-4z", "#d79961", INK, 1.7),
        rpath("M31 9l15-1-1 3-14 2z", "#f3c987"),
        rpath("M44 7l6-1 4 4-1 10-6 1-3-3z", "#87978c", INK, 1.6),
        rpath("M47 8l3-1 2 3-1 5", stroke="#d8debf", line=1.3),
        circ(24.4, 15, 4.4, "#6e7969", INK, 1.3), circ(24.4, 15, 2.1, "#edca80", INK, .8),
        rpath("M32 15l6-.6m-6 3 4-.4", stroke="#945a3d", line=1.2),
    ])


def arc_carbine():
    return "".join([
        rpath("M2 12l9-2 7 4 7-4 15-1 3 3 13-1 6 3-1 6-17 2-8-1-9 1-3 7-6-1-2-3 3-7-8-1-6 5-3-2z", "#547c77", INK, 1.9),
        rpath("M4 13l6-1 7 4-6-1-5 4z", "#ba8c60", INK, 1),
        rpath("M20 21l5 1-2 5-4-1z", "#847058", INK, 1),
        rpath("M27 8l10-2 9 3-1 11-20 1-2-5z", "#506962", INK, 1.5),
        rect(28, 10, 15, 8, "#304e4a", INK, 1, 2),
        *[rpath(f"M{x} 11l2-.5-1 6-2 .4z", TEAL, "#608f7f", .8) for x in (30, 34, 38)],
        rpath("M47 12l10-1 3 2-1 3-13 1z", "#a6bcb1", INK, 1.2),
        rpath("M53 10l3 1-1 8-3 1z", BRASS, INK, 1),
        rpath("M16 14l5-3 2 2-4 3z", BRASS, INK, 1),
    ])


def beacon_caster():
    return "".join([
        rpath("M2 13l8-6 7 2 6 4 8-4 12 2 8-5 10 2-6 4-9 3 12 1 5 4-13 2-9-3-9 3-5-1-3 8-6-.5-2-4 3-6-6-1-9 4-3-2z", "#aa8a60", INK, 1.9),
        rpath("M4 14l7-5 5 1-3 4-6 4z", "#665968", INK, 1.1),
        rpath("M16 11l8 3-2 5-8-3z", "#b99971", INK, 1),
        rpath("M29 8l7-5 7 6-1 11-9 4-8-7z", "#655e73", INK, 1.5),
        rpath("M28 13l7-8 6 5-1 7-6 4-6-4z", "#b5cfbe", "#595969", 1.15),
        rpath("M30 13l6-6-.7 6-2 6z", "#f5e3aa"),
        rpath("M44 12l8-5 7 1-7 3m-9 6 10 .7 7 2", stroke="#f2cf8f", line=1.4),
        rpath("M21 22l3 .3-2 4-3-.6z", "#75675c", INK, .85), circ(14, 13, 1.4, CREAM, INK, .6),
    ])


def survey_coat():
    return "".join([
        rpath("M23 9l8-3 9 3 7 4 6 20-7 5-5-11 3 21-11 4-15-2 3-23-5 12-7-4 6-20z", "#7f9980", INK, 2),
        rpath("M24 10l6 4 10-5-4-3-7 1z", "#c6bf93", INK, 1.2),
        rpath("M23 10l6 4-4 7-6-6zm8 4 9-5 4 5-7 6z", "#a8b196", INK, 1.3),
        rpath("M29 15l.5 32m-9-3 9 2 13-3", stroke="#425f57", line=1.5),
        rpath("M18 13l-4 20-3 1m31-21 6 20", stroke="#b8c2a4", line=1.3),
        rpath("M20 30l8 1-1 7-8 .4zm12 0 9-2 1 8-9 2z", "#526f5d", INK, 1.1),
        rpath("M19.5 30l8.5 1-4 3-4-.5zm12-.5 9.6-2-4 4.5-5 .8z", "#bdad84", INK, .9),
        rpath("M34 23l3-5 4 3-2 4-5 1z", "#e7c483", INK, .9),
        rpath("M35 23l2-2 1 1 1-1", stroke="#476b62", line=.9),
        circ(30, 25, .8, BRASS), circ(30, 34, .8, BRASS),
    ])


def valley_mantle():
    return "".join([
        rpath("M23 11l8-6 8 3 4 6 10 8 5 18-10-1 2 9-12-4-5 9-9-9-12 4 3-11-9 1 7-19z", "#595e70", INK, 2),
        rpath("M24 11q1-8 9-8l6 3 3 8-6 4-11-1-4-3z", "#a6b3af", INK, 1.5),
        rpath("M25 12q6-8 13-2l1 3-6 3-7-1z", "#3b4e56", INK, 1.2),
        rpath("M15 19l9-6 8 5-6 5-7-2-8 7zm18-.8 8-5 10 8 5 11-10-6-5 1z", "#7e978f", INK, 1.35),
        rpath("M13 23l6-6 7 3 5-2m4 .5 6-3.5 9 7", stroke=CREAM, line=1.4),
        rpath("M33 20l-1 16 2 14m7-25 5 17m-23-19-7 19", stroke="#414f5c", line=1.55),
        rpath("M12 41l7-6 4 2 5-7 4 3m5 6 3-5 5 3 4-1", stroke="#c6ac84", line=1.15),
        rpath("M27 19l5-4 5 4-5 4z", BRASS, INK, 1.3), circ(32, 19, 1.5, TEAL, INK, .7),
    ])


WEAPONS = {"signalPistol": signal_pistol, "arcCarbine": arc_carbine, "beaconCaster": beacon_caster}


def inventory_card(kind, drawing, accent, is_weapon):
    svg(kind, 64, 64, rect(3, 3, 58, 58, "#d5c6a6", "#6f6857", 2, 11),
        rect(6, 6, 52, 52, "#e8dcc0", "#f8ebcc", 1, 8),
        rpath("M9 44l10-9 7 3 12-12 4 4 10-9", stroke="#d7c9ab", line=.9),
        rpath("M11 51h8m26-37h8m-4-4v8", stroke="#c8b997", line=.85),
        group("translate(0 16) rotate(-12 32 16)" if is_weapon else "translate(1 4)", drawing),
        rpath("M17 56h29", stroke=accent, line=1.6))


# 48x54 overlay cells add eight transparent pixels on either side of the
# 32x54 body. Both use a bottom-center origin, even when flipped or in a cab.
IDLE_HAND = [(7, 36, 14), (9.2, 32.6, 2), (7, 36.5, 16), (14.6, 29.6, -5)]
WALK_HAND = [(3.4, 36.5, 27), (8.2, 32.3, 13), (17.8, 33.4, -5), (10.8, 32.1, 4)]


def carried_sheet(kind, drawing):
    out = [f'<defs><g id="prop">{drawing}</g></defs>']
    scale = .46 if kind == "signalPistol" else .43
    for row, positions in enumerate([IDLE_HAND, WALK_HAND, [(6, 32, 91)] * 4]):
        for col, (x, y, angle) in enumerate(positions):
            art = group(f"translate({x+8} {y}) rotate({angle}) scale({scale}) translate(-22 -23)",
                        '<use href="#prop" xlink:href="#prop"/>')
            if row != 2:
                art += rpath(f"M{x+6.7} {y-.8}q2.1-.8 3.3 1l-.5 1.5q-1.8.8-3-.6z", "#bda078", INK, .65)
            out.append(group(f"translate({col*48} {row*54})", art))
    svg(kind + "-carried", 192, 162, *out)


def crate(x, y, width, color):
    return group(f"translate({x} {y})",
        rpath(f"M0 3l4-3h{width-4}v15l-3 3H0z", color, INK, 1.2),
        rpath(f"M1 3h{width-5}l4-3m-4 3v14", stroke="#5a5346", line=1),
        rect(3, 5, 2, 10, "#cab58a"), rect(width-9, 5, 2, 10, "#cab58a"),
        rect(8, 7, 7, 4, "#ded1ad", "#646552", .7, .5),
        rpath("M10 9h4", stroke="#7b7863", line=.65))


def storage_room():
    palette = ("#849987", "#647767", "#52665c", "#877b65", "#69796c", "#b9c4a9", "#ca9b68")
    out = [room_frame(240, palette),
           fixtures(52, 9, 35, "#617267", "#ffe1a4"), fixtures(150, 9, 37, "#617267", "#ffe1a4")]
    # Stowage bins, a quartermaster's ledger, an equipment pegboard and a clothing rail.
    out += [rect(19, 28, 60, 54, "#465c53", INK, 1.4, 1), rect(23, 31, 52, 48, "#657668"),
            crate(24, 37, 24, "#a58d66"), crate(49, 37, 24, "#ae9470"),
            crate(24, 62, 32, "#9b8262"), crate(57, 62, 16, "#98a28a"),
            rect(18, 56, 62, 3, "#b2b49b", INK, 1), rect(19, 80, 61, 3, "#8b9986", INK, 1)]
    for x in (22, 75):
        out.append(rpath(f"M{x} 29v52", stroke="#9aa58f", line=1.8))
    out += [rect(83, 24, 79, 48, "#495e59", INK, 1.5, 2),
            rect(86, 27, 73, 42, "#76877a", "#afba9f", 1, 1)]
    for y in (31, 40, 49, 58, 66):
        for x in range(89, 159, 8):
            out.append(circ(x, y, .65, "#586c60"))
    out += [group("translate(87 27) scale(.59)", arc_carbine()),
            group("translate(122 31) scale(.54)", signal_pistol()),
            group("translate(92 47) scale(.61)", beacon_caster()),
            rect(139, 55, 14, 9, "#d9c9a1", "#677562", .8, 1),
            rpath("M142 58h8m-8 3h5", stroke="#787b67", line=.8),
            rect(82, 76, 82, 5, "#b39d76", INK, 1.3, 1),
            rect(85, 81, 4, 10, "#75816d", INK, 1), rect(157, 81, 4, 10, "#75816d", INK, 1),
            rpath("M106 74l6-4 9 1 6-.7 5 4-10 .6-5 .8z", "#e7dbb7", INK, 1),
            rpath("M120 72l-2 3m6-2h3", stroke="#92896b", line=.7),
            rect(168, 25, 51, 59, "#4d605a", INK, 1.4, 1), rect(172, 28, 43, 38, "#6c7c70", "#99a18b", 1),
            rpath("M172 31h42", stroke="#c4ad83", line=2),
            rpath("M183 31v4l-6 3h13l-6-3m19-4v4l-6 3h13l-6-3", stroke=INK, line=1),
            group("translate(170 32) scale(.43)", survey_coat()),
            group("translate(188 32) scale(.43)", valley_mantle()),
            crate(170, 64, 24, "#aa916a"), crate(195, 64, 21, "#91a08f"),
            lighting(240, "#ffdfaa"), trim_frame(240, palette)]
    svg("storageRoom", 240, 116, *out)


if __name__ == "__main__":
    for name, draw in WEAPONS.items():
        accent = {"signalPistol": "#8c9b80", "arcCarbine": "#5e9690", "beaconCaster": "#bd9852"}[name]
        inventory_card(name, draw(), accent, True)
        carried_sheet(name, draw())
    inventory_card("surveyCoat", survey_coat(), "#5e9690", False)
    inventory_card("valleyMantle", valley_mantle(), "#bd9852", False)
    storage_room()

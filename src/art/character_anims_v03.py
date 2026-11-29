"""Original 4-column x 21-row (128x1134 viewBox, 32x54 per cell) Phaser spritesheets:
public/assets/art/person-{0..5}-anim.svg

Rows (ANIM_ROWS):
  0  idle       : 0 neutral, 1 deep breathe-in & head lift, 2 warm blink & settle, 3 lookout shift & wrist check
  1  walk       : 0 stride A (right fwd), 1 pass A, 2 stride B (left fwd), 3 pass B
  2  work       : 0 power/engineering ready, 1 raise spanner/pad, 2 active torque + arc spark, 3 gauge check nod
  3  pair       : 0 warm wave, 1 lively chat, 2 happy blink & heart, 3 clasp nod
  4  train-S    : 0 rack ready, 1 deep power squat, 2 clean drive, 3 overhead barbell press
  5  train-P    : 0 spyglass ready, 1 lean & raise, 2 focus wink + lens glint, 3 log range slate
  6  train-A    : 0 sprint crouch, 1 launch drive, 2 high airborne tuck vault, 3 reflex lunge
  7  train-I    : 0 study blueprint, 1 lean logic probe, 2 circuit pulse surprise, 3 eureka module overhead
  8  train-E    : 0 cardio stride A, 1 high-knee drive A, 2 cardio stride B, 3 high-knee drive B
  9  train-C    : 0 cue poise, 1 ribbon mic speech, 2 wide broadcast wave, 3 charismatic bow/nod
  10 train-L    : 0 shake die & coin, 1 upward flick, 2 high apex star spin, 3 triumphant catch
  11 preg-idle  : 0 cradle belly, 1 deep gentle inhale, 2 peaceful blink, 3 supportive waist shift
  12 preg-walk  : 0 gentle step A, 1 pass A, 2 opposite step B, 3 pass B
  13 preg-work  : 0 maternity pad ready, 1 raise & check dial, 2 active stylus log, 3 warm nod
  14 child-idle : 0 curious stand with glider, 1 happy toe bounce, 2 cute blink & tilt, 3 high playful wave
  15 child-walk : 0 bouncy step A, 1 pass A, 2 opposite step B, 3 pass B
  16 evade      : 0 child evade A, 1 child evade B, 2 preg evade A, 3 preg evade B
  17 work-diner : 0 prep skillet, 1 ladle stir A + steam, 2 pan toss / stir B + steam, 3 serve warm tray
  18 work-water : 0 grip pipe valve, 1 turn valve wheel, 2 inspect cyan sample cylinder, 3 log purity
  19 guard      : 0 sentry stance, 1 hand-visor horizon scan, 2 radio / scanner check, 3 vigilant nod
  20 firefight  : 0 brace extinguisher, 1 aim nozzle + burst A, 2 wide sweep + heavy foam B, 3 low sweep + foam C

All ground-contact poses keep boot soles anchored at y ≈ 51.0 matching person-{0..5}-poses.svg.
Gender pairing: male = 0, 2, 4; female = 1, 3, 5.
"""
from population_v03 import (
    CREW_INK,
    CREW_PALETTES,
    OUT,
    adult_back_hair,
    adult_head,
    adult_legs,
    adult_torso,
    circ,
    cpath,
    ell,
    rect,
    rpath,
    stat_train_frame,
)
from strength_room import training_frame

ANIM_ROWS = [
    "idle",
    "walk",
    "work",
    "pair",
    "train-S",
    "train-P",
    "train-A",
    "train-I",
    "train-E",
    "train-C",
    "train-L",
    "preg-idle",
    "preg-walk",
    "preg-work",
    "child-idle",
    "child-walk",
    "evade",
    "work-diner",
    "work-water",
    "guard",
    "firefight",
]


def walk_legs_4(shirt, shadow, step):
    """True 4-phase alternating walk legs (soles at y ≈ 51.0 on contact, clear knee lift on pass)."""
    if step == 0:
        # Right leg forward, left leg back
        return "".join([
            cpath("M10 37l6 1-2 6-5 5-3-2 4-6z", shadow),
            cpath("M7 45l4 3-3 3-5-.5q-1-3 2-3z", "#454b45"),
            cpath("M15 37l6-1 2 7 4 4-3 3-6-5z", shirt),
            cpath("M22 48l4-2 2 2 2 1-.2 2-6 .4z", "#51544a"),
        ])
    if step == 1:
        # Passing A: back leg swinging forward with lifted knee, front leg planted vertical
        return "".join([
            cpath("M13.5 36.2l6.2-.2-.4 7.2-.2 5.6h-5.0l-.6-5.8z", shirt),
            cpath("M14.2 46.8h5.2l1.3 1.7 1.8.6.2 1.9h-8.6z", "#4b4e46"),
            cpath("M11.2 36.2l5.6.6 2.2 4.8-2.8 4.0-3.5-1.4 1.2-3.6z", shadow),
            cpath("M12.2 43.6l4.6 1.6-.8 2.8-4.5-1.2z", "#454b45"),
        ])
    if step == 2:
        # Opposite contact B: back (far) leg forward, near leg trailing back
        return "".join([
            cpath("M14.8 36.8l6.2-.6 2.2 6.8 3.6 4.0-2.8 3.0-6.0-5.0z", shadow),
            cpath("M21.6 48.0l4.0-1.8 2.0 1.8 1.8 1.0-.2 2.0-5.8.3z", "#454b45"),
            cpath("M10.4 36.8l6.0.8-2.2 6.2-4.8 4.8-2.8-2.0 3.8-5.8z", shirt),
            cpath("M6.8 45.2l4.0 2.8-2.8 3.0-4.6-.5q-1.0-2.8 1.8-2.8z", "#51544a"),
        ])
    # Passing B: near leg swinging forward with lifted knee, far leg vertical support
    return "".join([
        cpath("M12.0 36.2l6.0.4-.6 7.4-.2 5.4h-4.8l-.6-5.6z", shadow),
        cpath("M12.2 46.8h5.2l1.2 1.7 1.8.6.2 1.9h-8.5z", "#454b45"),
        cpath("M14.2 36.0l6.0-.4 2.4 4.8-2.4 4.2-3.6-1.2 1.0-3.8z", shirt),
        cpath("M15.6 43.8l4.8 1.4-.7 2.8-4.6-1.0z", "#51544a"),
    ])


def toolbelt_or_strap(i, dy=0.0):
    _, _, _, _, _, _, accent_shadow = CREW_PALETTES[i]
    if i in (0, 2, 4):
        part = cpath("M9 34.6h3.2l.3 4.4-3.7.2z", accent_shadow, line=0.8)
    else:
        part = cpath("M10.7 23l2.2 13.4 2.2-.1-2.2-12z", accent_shadow, line=0.7)
    return f'<g transform="translate(0 {dy})">{part}</g>' if dy else part


def tilted_head(i, dy=0.0, tilt=0.0, dx=0.0, happy=False, alert=False, blink=False):
    art = adult_back_hair(i, 0.0) + adult_head(i, 0.0, alert=alert, happy=happy, blink=blink)
    if tilt or dx or dy:
        return f'<g transform="translate({dx} {dy}) rotate({tilt} 16 18)">{art}</g>'
    return art


def adult_idle_frame(i, step):
    """4-frame clearly readable breathing, warm blink, subtle body sway & wrist/lookout shift."""
    skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    # Pronounced multi-pixel breathing & weight shift while boots stay planted at y=51
    dy = -1.15 if step == 1 else (0.45 if step == 2 else (-0.35 if step == 3 else 0.0))
    dx = 0.75 if step == 3 else (-0.25 if step == 1 else 0.0)
    tilt = -3.2 if step == 1 else (2.8 if step == 2 else (-4.0 if step == 3 else 0.0))
    blink = step == 2

    out = [adult_legs(shirt, shadow, "stand")]
    # Far arm sway / balance
    if step == 3:
        out += [
            cpath("M19.4 23.0l3.8 1.8 2.0 5.4-3.4 1.2-2.4-5.2z", shadow),
            circ(24.0, 30.8, 1.65, shade, CREW_INK, 0.85),
        ]
    elif step == 1:
        out += [
            cpath("M18.8 22.0q3.2.2 4.2 3.0l.8 6.4-3.6 1.0-1.8-5.8z", shadow),
            cpath("M21.0 31.2l3.0-.6.6 3.2-1.2 2.2-1.8-.4-.8-1.2z", shade),
        ]
    else:
        out += [
            cpath(f"M19.0 {23.0+dy}q3 0 4 3l1 7-4 1-2-6z", shadow),
            cpath(f"M21.2 {32.3+dy}l3-.7.7 3.4-1 2-.6 1.2-1.7-.5-.8-1.2z", shade),
        ]

    torso = adult_torso(i, 0.0) + toolbelt_or_strap(i, 0.0)
    out.append(f'<g transform="translate({dx} {dy})">{torso}</g>')

    # Near arm: relaxed at side (0, 2), lifted chest-breath (1), checking wrist/belt (3)
    if step == 1:
        out += [
            cpath("M10.2 23.8q-3.6-.6-4.2 2.5l.4 5.0 4.6 1.0 1.2-6.2z", shirt),
            circ(9.2, 32.6, 1.8, skin, CREW_INK, 0.95),
            cpath("M6.6 29.8l4.2.7", stroke=accent, line=1.35),
        ]
    elif step == 3:
        # Forearm raised slightly to check wrist / strap
        out += [
            cpath("M10.8 24.4q-3.2-.2-3.4 2.6l1.4 4.4 5.4-1.2-.8-2.5-3.0.7.6-2.8z", shirt),
            circ(14.6, 29.6, 1.85, skin, CREW_INK, 0.95),
            cpath("M12.0 30.6l1.8-2.0", stroke=accent, line=1.3),
        ]
    else:
        out += [
            cpath(f"M10.6 {24.9+dy}q-3.8-1-4.6 2.4l-.7 5.5 4.4.9 2-7z", shirt),
            cpath(
                f"M5.7 {32.5+dy}l4 .6-.5 3.9.4 1.5-.9 1.4-1.1-.1q-1.2.8-2.4-.7l-.3-2.4z",
                skin,
                line=1.0,
            ),
            cpath(f"M5.7 {31.0+dy}l4.4.8", stroke=accent, line=1.35),
        ]

    out.append(tilted_head(i, dy=dy, tilt=tilt, dx=dx, happy=(step in (1, 3)), blink=blink))
    return "".join(out)


def adult_walk_frame(i, step):
    """4-frame full stride cycle with pronounced opposite arm-leg counter-swing and stride bounce."""
    skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -1.15 if step in (1, 3) else 0.25
    tilt = 2.2 if step in (0, 2) else 0.0
    out = [walk_legs_4(shirt, shadow, step)]

    # Far arm swings opposite to near arm
    if step == 0:
        out += [
            cpath("M18.8 23.4l5.0 2.8 2.6 3.6-2.6 1.8-5.0-4.8z", shadow),
            circ(25.6, 30.8, 1.75, shade, CREW_INK, 0.9),
        ]
    elif step == 2:
        out += [
            cpath("M18.2 23.8l-2.4 5.4-1.4 3.2 2.8.8 2.8-6.4z", shadow),
        ]
    else:
        out += [
            cpath(f"M19.0 {23.2+dy}q2.8.2 3.4 3.0l.6 5.6-3.2.8-1.4-5.4z", shadow),
        ]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))

    # Near arm counter-swing
    if step == 0:
        out += [
            cpath("M10.0 24.6q-3.2-.6-4.4 3.0L3.4 33.2l3.2 1.5 4.4-6.2z", shirt),
            cpath("M3.8 32.4l-1.5 3.0-.9 2.2q.5 2.5 2.5 1.8l2.9-5.6z", skin, line=1.0),
            cpath("M4.2 31.4l3.6 1.2", stroke=accent, line=1.2),
        ]
    elif step == 2:
        out += [
            cpath("M10.4 24.8q-2.4.2-2.2 3.2l3.0 4.6 5.8 1.6 1.2-2.6-4.8-1.6-.8-3.4z", shirt),
            circ(17.8, 33.4, 1.85, skin, CREW_INK, 0.95),
        ]
    elif step == 1:
        out += [
            cpath(f"M10.4 {24.6+dy}q-3.2-.4-3.6 2.6l-.2 5.0 3.4 1.0 1.6-5.8z", shirt),
            circ(8.2, 33.4 + dy, 1.75, skin, CREW_INK, 0.95),
        ]
    else:
        out += [
            cpath(f"M10.4 {24.6+dy}q-2.8-.2-3.0 2.8l1.2 4.8 3.6.8.6-5.6z", shirt),
            circ(10.8, 33.2 + dy, 1.75, skin, CREW_INK, 0.95),
        ]

    out.append(tilted_head(i, dy=dy, tilt=tilt))
    return "".join(out)


def adult_work_frame(i, step):
    """Row 2: Power & Engineering work — spanner torque, electrical spark & overhead console calibration."""
    skin, _, _, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    dy = 1.05 if step == 2 else (-0.65 if step == 1 else 0.0)
    tilt = -4.0 if step == 1 else (4.5 if step == 2 else 0.0)
    out = [adult_legs(shirt, shadow, "squat" if step == 2 else "stand")]

    # Far arm operating console / breaker lever
    if step == 1:
        out += [
            cpath("M18.4 22.6l4.6-2.8 2.8-3.4 2.4 1.4-3.0 4.8-4.8 3.0z", shadow),
            circ(27.2, 17.2, 1.85, skin, CREW_INK, 0.95),
        ]
    elif step == 2:
        out += [
            cpath("M18.4 24.0l4.6 1.8 3.2 2.2-1.8 2.4-4.2-2.4z", shadow),
            circ(26.2, 28.4, 1.85, skin, CREW_INK, 0.95),
        ]
    else:
        out += [cpath(f"M18.6 {23.4+dy}q3-.2 3.8 2.4l1.6 4.8-3.4 1.0-2.0-5.2z", shadow)]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))

    arm_y = -2.4 if step == 1 else (1.8 if step == 2 else 0.0)
    out += [
        cpath(f"M10.5 {25.0+dy}q-3.5-.5-4.0 2.8l.1 6.0 3.2 1.8 6.6-3.0-1.6-2.9-4.2 1.8 1.5-4.5z", shirt),
        circ(16.2, 31.0 + arm_y * 0.55, 1.95, skin, CREW_INK, 0.95),
    ]
    if i in (0, 2, 4):
        rot = -24 if step == 1 else (26 if step == 2 else (-6 if step == 3 else 4))
        spanner = cpath(
            "M18.8 29.4l2.8-5.6q-1.8-2.5.8-4.1l.1 2.1 1.4.5 1.2-1.4q1.1 2.8-1.7 3.4l-2.9 5.6z",
            "#c5ccba",
            line=0.85,
        )
        out.append(f'<g transform="rotate({rot} 18 30)">{spanner}</g>')
        if step == 2:
            out += [
                rpath("M25.2 22.0l3.2-2.0m-2.0 3.8 3.4.5m-2.6 1.8 2.2 2.0", stroke="#ffda6b", line=1.15),
                circ(24.8, 23.6, 1.3, "#fff4b8"),
            ]
    else:
        pad_dy = -2.0 if step == 1 else (1.2 if step == 2 else 0.0)
        out += [
            cpath(f"M19.2 {29.2+pad_dy}l2.0-7.6 6.0 1.5-1.8 7.7z", accent_shadow, line=0.9),
            rpath(f"M22.0 {23.6+pad_dy}l3.3.8m-3.6 1.6 2.6.6", stroke="#f0dfb8", line=0.75),
        ]
        if step == 2:
            out += [
                rpath("M17.2 27.2l5.2-2.0", stroke=accent, line=1.25),
                circ(23.4, 24.6, 1.2, "#9ef5dc"),
            ]

    out.append(tilted_head(i, dy=dy, tilt=tilt, happy=(step == 3), blink=(step == 2)))
    return "".join(out)


def work_diner_frame(i, step):
    """Row 17: Diner & Canteen culinary work — skillet toss, ladle stir, rising steam & warm serving tray."""
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.65 if step == 2 else (0.45 if step == 1 else 0.0)
    tilt = 3.0 if step == 1 else (-3.0 if step == 2 else 0.0)
    out = [adult_legs(shirt, shadow, "squat" if step == 1 else "stand")]

    # Far arm holding skillet / pot handle or lifting dome tray
    pan_y = -1.8 if step == 2 else (0.6 if step == 1 else 0.0)
    out += [
        cpath(f"M18.6 {23.6+dy}l4.2 2.4 2.6 1.4-1.6 2.5-5.2-3.2z", shadow),
    ]
    out.append(adult_torso(i, dy))
    # Crisp chef half-apron over lower torso
    out.append(cpath(f"M9.4 {33.8+dy}h12.2l.8 5.6-13.6-.2z", "#efe6cf", line=0.85))
    out.append(rpath(f"M9.4 {34.2+dy}h12.2", stroke=accent, line=1.1))

    if step == 3:
        # Presenting warm meal cloche / serving tray
        out += [
            cpath("M10.2 24.8q-3.2-.2-3.4 2.8l1.2 4.6 6.8-1.4-.6-2.5-4.0.8z", shirt),
            rect(16.2, 28.6, 11.8, 2.2, "#c9b896", CREW_INK, 0.85, 0.8),
            cpath("M17.6 28.6q4.5-6.2 9.0 0z", "#df9a63", line=0.9),
            circ(22.1, 24.8, 1.0, "#f5deb0", CREW_INK, 0.65),
            rpath("M20.2 21.8q1.2-2.2 0-4.0m4.2 4.2q1.2-2.2 0-4.0", stroke="#fff4d4", line=0.95),
        ]
    else:
        # Copper skillet + active ladle / spatula motion + steam curls
        ladle_dx = -1.6 if step == 0 else (1.8 if step == 1 else 0.4)
        ladle_dy = 0.0 if step == 0 else (1.2 if step == 1 else -2.2)
        out += [
            # Skillet body & rim
            rpath(f"M18.2 {30.2+pan_y}h11.2l-1.4 4.2h-8.4z", "#b96a48", CREW_INK, 0.95),
            rpath(f"M15.0 {30.6+pan_y}h4.0", stroke=CREW_INK, line=1.5),
            # Near arm stirring with ladle
            cpath(f"M10.2 {25.0+dy}q-3.2-.2-3.4 2.8l1.0 4.6 5.8-.6.6-2.5-3.8.4z", shirt),
            circ(14.8 + ladle_dx * 0.5, 30.8 + ladle_dy * 0.5, 1.85, skin, CREW_INK, 0.95),
            rpath(
                f"M{15.4+ladle_dx*0.5} {30.2+ladle_dy*0.5}l{6.8+ladle_dx} {-2.2+ladle_dy}",
                stroke="#d6dad2",
                line=1.35,
            ),
        ]
        if step == 1:
            out.append(rpath("M21.5 27.6q-1.5-2.6.4-4.8m4.0 5.0q-1.4-2.4.5-4.4", stroke="#fff3d1", line=0.95))
        elif step == 2:
            # Tossed golden food morsels & high steam
            out += [
                circ(22.6, 25.2, 1.25, "#f5be62", CREW_INK, 0.6),
                circ(25.8, 23.8, 1.05, "#df7954", CREW_INK, 0.6),
                rpath("M20.2 24.0q1.4-2.8-.2-5.0m6.6 5.2q1.4-2.6-.2-4.6", stroke="#fff6dc", line=1.0),
            ]

    out.append(tilted_head(i, dy=dy, tilt=tilt, happy=(step in (2, 3)), blink=(step == 1)))
    return "".join(out)


def work_water_frame(i, step):
    """Row 18: Water Treatment work — turning pipe valve wheel & inspecting glowing cyan sample cylinder."""
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = 0.85 if step == 1 else (-0.45 if step == 2 else 0.0)
    tilt = 3.5 if step == 1 else (-3.5 if step == 2 else 0.0)
    out = [adult_legs(shirt, shadow, "squat" if step == 1 else "stand")]

    if step in (0, 1):
        # Gripping & rotating industrial red pipe valve wheel
        wheel_rot = 0 if step == 0 else 42
        out += [
            cpath(f"M18.6 {23.6+dy}l4.8 1.6 2.4 2.0-1.8 2.2-5.4-2.8z", shadow),
            adult_torso(i, dy),
            toolbelt_or_strap(i, dy),
            cpath(f"M10.4 {25.0+dy}q-3.2-.2-3.4 2.8l1.2 4.6 6.8-1.4-.6-2.5-4.0.8z", shirt),
            circ(16.2, 30.8 + dy, 1.85, skin, CREW_INK, 0.95),
            f'<g transform="translate(23.8 {29.4+dy}) rotate({wheel_rot})">'
            + circ(0, 0, 5.0, "none", "#d15b47", 1.8)
            + circ(0, 0, 5.0, "none", CREW_INK, 0.65)
            + rpath("M-4.6 0H4.6M0 -4.6V4.6", stroke="#d15b47", line=1.3)
            + circ(0, 0, 1.4, "#e6c173", CREW_INK, 0.7)
            + "</g>",
        ]
        if step == 1:
            out.append(rpath("M26.5 22.0q2.6 1.2 3.0 3.8", stroke="#8ef0ea", line=1.05))
    elif step == 2:
        # Holding glowing cyan water sample cylinder high to inspect clarity
        out += [
            cpath("M18.8 23.2l4.6-3.8 1.8-3.4 2.4 1.2-2.0 4.6-4.8 4.0z", shadow),
            adult_torso(i, dy),
            toolbelt_or_strap(i, dy),
            cpath("M10.4 24.8q-3.2-.2-3.4 2.6l1.0 4.6 4.8.6 1.0-2.4-3.2-.6z", shirt),
            rect(23.6, 12.6, 4.4, 9.2, "#dcf8fa", CREW_INK, 0.9, 1.2),
            rect(24.3, 15.6, 3.0, 5.4, "#6be6e3"),
            rpath("M23.2 12.6h5.2", stroke="#c9a461", line=1.2),
            rpath("M29.4 15.0l1.8-1.2m-.2 3.4 2.0.2", stroke="#aef7f2", line=0.95),
        ]
    else:
        # Logging clean purity reading with satisfied nod
        out += [
            cpath("M18.8 23.6l4.4 2.6 1.8 1.8-2.0 2.2-4.2-3.6z", shadow),
            rect(20.6, 25.0, 6.2, 7.2, "#d8e6df", CREW_INK, 0.9, 0.8),
            rpath("M22.0 27.4h3.4m-3.4 2.0h2.6", stroke="#3d6b68", line=0.8),
            adult_torso(i, dy),
            toolbelt_or_strap(i, dy),
            cpath("M10.4 25.0q-3.2-.2-3.4 2.8l1.2 4.6 6.4-1.6-.8-2.4-3.4.8z", shirt),
            rpath("M16.8 29.8l4.4-1.4", stroke=accent, line=1.15),
        ]

    out.append(tilted_head(i, dy=dy, tilt=tilt, happy=(step in (2, 3)), blink=(step == 3)))
    return "".join(out)


def guard_frame(i, step):
    """Row 19: Vault Entrance outpost guard — sentry poise, hand-visor scan, scanner check & vigilant nod."""
    skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.55 if step == 1 else (0.35 if step == 3 else 0.0)
    tilt = -3.0 if step == 1 else (2.8 if step == 2 else 0.0)
    out = [adult_legs(shirt, shadow, "stand")]

    if step == 1:
        # Hand-visor salute scanning outer horizon + lantern/beacon glint
        out += [
            cpath("M19.0 23.4q3.0.2 3.8 2.8l.8 5.6-3.4.8-1.6-5.4z", shadow),
            adult_torso(i, dy),
            toolbelt_or_strap(i, dy),
            tilted_head(i, dy=dy, tilt=tilt),
            cpath("M10.2 24.4l-2.6-4.2 3.2-5.4 2.4 1.4-2.4 4.2 1.8 2.8z", shirt),
            circ(14.0, 14.6, 1.85, skin, CREW_INK, 0.95),
            rpath("M25.6 13.4l2.4-.8m-1.6 3.0 2.4.4", stroke="#f5d98b", line=0.95),
        ]
        return "".join(out)

    if step == 2:
        # Checking handheld outpost radio / perimeter scanner
        out += [
            cpath("M18.8 23.6l4.6 2.0 2.2 1.8-1.8 2.4-5.0-3.2z", shadow),
            rect(22.2, 23.6, 4.6, 6.8, "#3e524d", CREW_INK, 0.9, 0.9),
            rpath("M25.6 23.6v-3.6", stroke=CREW_INK, line=1.1),
            circ(24.5, 26.0, 1.15, "#92f2c8"),
            adult_torso(i, dy),
            toolbelt_or_strap(i, dy),
            cpath("M10.4 25.0q-3.2-.2-3.4 2.8l1.2 4.6 6.2-1.4-.7-2.4-3.4.7z", shirt),
            tilted_head(i, dy=dy, tilt=tilt, blink=True),
        ]
        return "".join(out)

    # step 0 & step 3: firm sentry stance with brass signal baton / lantern at side
    baton_y = 0.0 if step == 0 else -1.2
    out += [
        cpath(f"M19.0 {23.4+dy}l3.8 2.6 1.4 4.2-3.0 1.0-2.2-4.8z", shadow),
        rect(22.2, 29.0 + baton_y, 4.2, 6.2, "#465852", CREW_INK, 0.9, 1.0),
        circ(24.3, 32.1 + baton_y, 1.6, "#f5d37e", CREW_INK, 0.65),
        adult_torso(i, dy),
        toolbelt_or_strap(i, dy),
        cpath(f"M10.4 {24.8+dy}q-3.6-.4-4.2 2.6l-.3 5.2 4.0.8 1.6-6.2z", shirt),
        circ(7.8, 33.6 + dy, 1.8, skin, CREW_INK, 0.95),
        cpath(f"M6.4 {31.0+dy}l3.8.6", stroke=accent, line=1.25),
        tilted_head(i, dy=dy, tilt=(2.4 if step == 3 else 0.0), happy=(step == 3)),
    ]
    return "".join(out)


def firefight_frame(i, step):
    """Row 20: Dedicated Firefighting — braced stance holding red extinguisher & spraying dynamic foam plumes."""
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = 1.2 if step in (1, 2) else (0.65 if step == 3 else 0.25)
    tilt = 3.5 if step in (1, 2) else 1.5
    leg_mode = "squat" if step in (1, 2) else ("run_a" if step == 3 else "stand")
    nozzle_y = 28.2 if step == 0 else (26.4 if step == 1 else (24.8 if step == 2 else 29.2))

    out = [
        adult_legs(shirt, shadow, leg_mode),
        cpath(f"M18.6 {23.8+dy}l4.6 2.0 2.4 1.6-1.6 2.4-5.4-3.0z", shadow),
        adult_torso(i, dy),
        toolbelt_or_strap(i, dy),
        # Red pressurized fire extinguisher canister + black hose & brass horn
        rect(16.8, 27.6 + dy * 0.5, 5.2, 10.6, "#cf4c3c", CREW_INK, 0.95, 1.6),
        rect(17.6, 29.8 + dy * 0.5, 3.6, 2.2, "#f2e5c6", "none", 0, 0.4),
        rpath(f"M18.4 {27.6+dy*0.5}v-1.8h2.6", stroke="#d8b467", line=1.2),
        rpath(f"M21.2 {28.8+dy*0.5}q2.6-.6 4.4 {nozzle_y-(28.8+dy*0.5)}", stroke=CREW_INK, line=1.6),
        cpath(
            f"M24.6 {nozzle_y-1.2}l3.4-1.1v3.0l-3.4-1.0z",
            "#3c4748",
            line=0.85,
        ),
        # Near arm gripping extinguisher handle
        cpath(f"M10.2 {25.0+dy}q-3.2-.2-3.4 2.8l1.2 4.8 6.8-1.4-.6-2.5-4.0.8z", shirt),
        circ(16.2, 31.0 + dy * 0.5, 1.9, skin, CREW_INK, 0.95),
    ]
    # Pressurized white-cyan CO2 / foam spray bursts in steps 1, 2, 3
    if step == 1:
        out += [
            circ(29.2, nozzle_y - 0.4, 2.1, "#e8fbfa", "#7bc9d4", 0.7),
            circ(27.6, nozzle_y - 1.8, 1.4, "#ffffff"),
        ]
    elif step == 2:
        out += [
            circ(29.5, nozzle_y - 0.8, 2.5, "#e6fbfa", "#7bc9d4", 0.75),
            circ(27.8, nozzle_y + 1.2, 1.9, "#f4ffff", "#7bc9d4", 0.65),
            rpath(f"M26.8 {nozzle_y-2.6}l3.4-1.4", stroke="#aef7f2", line=1.1),
        ]
    elif step == 3:
        out += [
            circ(29.0, nozzle_y + 0.4, 2.2, "#eafbfa", "#7bc9d4", 0.7),
            circ(27.2, nozzle_y - 0.9, 1.5, "#ffffff"),
        ]

    out.append(tilted_head(i, dy=dy, tilt=tilt, alert=True, blink=(step == 2)))
    return "".join(out)


def pair_frame_4(i, step):
    """4-frame warm Quarters pairing conversation."""
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.65 if step == 1 else (0.55 if step == 2 else 0.0)
    tilt = -3.0 if step == 1 else (3.0 if step == 2 else 0.0)
    out = [adult_legs(shirt, shadow, "stand")]
    if step in (0, 1):
        lift = -1.8 if step == 1 else 0.0
        out += [
            cpath(f"M19 23.2l4.2-2.8 2.4{-4.2+lift} 2.5 1.2-2.8 {5.4-lift}-4.5 3.2z", shadow),
            circ(27.2, 16.8 + lift, 2.0, skin, CREW_INK, 0.95),
        ]
    else:
        out += [cpath("M19 23.5q3 0 3.8 2.8l.8 5.6-3.4.8-1.6-5.4z", shadow)]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))
    out.append(tilted_head(i, dy=dy, tilt=tilt, happy=True, blink=(step == 2)))

    if step == 2:
        out += [
            cpath("M10.2 25.0q-3.2-.2-3.4 2.8l1.2 4.8 6.4-1.6-.8-2.8-3.4.8.8-2.8z", shirt),
            circ(15.6, 30.2, 2.1, skin, CREW_INK, 0.95),
            rpath("M24.8 18.8l-1.8-1.8q-1-1.2.3-2 1-.6 1.5.6.5-1.2 1.5-.6 1.3.8.3 2z", "#e37266", CREW_INK, 0.65),
        ]
    elif step == 3:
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


def train_stat_frame_4(i, stat, step):
    """4-frame dedicated training animation for each of the 7 SPECIAL stats — every step has distinct body motion."""
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]

    if stat == "S":
        # 0: rack ready, 1: deep squat, 2: front-rack drive, 3: full overhead barbell press
        if step == 0:
            return training_frame(i, 0)
        if step == 1:
            return training_frame(i, 2)
        if step == 3:
            return training_frame(i, 1)
        dy = -0.5
        out = [
            adult_back_hair(i, dy),
            adult_legs(shirt, shadow, "stand"),
            cpath("M19.0 23.4l4.6-2.0 2.0-1.2 2.4 1.6-2.2 3.4-4.6 2.0z", shadow),
            adult_torso(i, dy),
            adult_head(i, dy, blink=True),
            cpath("M10.0 24.6l-3.6-.6-.4-2.4 3.0-.4.8 1.8 2.4 1.0z", shirt),
            cpath("M3.0 24.6h26.0", stroke="#d5dbd0", line=1.8),
            rect(2.2, 21.0, 2.8, 7.2, "#2f383c", CREW_INK, 1.0, 0.7),
            rect(27.0, 21.0, 2.8, 7.2, "#2f383c", CREW_INK, 1.0, 0.7),
            rect(6.2, 23.2, 3.2, 3.0, "#d99d56", CREW_INK, 0.9, 0.7),
            rect(22.6, 23.2, 3.2, 3.0, "#c88e4b", CREW_INK, 0.9, 0.7),
        ]
        return "".join(out)

    if stat == "P":
        # 0: ready at chest, 1: forward sighting lean & mid-raise, 2: full eye aim + glint + wink, 3: slate log
        if step == 0:
            return stat_train_frame(i, "P", 0)
        if step == 3:
            return stat_train_frame(i, "P", 2)
        if step == 1:
            dy = 0.85
            return "".join([
                adult_legs(shirt, shadow, "squat"),
                cpath("M19.0 24.2l4.2 1.8 1.8 2.2-2.2 1.8-3.8-3.2z", shadow),
                adult_torso(i, dy),
                tilted_head(i, dy=dy, tilt=3.5, dx=0.6),
                cpath("M10.2 25.4l3.6-2.8 4.6-1.8 1.2 2.4-4.6 2.2-3.2 2.8z", shirt),
                rect(18.0, 20.0, 9.2, 3.0, "#d8aa5e", CREW_INK, 0.95, 0.8),
                circ(27.5, 21.5, 1.8, "#9be8db", CREW_INK, 0.8),
            ])
        # step 2: full upright sighting at eye level + bright cyan target glint + focus blink
        return "".join([
            adult_legs(shirt, shadow, "stand"),
            adult_torso(i, -0.3),
            tilted_head(i, dy=-0.3, tilt=-2.5, blink=True),
            cpath("M10.4 24.6l3.8-4.8 4.2-3.2 1.8 2.2-4.5 3.8-2.8 4.2z", shirt),
            rect(19.5, 13.2, 9.5, 3.0, "#d8aa5e", CREW_INK, 0.95, 0.8),
            circ(29.2, 14.7, 1.9, "#9be8db", CREW_INK, 0.8),
            rpath("M29.8 11.4l1.6-1.6m-.2 4.6 1.8.4", stroke="#aef7ea", line=1.05),
        ])

    if stat == "A":
        # 0: crouch, 1: explosive launch rise, 2: high airborne tuck vault, 3: reflex lunge
        if step == 0:
            return stat_train_frame(i, "A", 0)
        if step == 2:
            return stat_train_frame(i, "A", 1) + rpath("M3.0 46.5h6.5m12.0 1.0h6.5", stroke="#f5cfa0", line=0.95)
        if step == 3:
            return stat_train_frame(i, "A", 2)
        dy = -1.6
        return "".join([
            walk_legs_4(shirt, shadow, 1),
            cpath(f"M19.0 {23.2+dy}l5.2-4.4 2.2 1.8-5.0 5.0z", shadow),
            adult_torso(i, dy),
            tilted_head(i, dy=dy, tilt=-3.5, happy=True),
            cpath(f"M10.2 {24.6+dy}l-4.4-2.8-1.4 2.6 4.0 3.4z", shirt),
            circ(4.8, 23.4 + dy, 1.75, skin, CREW_INK, 0.9),
        ])

    if stat == "I":
        # 0: study blueprint, 1: lean forward probing circuit, 2: upright spark surprise, 3: overhead eureka bulb
        if step == 0:
            return stat_train_frame(i, "I", 0)
        if step == 3:
            return stat_train_frame(i, "I", 2)
        if step == 1:
            dy = 1.0
            return "".join([
                adult_legs(shirt, shadow, "squat"),
                adult_torso(i, dy),
                tilted_head(i, dy=dy, tilt=4.0, dx=0.5),
                cpath("M10.2 26.0q-3.2 0-3.2 2.8l1.4 4.8 6.4-1.2-.6-2.5-3.8.6z", shirt),
                rect(18.2, 28.4, 6.2, 5.0, "#243b3e", CREW_INK, 0.9, 0.8),
                circ(21.3, 30.9, 1.4, "#92f2dc"),
                rpath("M15.2 31.6l4.4-1.2", stroke="#eab965", line=1.25),
            ])
        # step 2: circuit pulse star + surprised upright lift
        dy = -0.55
        return "".join([
            adult_legs(shirt, shadow, "stand"),
            cpath("M19.0 23.0l4.2-1.8 2.2 1.8-4.4 2.6z", shadow),
            adult_torso(i, dy),
            tilted_head(i, dy=dy, tilt=-3.0, alert=True),
            cpath("M10.2 24.6q-3.2 0-3.2 2.8l1.2 4.4 5.8-1.6-.7-2.4-3.2.8z", shirt),
            rect(18.4, 25.8, 6.2, 5.0, "#243b3e", CREW_INK, 0.9, 0.8),
            rpath("M21.5 23.8l1.2-2.6 1.2 2.6 2.4.9-2.4.9-1.2 2.4-1.2-2.4-2.4-.9z", "#9ef7e8", CREW_INK, 0.65),
        ])

    if stat == "E":
        # Energetic 4-step cardio treadmill run: stride A -> high knee pass A -> stride B -> high knee pass B
        if step == 0:
            return stat_train_frame(i, "E", 1)
        if step == 2:
            return stat_train_frame(i, "E", 2)
        dy = 0.55
        return "".join([
            walk_legs_4(shirt, shadow, step),
            cpath(f"M18.8 {23.6+dy}l4.2 3.2-2.2 2.2-3.0-3.2z", shadow),
            adult_torso(i, dy),
            tilted_head(i, dy=dy, tilt=3.0, blink=(step == 3)),
            cpath(f"M8.5 {11.2+dy}q7.5-2.0 15.2-.2", stroke="#e28d55", line=1.4) if i in (1, 3) else "",
            cpath(f"M10.2 {24.8+dy}q-3.2 0-3.4 2.8l1.2 4.2 5.6-2.2-1.0-2.4-3.2 1.0z", shirt),
        ])

    if stat == "C":
        # 0: cue cards poise, 1: lean to ribbon mic + wave, 2: sweeping wide broadcast arm, 3: warm charismatic bow
        if step == 0:
            return stat_train_frame(i, "C", 0)
        if step == 1:
            return stat_train_frame(i, "C", 1) + rpath("M24.2 17.6q2.2-1.4 3.8.4", stroke="#f3c677", line=1.0)
        if step == 2:
            return stat_train_frame(i, "C", 2) + rpath(
                "M24.0 14.2q2.6-1.8 4.4.4m-3.2 2.8q2.6-1.4 4.2.8", stroke="#f3c677", line=1.05
            )
        # step 3: charismatic bow / hand-over-heart nod
        dy = 0.9
        return "".join([
            adult_legs(shirt, shadow, "stand"),
            cpath("M19.0 24.2l4.2 2.6 1.6 2.8-2.6 1.2-3.2-4.0z", shadow),
            adult_torso(i, dy),
            tilted_head(i, dy=dy, tilt=4.5, happy=True, blink=True),
            cpath("M10.2 25.6q-3.0-.2-3.2 2.6l1.4 4.4 5.8-1.8-.8-2.4-3.2.8z", shirt),
            circ(14.8, 29.8, 1.9, skin, CREW_INK, 0.95),
        ])

    # stat == "L": 0 shake crouch, 1 mid-throw flick, 2 high apex star spin, 3 triumphant catch
    if step == 0:
        return "".join([
            adult_legs(shirt, shadow, "squat"),
            cpath("M19.0 24.4l3.8 2.8-2.0 2.2-2.8-3.0z", shadow),
            adult_torso(i, 0.75),
            tilted_head(i, dy=0.75, tilt=3.0, happy=True),
            cpath("M10.2 25.6q-3.2-.2-3.4 2.6l.8 4.6 5.8.8 1.2-2.4-4.0-.6z", shirt),
            rect(16.4, 29.0, 4.0, 4.0, "#f7f0dc", CREW_INK, 0.85, 0.7),
            circ(22.4, 30.0, 2.2, "#f4c65d", CREW_INK, 0.8),
        ])
    if step == 1:
        return "".join([
            adult_legs(shirt, shadow, "stand"),
            cpath("M19.0 23.4l4.4-2.8 2.0-2.4 2.2 1.2-2.4 3.6-4.4 2.8z", shadow),
            adult_torso(i, -0.25),
            tilted_head(i, dy=-0.25, tilt=-2.5, happy=True),
            cpath("M10.2 24.8q-3.2-.2-3.4 2.6l.8 4.4 4.0.8 1.0-4.8z", shirt),
            rect(20.6, 15.2, 3.6, 3.6, "#f7f0dc", CREW_INK, 0.8, 0.6),
            circ(26.0, 13.2, 2.2, "#f4c65d", CREW_INK, 0.8),
        ])
    if step == 2:
        return stat_train_frame(i, "L", 1) + circ(26.5, 6.6, 1.35, "#fff6c4")
    return stat_train_frame(i, "L", 2)


def maternity_tunic(i, dy=0.0):
    _, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    parts = [
        cpath(
            "M8.5 25l3.2-3.7 6.9-.7 3.6 3.6q3.6 4.6 2.8 10.2l-.9 4.4-13.2-.3-2.2-2.5 1.4-7.6z",
            shirt,
        ),
        cpath("M9.6 26l3.2-2.4-.5 8.8.8 5.8-4.0-.4-.8-1.4 1.3-7.0z", shadow, stroke="none"),
        cpath("M9.4 29.8q7.2-1.0 13.6.8", stroke=accent, line=1.5),
        cpath("M12.1 20.1l.2 3.7 4.4 2.2 2.7-3.5-.7-3z", shade),
        cpath("M11.1 22l5.6 3.1-2.4 2-3.8-3.7zm8.2-.7-2.6 3.8 2.6 1.1 2-3.2z", accent, line=0.9),
    ]
    return f'<g transform="translate(0 {dy})">' + "".join(parts) + "</g>"


def preg_idle_frame(i, step):
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -0.95 if step == 1 else (0.45 if step == 3 else 0.0)
    tilt = -2.8 if step == 1 else (2.5 if step == 2 else (-2.0 if step == 3 else 0.0))
    hand_dy = -1.1 if step in (1, 2) else 0.35
    return "".join([
        adult_legs(shirt, shadow, "stand"),
        cpath(f"M19.2 {23.6+dy}q3.0.2 3.8 3.0l.8 5.8-3.4.8-1.6-5.8z", shadow),
        maternity_tunic(i, dy),
        tilted_head(i, dy=dy, tilt=tilt, happy=True, blink=(step == 2)),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.4 6.8 2.0 1.4-2.4-5.2-1.6.6-4.2z", shirt),
        circ(16.6, 34.4 + dy + hand_dy, 2.0, skin, CREW_INK, 0.95),
    ])


def preg_walk_frame(i, step):
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -0.85 if step in (1, 3) else 0.2
    far_swing = 2.2 if step == 0 else (-2.0 if step == 2 else 0.0)
    return "".join([
        walk_legs_4(shirt, shadow, step),
        cpath(f"M19.2 {23.6+dy}q3.0.2 3.8 3.0l{0.8+far_swing*0.5} 5.6-3.4.8-1.6-5.6z", shadow),
        maternity_tunic(i, dy),
        tilted_head(i, dy=dy, tilt=(1.8 if step in (0, 2) else 0.0), happy=(step in (0, 2))),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.2 6.6 1.8 1.4-2.4-5.0-1.5.6-4.0z", shirt),
        circ(16.4, 34.2 + dy, 2.0, skin, CREW_INK, 0.95),
    ])


def preg_work_frame(i, step):
    skin, _, _, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    dy = -0.75 if step == 1 else (0.55 if step == 2 else 0.0)
    pad_y = -2.2 if step == 1 else (1.1 if step == 2 else 0.0)
    tilt = -3.0 if step == 1 else (3.0 if step == 2 else 0.0)
    out = [
        adult_legs(shirt, shadow, "stand"),
        cpath(f"M19.2 {23.6+dy}l4.2 2.0 2.2 2.0-2.4 2.0-4.0-3.0z", shadow),
        cpath(f"M21.0 {28.8+pad_y}l1.8-6.8 5.4 1.4-1.6 7.0z", accent_shadow, line=0.9),
        rpath(f"M23.4 {23.8+pad_y}l2.8.7m-3.0 1.4 2.2.5", stroke="#e4cfaa", line=0.65),
        maternity_tunic(i, dy),
        tilted_head(i, dy=dy, tilt=tilt, happy=(step == 3), blink=(step == 2)),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.2 6.6 1.8 1.4-2.4-5.0-1.5.6-4.0z", shirt),
        circ(16.4, 34.2 + dy, 2.0, skin, CREW_INK, 0.95),
    ]
    if step == 2:
        out += [
            rpath("M20.2 25.8l4.2-1.4", stroke=accent, line=1.15),
            circ(25.2, 23.6, 1.1, "#9ef5dc"),
        ]
    return "".join(out)


def child_legs_4(shirt, shadow, step):
    if step == 0:
        return "".join([
            cpath("M11.2 41.5l4.2.5-1.6 4.5-3.2 3.2-2.2-1.4 2.6-4.5z", shadow),
            cpath("M8.5 47.6l3.4 1.8-2 1.8-3.6-.4q-.8-2 1.6-2.4z", "#474c45"),
            cpath("M15.2 41.2l4.5-.4 1.8 4.8 2.6 2.6-2 2.2-4.6-3.5z", shirt),
            cpath("M20.2 48.6l3.4-1.2 1.8 1.8-.2 1.8-4.8.2z", "#50544a"),
        ])
    if step == 2:
        return "".join([
            cpath("M15.0 41.2l4.4-.4 1.8 4.6 2.6 2.6-2.0 2.2-4.5-3.4z", shadow),
            cpath("M20.0 48.6l3.4-1.2 1.8 1.8-.2 1.8-4.8.2z", "#474c45"),
            cpath("M11.2 41.4l4.4.5-1.6 4.5-3.2 3.2-2.2-1.4 2.6-4.5z", shirt),
            cpath("M8.5 47.6l3.4 1.8-2.0 1.8-3.6-.4q-.8-2 1.6-2.4z", "#50544a"),
        ])
    # Passing bounce steps 1 & 3
    return "".join([
        cpath("M11.4 40.8l4.4.4-.5 5.4-3.6-.2.4-4.2z", shadow),
        cpath("M10.0 47.0l4.6.4-.4 3.4H8.8q-1.1-1.2 1.2-2.6z", "#474c45"),
        cpath("M15.2 40.6l4.6-.3 1.0 4.2-1.8 3.2-3.4-.8.4-3.8z", shirt),
        cpath("M15.8 46.2l4.2 1.2-.5 2.4-4.2-.8z", "#50544a"),
    ])


def child_body_base(i, dy=0.0, tilt=0.0, alert=False, blink=False):
    _, _, _, shirt, _, _, accent_shadow = CREW_PALETTES[i]
    jumper = [
        cpath("M10.2 31.5l2.5-2.8 5.8-.5 2.7 2.8-.2 5.6.9 4.2-2.2 2.0-8.8-.2-1.6-2.0 1.0-5.5z", shirt),
        cpath("M12.2 29.0l.6 11.5m5.2-11.7-.4 11.7", stroke=accent_shadow, line=1.25),
        circ(12.8, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        circ(17.4, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        cpath("M10.2 39.2h10.8", stroke="#5a5345", line=0.9),
    ]
    head_y = 11.4 + dy
    rot = f" rotate({tilt} 16 18)" if tilt else ""
    return (
        f'<g transform="translate(0 {dy})">'
        + "".join(jumper)
        + "</g>"
        + f'<g transform="translate(2.5 {head_y}) scale(0.84){rot}">'
        + adult_back_hair(i, is_child=True)
        + adult_head(i, alert=alert, happy=(not alert), is_child=True, blink=blink)
        + "</g>"
    )


def child_idle_frame(i, step):
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -1.25 if step == 1 else (0.35 if step == 2 else 0.0)
    tilt = -3.5 if step == 1 else (3.2 if step == 2 else (-2.5 if step == 3 else 0.0))
    glider_dy = -1.8 if step == 1 else 0.0
    out = [
        cpath("M11.0 41.2l4.8.6-.7 5.6-3.8-.2.5-4.5z", shadow),
        cpath("M9.6 47.2l4.8.4-.5 3.4H8.4q-1.2-1.3 1.2-2.8z", "#474c45"),
        cpath("M15.4 41.2l4.8-.3-.2 6.0h-4.2l-.4-4.5z", shirt),
        cpath("M16.0 47.4h4.5l1.6 1.8.2 1.8h-6.6z", "#50544a"),
        cpath(f"M18.8 {31.2+dy}q2.6-.2 3.2 2.2l1.2 4.2-2.8.8-1.6-4.5z", shadow),
        rect(20.6, 35.8 + glider_dy, 5.2, 4.0, accent, CREW_INK, 0.9, 0.8),
        rpath(f"M21.8 {37.8+glider_dy}h2.8", stroke="#fff6dc", line=0.8),
        child_body_base(i, dy=dy, tilt=tilt, blink=(step == 2)),
    ]
    if step == 3:
        out += [
            cpath("M10.8 31.2l-3.8-2.6-1.4-3.8 2.4-.8 1.4 3.0 2.4 2.4z", shirt),
            circ(6.2, 24.2, 1.7, skin, CREW_INK, 0.9),
        ]
    else:
        out += [
            cpath(f"M10.8 {31.5+dy}q-2.8-.4-3.3 2.2l-.4 4.2 2.8.8 1.5-4.6z", shirt),
            circ(8.4, 38.6 + dy, 1.6, skin, CREW_INK, 0.9),
        ]
    return "".join(out)


def child_walk_frame(i, step):
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -1.2 if step in (1, 3) else 0.15
    out = [
        child_legs_4(shirt, shadow, step),
        cpath(
            f"M18.6 {31.0+dy}l{'4.0 2.6 1.6 3.0-2.4 1.2-3.2-4.2' if step in (0, 1) else '-1.4 4.4 2.4.8 1.8-4.0'}z",
            shadow,
        ),
        child_body_base(i, dy=dy, tilt=(2.5 if step in (0, 2) else 0.0)),
    ]
    if step == 2:
        out += [
            cpath("M10.8 31.4q-2.0.2-1.8 2.6l2.6 3.4 3.6 1.2 1.0-2.2-3.0-1.2z", shirt),
            circ(15.6, 37.6, 1.65, skin, CREW_INK, 0.9),
        ]
    else:
        out += [
            cpath(f"M10.8 {31.5+dy}q-2.8-.2-3.5 2.4l-1.4 3.8 2.5 1.0 3.0-4.5z", shirt),
            circ(6.6, 38.2 + dy, 1.65, skin, CREW_INK, 0.9),
        ]
    return "".join(out)


def evade_row_frame(i, step):
    """0..1: child fire-evade crouch breathe; 2..3: pregnant fire-evade shield breathe."""
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    if step in (0, 1):
        crouch = 2.0 if step == 0 else 3.0
        return "".join([
            cpath("M10.4 42.6l5.0.5-1.5 4.2-3.5-.2.6-3.5z", shadow),
            cpath("M8.8 47.4l4.8.4-.4 3.2H7.6q-1.2-1.4 1.2-2.8z", "#474c45"),
            cpath("M15.4 42.4l5.2-.3.8 4.5-4.4.2-.8-3.5z", shirt),
            cpath("M16.2 47.6h4.6l1.6 1.6.2 1.8h-6.8z", "#50544a"),
            cpath(f"M18.8 {32.8+(crouch-2.0)}l3.6-3.8.8-4.5 2.4.8-.8 5.4-4.0 4.2z", shadow),
            circ(24.0, 24.4 + (crouch - 2.0), 1.7, skin, CREW_INK, 0.9),
            child_body_base(i, dy=crouch, tilt=(-2.5 if step == 1 else 1.5), alert=True, blink=(step == 1)),
            cpath(f"M10.8 {33.2+crouch}q-3.2-.4-3.6 2.2l1.2-6.2 2.6-.6.8 4.6z", shirt),
            circ(9.2, 27.6 + crouch, 1.8, skin, CREW_INK, 0.9),
        ])
    dy = 0.65 if step == 2 else 1.65
    return "".join([
        adult_legs(shirt, shadow, "squat"),
        cpath(f"M19.2 {24.2+(dy-0.65)}l4.2-3.5 1.6-4.8 2.6.9-1.8 5.8-4.5 4.0z", shadow),
        circ(26.4, 16.4 + (dy - 0.65), 2.0, skin, CREW_INK, 0.95),
        maternity_tunic(i, dy),
        tilted_head(i, dy=dy, tilt=(-3.0 if step == 3 else 1.5), alert=True, blink=(step == 3)),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.4 6.8 2.0 1.4-2.4-5.2-1.6.6-4.2z", shirt),
        circ(16.6, 34.4 + dy, 2.0, skin, CREW_INK, 0.95),
    ])


def cell_art(i, row_key, step):
    if row_key == "idle":
        return adult_idle_frame(i, step)
    if row_key == "walk":
        return adult_walk_frame(i, step)
    if row_key == "work":
        return adult_work_frame(i, step)
    if row_key == "work-diner":
        return work_diner_frame(i, step)
    if row_key == "work-water":
        return work_water_frame(i, step)
    if row_key == "guard":
        return guard_frame(i, step)
    if row_key == "firefight":
        return firefight_frame(i, step)
    if row_key == "pair":
        return pair_frame_4(i, step)
    if row_key.startswith("train-"):
        return train_stat_frame_4(i, row_key.split("-")[1], step)
    if row_key == "preg-idle":
        return preg_idle_frame(i, step)
    if row_key == "preg-walk":
        return preg_walk_frame(i, step)
    if row_key == "preg-work":
        return preg_work_frame(i, step)
    if row_key == "child-idle":
        return child_idle_frame(i, step)
    if row_key == "child-walk":
        return child_walk_frame(i, step)
    return evade_row_frame(i, step)


def compact_svg_defs(raw_svg: str) -> str:
    import xml.etree.ElementTree as ET
    from collections import Counter

    ET.register_namespace("", "http://www.w3.org/2000/svg")
    root = ET.fromstring(raw_svg)
    counts: Counter[str] = Counter()

    def canonical(elem: ET.Element) -> str:
        return ET.tostring(elem, encoding="unicode")

    # Count leaf <path>/<rect>/<circle>/<ellipse> elements across all cells
    for cell in list(root):
        for parent in cell.iter():
            for child in list(parent):
                if len(child) == 0:
                    s = canonical(child)
                    if len(s) >= 72:
                        counts[s] += 1

    shared_ids: dict[str, str] = {}
    defs = ET.Element("{http://www.w3.org/2000/svg}defs")
    for s, cnt in counts.items():
        if cnt >= 3:
            def_id = f"p{len(shared_ids)}"
            shared_ids[s] = def_id
            el = ET.fromstring(s)
            el.set("id", def_id)
            defs.append(el)

    if shared_ids:
        for cell in list(root):
            for parent in cell.iter():
                children = list(parent)
                for idx, child in enumerate(children):
                    if len(child) == 0:
                        s = canonical(child)
                        def_id = shared_ids.get(s)
                        if def_id:
                            use_el = ET.Element("{http://www.w3.org/2000/svg}use", {"href": f"#{def_id}"})
                            parent[idx] = use_el
        root.insert(0, defs)

    return ET.tostring(root, encoding="unicode") + "\n"


def generate_anim_sheets():
    width = 32 * 4
    height = 54 * len(ANIM_ROWS)
    for i in range(len(CREW_PALETTES)):
        cells = []
        for row_idx, key in enumerate(ANIM_ROWS):
            y = row_idx * 54
            for step in range(4):
                x = step * 32
                cells.append(f'<g transform="translate({x} {y})">{cell_art(i, key, step)}</g>')
        raw_svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n'
            + "\n".join(cells)
            + "\n</svg>\n"
        )
        (OUT / f"person-{i}-anim.svg").write_text(compact_svg_defs(raw_svg), encoding="utf-8")


if __name__ == "__main__":
    generate_anim_sheets()

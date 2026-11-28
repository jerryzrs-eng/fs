"""Original 4-column x 17-row (128x918 viewBox, 32x54 per cell) Phaser spritesheets:
public/assets/art/person-{0..5}-anim.svg

Rows (ANIM_ROWS):
  0  idle       : 0 neutral, 1 breathe-in & slight sway, 2 blink, 3 glance & belt/strap shift
  1  walk       : 0 stride A (right fwd), 1 pass A, 2 stride B (left fwd), 3 pass B
  2  work       : 0 ready tool/pad, 1 raise/align, 2 active torque/write + spark/focus, 3 check nod
  3  pair       : 0 warm wave, 1 lively chat, 2 happy blink & heart, 3 clasp nod
  4  train-S    : 0 rack ready, 1 deep power squat, 2 clean drive, 3 overhead barbell press
  5  train-P    : 0 spyglass ready, 1 raise to eye, 2 focus wink + lens glint, 3 log slate
  6  train-A    : 0 sprint crouch, 1 launch, 2 high airborne tuck vault, 3 reflex lunge
  7  train-I    : 0 study blueprint, 1 logic probe, 2 circuit pulse + blink, 3 eureka module
  8  train-E    : 0 cardio stride A, 1 pass drive A, 2 cardio stride B, 3 pass drive B
  9  train-C    : 0 cue poise, 1 ribbon mic speech, 2 open broadcast wave, 3 charismatic wink/nod
  10 train-L    : 0 die & coin ready, 1 upward flick, 2 high apex star spin, 3 triumphant catch
  11 preg-idle  : 0 cradle belly, 1 soft inhale, 2 peaceful blink, 3 supportive shift
  12 preg-walk  : 0 gentle step A, 1 pass A, 2 opposite step B, 3 pass B
  13 preg-work  : 0 maternity pad ready, 1 check dial, 2 stylus log, 3 warm nod
  14 child-idle : 0 curious stand with glider, 1 toe bounce, 2 cute blink, 3 playful wave
  15 child-walk : 0 bouncy step A, 1 pass A, 2 opposite step B, 3 pass B
  16 evade      : 0 child evade A, 1 child evade B, 2 preg evade A, 3 preg evade B

All ground-contact poses keep boot soles anchored at y ≈ 51.0 matching person-{0..5}-poses.svg.
Gender pairing: male = 0, 2, 4; female = 1, 3, 5.
"""
from pathlib import Path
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
from strength_room import dumbbell, training_frame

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
]


def walk_legs_4(shirt, shadow, step):
    """True 4-phase alternating walk legs (soles at y ≈ 51.0 on contact, subtle lift on pass)."""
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
            cpath("M11.2 36.5l5.4.6 1.8 4.8-2.6 4.2-3.4-1.4 1.2-3.6z", shadow),
            cpath("M12.0 44.2l4.4 1.6-.8 2.8-4.4-1.2z", "#454b45"),
        ])
    if step == 2:
        # Opposite contact B: back (far) leg forward, near leg trailing back!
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
        cpath("M14.2 36.4l5.8-.4 2.0 4.8-2.2 4.4-3.6-1.2 1.0-3.8z", shirt),
        cpath("M15.4 44.4l4.6 1.4-.7 2.8-4.5-1.0z", "#51544a"),
    ])


def toolbelt_or_strap(i, dy=0.0):
    _, _, _, _, _, _, accent_shadow = CREW_PALETTES[i]
    if i in (0, 2, 4):
        part = cpath("M9 34.6h3.2l.3 4.4-3.7.2z", accent_shadow, line=0.8)
    else:
        part = cpath("M10.7 23l2.2 13.4 2.2-.1-2.2-12z", accent_shadow, line=0.7)
    return f'<g transform="translate(0 {dy})">{part}</g>' if dy else part


def adult_idle_frame(i, step):
    """4-frame breathing + blink + subtle arm/head micro-motion."""
    skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.55 if step == 1 else (0.25 if step == 3 else 0.0)
    blink = step == 2
    head_dy = dy + (0.25 if step == 2 else (-0.2 if step == 1 else 0.0))

    out = [
        adult_back_hair(i, head_dy),
        adult_legs(shirt, shadow, "stand"),
    ]
    # Far arm micro-sway
    if step == 3:
        out += [
            cpath("M19 23.2q3.2.2 4.2 3.0l.4 6.2-3.6 1.0-1.6-5.6z", shadow),
            cpath("M20.8 31.8l3.0-.5.6 3.2-1.2 2.2-1.8-.4-.8-1.4z", shade),
        ]
    else:
        ay = -0.4 if step == 1 else 0.0
        out += [
            cpath(f"M19 {23.0+ay}q3 0 4 3l1 7-4 1-2-6z", shadow),
            cpath(f"M21.2 {32.3+ay}l3-.7.7 3.4-1 2-.6 1.2-1.7-.5-.8-1.2z", shade),
        ]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))

    # Near arm subtle breathing/resting shift
    if step == 1:
        out += [
            cpath("M10.5 24.4q-3.8-.8-4.5 2.5l-.4 5.4 4.4.8 1.8-6.8z", shirt),
            cpath("M6.0 32.0l4 .5-.4 3.8.3 1.5-.9 1.3-1.1-.1q-1.2.8-2.3-.7l-.3-2.3z", skin, line=1.0),
            cpath("M6.0 30.6l4.3.7", stroke=accent, line=1.35),
        ]
    elif step == 3:
        out += [
            cpath("M10.6 25.1q-3.6-.6-4.2 2.6l.2 5.2 4.4.6 1.2-6.4z", shirt),
            cpath("M7.0 32.6l3.8.4-.3 3.6-.8 1.6-1.2-.1q-1.2.7-2.2-.8l-.2-2.2z", skin, line=1.0),
            cpath("M6.8 31.2l4.2.6", stroke=accent, line=1.35),
        ]
    else:
        out += [
            cpath("M10.6 24.9q-3.8-1-4.6 2.4l-.7 5.5 4.4.9 2-7z", shirt),
            cpath("M5.7 32.5l4 .6-.5 3.9.4 1.5-.9 1.4-1.1-.1q-1.2.8-2.4-.7l-.3-2.4z", skin, line=1.0),
            cpath("M5.7 31l4.4.8", stroke=accent, line=1.35),
        ]

    out.append(adult_head(i, head_dy, happy=(step == 1), blink=blink))
    return "".join(out)


def adult_walk_frame(i, step):
    """4-frame full stride cycle with opposite arm-leg counter-swing and stride bounce."""
    skin, shade, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -0.85 if step in (1, 3) else 0.15
    out = [
        adult_back_hair(i, dy),
        walk_legs_4(shirt, shadow, step),
    ]
    # Far arm swings opposite to near arm
    if step == 0:
        out += [
            cpath("M18.8 23.4l4.6 2.6 2.4 3.6-2.6 1.6-4.4-4.6z", shadow),
            circ(25.2, 30.6, 1.7, shade, CREW_INK, 0.9),
        ]
    elif step == 2:
        out += [
            cpath("M18.5 23.8l-1.8 5.2-1.2 3.2 2.8.8 2.2-6.2z", shadow),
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
            cpath("M10 24.6q-3-.6-4.1 3L4 33l3.1 1.4 4-6z", shirt),
            cpath("M4.4 32.2l-1.5 3-1 2.2q.4 2.6 2.4 1.9l2.9-5.7z", skin, line=1.0),
        ]
    elif step == 2:
        out += [
            cpath("M10.4 24.8q-2.4.2-2.2 3.2l2.8 4.6 5.2 1.8 1.2-2.6-4.4-1.8-.8-3.4z", shirt),
            circ(17.2, 33.6, 1.85, skin, CREW_INK, 0.95),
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

    out.append(adult_head(i, dy))
    return "".join(out)


def adult_work_frame(i, step):
    """4-frame active work / repair / calibration loop."""
    skin, _, _, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    dy = 0.55 if step == 2 else (-0.3 if step == 1 else 0.0)
    out = [
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "squat" if step == 2 else "stand"),
    ]
    # Far arm operating panel/valve
    if step in (1, 2):
        fy = -1.8 if step == 1 else 0.8
        out += [
            cpath(f"M18 {23+dy}q3-.6 4 2l2 3 3-3 2 2-4 6-4-1-3-4z", shadow),
            cpath(f"M25 {28+fy}l1-3q-.8-2 1-2l.8 1q1.4-2 2.4-.8 1.3.8-.5 3.3l-2.1 2.4z", skin, line=1.0),
        ]
    else:
        out += [
            cpath(f"M18.6 {23.4+dy}q3-.2 3.8 2.4l1.6 4.8-3.4 1.0-2.0-5.2z", shadow),
        ]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))

    # Near arm + role tool (male 0/2/4 spanner torque, female 1/3/5 clipboard & stylus)
    arm_y = -1.6 if step == 1 else (1.2 if step == 2 else 0.0)
    out += [
        cpath(f"M10.5 {25.1+dy}q-3.7-.5-4.2 2.9l-.1 6.6 3.1 2 6.6-3.1-1.8-3.1-4.2 1.9 1.7-4.8z", shirt),
        cpath(
            f"M13.4 {30.7+arm_y*0.5}l3.3-1.5 1.1-2.1q1.2-.8 1.7.7l.1 1.2q2.7-.7 2.7.8.1 1.5-2.6 2.6L15 {34+arm_y*0.5}z",
            skin,
            line=1.0,
        ),
    ]
    if i in (0, 2, 4):
        tilt = -16 if step == 1 else (18 if step == 2 else 0)
        spanner = cpath(
            "M19.5 29.2l2.6-5.4q-1.8-2.5.8-4.1l.1 2.1 1.4.5 1.2-1.4q1.1 2.8-1.7 3.4l-2.7 5.4z",
            "#bac0a9",
            line=0.85,
        )
        out.append(f'<g transform="rotate({tilt} 20 29)">{spanner}</g>')
        if step == 2:
            out.append(rpath("M26.5 20.5l2.2-1.4m-1.4 3.2 2.5.3", stroke="#f5cb6c", line=1.0))
    else:
        pad_dy = -1.2 if step == 1 else (0.6 if step == 2 else 0.0)
        out += [
            cpath(f"M19.8 {29+pad_dy}l1.9-7.5 5.9 1.5-1.8 7.7z", accent_shadow, line=0.9),
            rpath(f"M22.5 {23.5+pad_dy}l3.3.8m-3.6 1.4 2.6.6", stroke="#e4cfaa", line=0.7),
        ]
        if step == 2:
            out.append(rpath("M18.5 26.5l4.8-1.8", stroke=accent, line=1.2))

    out.append(adult_head(i, dy, happy=(step == 3), blink=(step == 2)))
    return "".join(out)


def pair_frame_4(i, step):
    """4-frame warm Quarters pairing conversation."""
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.4 if step == 1 else (0.45 if step == 2 else 0.0)
    out = [
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "stand"),
    ]
    if step in (0, 1):
        lift = -1.4 if step == 1 else 0.0
        out += [
            cpath(f"M19 23.2l4.2-2.8 2.4{-4.2+lift} 2.5 1.2-2.8 {5.4-lift}-4.5 3.2z", shadow),
            circ(27.2, 16.8 + lift, 2.0, skin, CREW_INK, 0.95),
        ]
    else:
        out += [cpath("M19 23.5q3 0 3.8 2.8l.8 5.6-3.4.8-1.6-5.4z", shadow)]

    out.append(adult_torso(i, dy))
    out.append(toolbelt_or_strap(i, dy))
    out.append(adult_head(i, dy, happy=True, blink=(step == 2)))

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
    """4-frame dedicated training animation for each of the 7 SPECIAL stats."""
    if stat == "S":
        # 0: rack ready, 1: deep squat, 2: drive mid-press, 3: full overhead barbell press
        if step == 0:
            return training_frame(i, 0)
        if step == 1:
            return training_frame(i, 2)
        if step == 3:
            return training_frame(i, 1)
        # step 2: front-rack drive at collarbone height (face completely unobstructed!)
        skin, shade, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
        dy = -0.4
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

    if stat == "E":
        # Continuous 4-step cardio run: stride A -> pass A -> stride B -> pass B
        skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
        if step == 0:
            return stat_train_frame(i, "E", 1)
        if step == 2:
            return stat_train_frame(i, "E", 2)
        dy = 0.35
        leg_mode = "stand"
        out = [
            adult_back_hair(i, dy),
            walk_legs_4(shirt, shadow, step),
            cpath(f"M18.8 {23.6+dy}l3.6 3.4-2.2 2.0-2.6-3.2z", shadow),
            adult_torso(i, dy),
            adult_head(i, dy, blink=(step == 3)),
            cpath(f"M8.5 {11.2+dy}q7.5-2.0 15.2-.2", stroke="#e28d55", line=1.4) if i in (1, 3) else "",
            cpath(f"M10.2 {24.8+dy}q-3.2 0-3.4 2.8l.8 4.2 5.4-2.0-1.0-2.4-3.0 1.0z", shirt),
        ]
        return "".join(out)

    if stat == "A":
        # 0: crouch, 1: launch rise, 2: high tuck vault, 3: reflex lunge
        if step == 0:
            return stat_train_frame(i, "A", 0)
        if step == 2:
            return stat_train_frame(i, "A", 1)
        if step == 3:
            return stat_train_frame(i, "A", 2)
        # step 1: upward spring launch
        skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
        dy = -1.4
        return "".join([
            adult_back_hair(i, dy),
            walk_legs_4(shirt, shadow, 1),
            cpath(f"M19.0 {23.2+dy}l5.0-4.2 2.2 1.8-4.8 4.8z", shadow),
            adult_torso(i, dy),
            adult_head(i, dy, happy=True),
            cpath(f"M10.2 {24.6+dy}l-4.2-2.6-1.4 2.6 3.8 3.2z", shirt),
            circ(5.0, 23.6 + dy, 1.75, skin, CREW_INK, 0.9),
        ])

    # For P, I, C, L: 0 -> pose 0, 1 -> pose 1, 2 -> active accent/blink variant of pose 1/2, 3 -> pose 2
    if step == 0:
        return stat_train_frame(i, stat, 0)
    if step == 1:
        return stat_train_frame(i, stat, 1)
    if step == 3:
        return stat_train_frame(i, stat, 2)

    # step 2: distinct animated mid-action frame with glint/spark/wave!
    base = stat_train_frame(i, stat, 1 if stat in ("P", "I") else 2)
    if stat == "P":
        return base + rpath("M30.5 12.2l1.8-1.6m.4 3.8 2.2-.2", stroke="#aef7ea", line=1.0)
    if stat == "I":
        return base + rpath("M21.1 25.2l1.2-2.4 1.2 2.4 2.2.8-2.2.8-1.2 2.2-1.2-2.2-2.2-.8z", "#9ef7e8", CREW_INK, 0.6)
    if stat == "C":
        return base + rpath("M24.2 14.2q2.6-1.8 4.4.4m-3.2 2.8q2.6-1.4 4.2.8", stroke="#f3c677", line=1.0)
    # L apex coin gleam
    return stat_train_frame(i, "L", 1) + circ(26.5, 6.6, 1.3, "#fff6c4")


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
    dy = -0.45 if step == 1 else (0.25 if step == 3 else 0.0)
    hand_dy = -0.6 if step in (1, 2) else 0.0
    return "".join([
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "stand"),
        cpath(f"M19.2 {23.6+dy}q3.0.2 3.8 3.0l.8 5.8-3.4.8-1.6-5.8z", shadow),
        maternity_tunic(i, dy),
        adult_head(i, dy, happy=True, blink=(step == 2)),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.4 6.8 2.0 1.4-2.4-5.2-1.6.6-4.2z", shirt),
        circ(16.6, 34.4 + dy + hand_dy, 2.0, skin, CREW_INK, 0.95),
    ])


def preg_walk_frame(i, step):
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -0.5 if step in (1, 3) else 0.15
    far_swing = 1.6 if step == 0 else (-1.4 if step == 2 else 0.0)
    return "".join([
        adult_back_hair(i, dy),
        walk_legs_4(shirt, shadow, step),
        cpath(f"M19.2 {23.6+dy}q3.0.2 3.8 3.0l{0.8+far_swing*0.5} 5.6-3.4.8-1.6-5.6z", shadow),
        maternity_tunic(i, dy),
        adult_head(i, dy, happy=(step in (0, 2))),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.2 6.6 1.8 1.4-2.4-5.0-1.5.6-4.0z", shirt),
        circ(16.4, 34.2 + dy, 2.0, skin, CREW_INK, 0.95),
    ])


def preg_work_frame(i, step):
    skin, _, _, shirt, shadow, accent, accent_shadow = CREW_PALETTES[i]
    dy = -0.35 if step == 1 else (0.3 if step == 2 else 0.0)
    pad_y = -1.2 if step == 1 else (0.6 if step == 2 else 0.0)
    out = [
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "stand"),
        cpath(f"M19.2 {23.6+dy}l4.0 2.2 2.0 2.0-2.4 2.0-3.6-3.2z", shadow),
        cpath(f"M21.0 {28.8+pad_y}l1.8-6.8 5.4 1.4-1.6 7.0z", accent_shadow, line=0.9),
        rpath(f"M23.4 {23.8+pad_y}l2.8.7m-3.0 1.4 2.2.5", stroke="#e4cfaa", line=0.65),
        maternity_tunic(i, dy),
        adult_head(i, dy, happy=(step == 3), blink=(step == 2)),
        cpath(f"M10.2 {25.2+dy}q-3.4-.2-3.6 2.8l.8 5.2 6.6 1.8 1.4-2.4-5.0-1.5.6-4.0z", shirt),
        circ(16.4, 34.2 + dy, 2.0, skin, CREW_INK, 0.95),
    ]
    if step == 2:
        out.append(rpath("M20.2 25.8l3.8-1.2", stroke=accent, line=1.1))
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


def child_body_base(i, dy=0.0, alert=False, blink=False):
    _, _, _, shirt, _, _, accent_shadow = CREW_PALETTES[i]
    jumper = [
        cpath("M10.2 31.5l2.5-2.8 5.8-.5 2.7 2.8-.2 5.6.9 4.2-2.2 2.0-8.8-.2-1.6-2.0 1.0-5.5z", shirt),
        cpath("M12.2 29.0l.6 11.5m5.2-11.7-.4 11.7", stroke=accent_shadow, line=1.25),
        circ(12.8, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        circ(17.4, 33.4, 0.85, "#f3d285", CREW_INK, 0.55),
        cpath("M10.2 39.2h10.8", stroke="#5a5345", line=0.9),
    ]
    head_y = 11.4 + dy
    return (
        f'<g transform="translate(0 {dy})">'
        + "".join(jumper)
        + "</g>"
        + f'<g transform="translate(2.5 {head_y}) scale(0.84)">'
        + adult_back_hair(i, is_child=True)
        + adult_head(i, alert=alert, happy=(not alert), is_child=True, blink=blink)
        + "</g>"
    )


def child_idle_frame(i, step):
    skin, _, _, shirt, shadow, accent, _ = CREW_PALETTES[i]
    dy = -0.65 if step == 1 else 0.0
    out = [
        cpath("M11.0 41.2l4.8.6-.7 5.6-3.8-.2.5-4.5z", shadow),
        cpath("M9.6 47.2l4.8.4-.5 3.4H8.4q-1.2-1.3 1.2-2.8z", "#474c45"),
        cpath("M15.4 41.2l4.8-.3-.2 6.0h-4.2l-.4-4.5z", shirt),
        cpath("M16.0 47.4h4.5l1.6 1.8.2 1.8h-6.6z", "#50544a"),
        cpath(f"M18.8 {31.2+dy}q2.6-.2 3.2 2.2l1.2 4.2-2.8.8-1.6-4.5z", shadow),
        rect(20.6, 35.8 + dy, 5.2, 4.0, accent, CREW_INK, 0.9, 0.8),
        rpath(f"M21.8 {37.8+dy}h2.8", stroke="#fff6dc", line=0.8),
        child_body_base(i, dy=dy, blink=(step == 2)),
    ]
    if step == 3:
        # Playful little wave
        out += [
            cpath("M10.8 31.2l-3.6-2.4-1.2-3.4 2.4-.8 1.2 2.8 2.2 2.2z", shirt),
            circ(6.6, 24.8, 1.65, skin, CREW_INK, 0.9),
        ]
    else:
        out += [
            cpath(f"M10.8 {31.5+dy}q-2.8-.4-3.3 2.2l-.4 4.2 2.8.8 1.5-4.6z", shirt),
            circ(8.4, 38.6 + dy, 1.6, skin, CREW_INK, 0.9),
        ]
    return "".join(out)


def child_walk_frame(i, step):
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    dy = -0.9 if step in (1, 3) else 0.1
    out = [
        child_legs_4(shirt, shadow, step),
        cpath(
            f"M18.6 {31.0+dy}l{'3.8 2.6 1.5 3.0-2.4 1.2-2.9-4.2' if step in (0, 1) else '-1.2 4.4 2.4.8 1.6-4.0'}z",
            shadow,
        ),
        child_body_base(i, dy=dy),
    ]
    if step == 2:
        out += [
            cpath("M10.8 31.4q-2.0.2-1.8 2.6l2.4 3.4 3.4 1.2 1.0-2.2-2.8-1.2z", shirt),
            circ(15.2, 37.6, 1.6, skin, CREW_INK, 0.9),
        ]
    else:
        out += [
            cpath(f"M10.8 {31.5+dy}q-2.8-.2-3.5 2.4l-1.2 3.8 2.5 1.0 2.8-4.5z", shirt),
            circ(6.8, 38.2 + dy, 1.6, skin, CREW_INK, 0.9),
        ]
    return "".join(out)


def evade_row_frame(i, step):
    """0..1: child fire-evade crouch breathe; 2..3: pregnant fire-evade shield breathe."""
    skin, _, _, shirt, shadow, _, _ = CREW_PALETTES[i]
    if step in (0, 1):
        crouch = 2.2 if step == 0 else 2.65
        return "".join([
            cpath("M10.4 42.6l5.0.5-1.5 4.2-3.5-.2.6-3.5z", shadow),
            cpath("M8.8 47.4l4.8.4-.4 3.2H7.6q-1.2-1.4 1.2-2.8z", "#474c45"),
            cpath("M15.4 42.4l5.2-.3.8 4.5-4.4.2-.8-3.5z", shirt),
            cpath("M16.2 47.6h4.6l1.6 1.6.2 1.8h-6.8z", "#50544a"),
            cpath(f"M18.8 {32.8+(crouch-2.2)}l3.6-3.8.8-4.5 2.4.8-.8 5.4-4.0 4.2z", shadow),
            circ(24.0, 24.4 + (crouch - 2.2), 1.7, skin, CREW_INK, 0.9),
            child_body_base(i, dy=crouch, alert=True, blink=(step == 1)),
            cpath(f"M10.8 {33.2+crouch}q-3.2-.4-3.6 2.2l1.2-6.2 2.6-.6.8 4.6z", shirt),
            circ(9.2, 27.6 + crouch, 1.8, skin, CREW_INK, 0.9),
        ])
    dy = 0.8 if step == 2 else 1.25
    return "".join([
        adult_back_hair(i, dy),
        adult_legs(shirt, shadow, "squat"),
        cpath(f"M19.2 {24.2+(dy-0.8)}l4.2-3.5 1.6-4.8 2.6.9-1.8 5.8-4.5 4.0z", shadow),
        circ(26.4, 16.4 + (dy - 0.8), 2.0, skin, CREW_INK, 0.95),
        maternity_tunic(i, dy),
        adult_head(i, dy, alert=True, blink=(step == 3)),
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
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">\n'
            + "\n".join(cells)
            + "\n</svg>\n"
        )
        (OUT / f"person-{i}-anim.svg").write_text(svg, encoding="utf-8")


if __name__ == "__main__":
    generate_anim_sheets()

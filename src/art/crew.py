"""Original 32 × 54 character plates. Frame order: standing, working, walking."""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2]/"public/assets/art"
INK="#303535"


def path(d,fill="none",stroke=INK,line=1.25):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{line}" stroke-linecap="round" stroke-linejoin="round"/>'


def ell(x,y,rx,ry,color):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{color}"/>'


# skin, blush/shadow, hair, coverall, shaded fabric, accent, accent shade
palettes=[
    ("#c99067","#ab7051","#4a3d34","#728e85","#536c65","#eab860","#ba8b46"),
    ("#bb8161","#975e49","#534039","#cc8b70","#9c6455","#c1c3a8","#829b8b"),
    ("#e1ac85","#bc8867","#494441","#6d9eae","#517b87","#aac4ae","#779a90"),
    ("#8b5e4c","#724b40","#413833","#b9a1b0","#877786","#eac188","#c29a68"),
    ("#d5a47c","#b78262","#9c9b8b","#96a074","#697951","#c8886b","#a16c57"),
    ("#c99370","#a57154","#4b3c34","#c69d62","#96794f","#84ad9e","#628e85")
]


def frame(i, pose):
    skin,shade,hair,shirt,shadow,accent,accent_shadow=palettes[i]
    out=[]
    # Hair worn below the collar is behind the shoulders (female looks 1, 3, 5).
    if i==1:
        out += [path("M10 13q-6-1-7 3t2 5q2 3-1 6 7 0 8-6z",hair)]
    if i==3:
        out += [path("M8 9q-5 2-3 6-4 3-.5 5-1 4 4 5l6-4 2-10z",hair)]
    if i==5:
        out += [path("M9.6 13.4q-4.8.5-5.3 4.3-.5 3.1 2.1 4.6-1.1 2.9 2.5 3.3 3.1-.7 3.3-5.2z",hair),
                path("M5.6 21.4h3.2l-.3 1.7H5.4z","#d97b66",line=.75)]
    # Weight settles on the back leg; a forward stride moves both boots.
    if pose==2:
        out += [path("M10 37l6 1-2 6-5 5-3-2 4-6z",shadow),
                path("M7 45l4 3-3 3-5-.5q-1-3 2-3z","#454b45"),
                path("M15 37l6-1 2 7 4 4-3 3-6-5z",shirt),
                path("M22 48l4-2 2 2 2 1-.2 2-6 .4z","#51544a")]
    else:
        out += [path("M10 36l7 1-1 8-2 4-5-.4 1-6z",shadow),
                path("M9 46l6 .6-.7 4H7.2q-1.6-1.6 1.5-3.2z","#494b44"),
                path("M15 36l7-.4-.5 7-.1 6h-5l-1-6z",shirt),
                path("M16.3 46.7h5.1l1.3 1.7 2 .7.2 1.9h-8.8z","#4b4e46")]
    # Far sleeve and forearm behind the ribcage.
    if pose==1:
        out += [path("M18 23q3-.6 4 2l2 3 3-3 2 2-4 6-4-1-3-4z",shadow),
                path("M25 28l1-3q-.8-2 1-2l.8 1q1.4-2 2.4-.8 1.3.8-.5 3.3l-2.1 2.4z",skin)]
    else:
        out += [path("M19 23q3 0 4 3l1 7-4 1-2-6z",shadow),
                path("M21.2 32.3l3-.7.7 3.4-1 2-.6 1.2-1.7-.5-.8-1.2z",shade)]
    out += [path("M8.5 25l3.2-3.7 6.9-.7 3.4 3.6-.1 7.6 1.4 5.8-2.8 3.1-11-.4-2-2.5 1.7-7.4z",shirt),
            path("M9.7 26l3.4-2.6-.6 8.7 1.1 6.8-4.3-.5-.8-1.4 1.2-7.3z",shadow,stroke="none"),
            path("M9 35.1l12.8-.2.4 2.1-13.8.2z","#5a5547",line=.8),
            path("M16.3 34.9h3v2.4h-3z","#c6b38a",line=.6),
            path("M12.1 20.1l.2 3.7 4.4 2.2 2.7-3.5-.7-3z",shade),
            path("M11.1 22l5.6 3.1-2.4 2-3.8-3.7zm8.2-.7-2.6 3.8 2.6 1.1 2-3.2z",accent,line=.9),
            path("M17.2 26.6l-.1 7",stroke=INK,line=.55),
            path("M18.6 28.3h2.6v2.3h-2.9z",accent,line=.65)]
    # A toolbelt accessory gives each role a silhouette even with a small render size.
    if i in [0,2,4]:
        out += [path("M9 34.6h3.2l.3 4.4-3.7.2z",accent_shadow,line=.8)]
    else:
        out += [path("M10.7 23l2.2 13.4 2.2-.1-2.2-12z",accent_shadow,line=.7)]
    # Forward arm is deliberately different in each animation silhouette.
    if pose==1:
        out += [path("M10.5 25.1q-3.7-.5-4.2 2.9l-.1 7 3.1 2 6.6-3.3-1.8-3.2-4.2 2 1.7-5z",shirt),
                path("M13.4 30.7l3.3-1.5 1.1-2.1q1.2-.8 1.7.7l.1 1.2q2.7-.7 2.7.8.1 1.5-2.6 2.6L15 34z",skin,line=1)]
        if i in [0,2,4]:
            # Polished spanner
            out += [path("M19.5 29.2l2.6-5.4q-1.8-2.5.8-4.1l.1 2.1 1.4.5 1.2-1.4q1.1 2.8-1.7 3.4l-2.7 5.4z","#bac0a9",line=.8)]
        else:
            out += [path("M19.8 29l1.9-7.5 5.9 1.5-1.8 7.7z",accent_shadow,line=.9),
                    path("M22.5 23.5l3.3.8m-3.6 1.4 2.6.6",stroke="#e4cfaa",line=.65)]
    elif pose==2:
        out += [path("M10 24.6q-3-.6-4.1 3L4 33l3.1 1.4 4-6z",shirt),
                path("M4.4 32.2l-1.5 3-1 2.2q.4 2.6 2.4 1.9l2.9-5.7z",skin,line=1)]
    else:
        out += [path("M10.6 24.9q-3.8-1-4.6 2.4l-.7 5.5 4.4.9 2-7z",shirt),
                path("M5.7 32.5l4 .6-.5 3.9.4 1.5-.9 1.4-1.1-.1q-1.2.8-2.4-.7l-.3-2.4z",skin,line=1),
                path("M5.7 31l4.4.8",stroke=accent,line=1.35)]
    # Three-quarter face: larger left cheek, a distinct ear and a tiny outside nose.
    out += [path("M8.4 11.5Q8 5.4 15.1 4.7q7-.8 9.4 5.3l-.2 3.9 1.8 2.2q.5 1.2-1.7 1.6l-.4 2.1q-1 3.6-7.1 3.4l-4.8-1.6-2.6-3.9q-3-.3-3.1-3.2-.2-2 2-2z",skin),
            path("M9.5 15.5q-.2-2-1.4-1.5m4.2 5.8q2.2 2.5 5.8 2.5",stroke=shade,line=.9)]
    if i in [1,3,5]:
        out += [ell(14.5,17.3,1.4,.8,"#e08b7866")]
    # Hair, outdoor caps, welding goggles and spectacles are separate silhouettes.
    if i==0:
        out += [path("M8.3 14.6l-1-3.6 2.9-3 2.1 4.1-2.2.3-.4 3.9z",hair),
                path("M6.2 11.9q-.4-7.4 6.3-9.1l2-.5q7.5-.9 9.8 6.5l2.9 1.2-.2 2.2-12.2-.3-7.7 1.5z",accent),
                path("M11 10.7q-.1-5.5 2.8-8.1l2.3-.1q-1.9 4.5-1 7.6z","#f4c979",line=.65),
                path("M6.5 11.9l9-1.7 11 .5",stroke=accent_shadow,line=1.1)]
    elif i==1:
        out += [path("M7.3 13.2q-2-6 3-9.6 6-4.3 12.8 1.1l1.6 5.7q-4-1-6-4.2-4 4.3-8 5l-.1 3.7-2-.3-.2-1.6z",hair),
                path("M9 6.8q6-5.8 12.5-1.1",stroke=accent,line=1.9),
                ell(9.4,17.7,.85,.95,"#e8bd75")]
    elif i==2:
        out += [path("M7.6 13.4l-1-5.8q2-5.2 8-5.4 6-1 9.6 3.9l-.9 2.5-4 1.4-2-.8-4 2.4-.9 2.5-1.6-.5-.6-1.5z",hair),
                path("M6.6 9.8q1-6.9 7.9-7.8 6.8-1.2 9.2 4.6l4.1.6.7 1.4-6.4 1.5-6.4-1.2-7.8 2.3z",accent),
                path("M17.2 8.2l6.7-1.2 3.6.8",stroke=accent_shadow,line=.85)]
    elif i==3:
        out += [path("M6.6 12.5q-3.4-3 .2-6.2-.2-3.6 3.3-3.1 2.5-3.4 5.6-1.8 3.4-1.9 5.3.8 4.4-.1 4.1 3.5 2.8 2.6-.6 5.5-1.7 1.1-3.2-1.1-2.1 2-4.2-.7-1.3 3.3-4.3 2.1-.2 2.6-2.3 2.9l-1.3-1.9z",hair),
                path("M6.4 8.1q2.3-1.8 4.1-1.4m7.1-2q2.1-.8 3.4.6",stroke="#695344",line=.8)]
    elif i==4:
        out += [path("M6.4 13.4l.3-5.2-1.4-.3L8 4.6l2.7-.7-.8-1.4q4.3-2.3 7.1-.8l4 .3-.3 1.4q3.8-1 5 2.3l-2 1.8q-4.5.7-7.5 2.1l-4.6 2.4-1.3 4.5-1.4-.3-.1-2.7z",hair),
                path("M16.4 19.4q1-2 4.2-1.2l1.3-.4 2 1.8-2.4-.2-1.2.6-1.9-.6z",hair,line=.65)]
    else:
        out += [path("M7.3 13l-.6-4.1q0-7 8.5-7 8.8.1 9.4 6.1l-4.5 2.1-1.7-.5-4.8 2.7-1.4 5.2-2.6-.5-.3-3.2z",hair),
                path("M6.6 9.3q1-5 6.1-6.7l-.3-1.4 5-.2.2 1.6q5.3-.1 7.1 4.7l-.3 2.6-8-.9-9.2 3.2z",accent),
                path("M7 9.6l8.6-3.2 8.6.2.2 2-8.1.4-9 2.9z","#5b6c62",line=.75),
                path("M14.5 6.7l4-.9 1.1 3-4 .9zm5.6-1 3.5.1.6 2.7-3.2.4z","#b8d0be",line=.8),
                ell(9.4,17.6,.85,.9,"#e89a7e")]
    if i not in [3,5]:
        out += [path("M15.2 12.8l2.9-.5m3.4-.6 1.7-.1",stroke=hair,line=.85)]
    if i in [1,2,3,5]:
        out += [path("M15.7 19.1q2.3 2.5 5.1.3",stroke="#784f40",line=.85)]
    elif i==0:
        out += [path("M16.9 19.4q2.7 1.5 5 .1",stroke="#784f40",line=.85)]
    if i==4:
        out += [path("M12 14l2.2-.2m.6-.7 4-.2.3 2.5q-2.8 2-4.2-.2zm4.4 1 1.6-.3m0-1.3 3.2.1.2 1.9q-1.6 1.8-3 .1z","none","#57574e",.8)]
    if i in [1,3,5]:
        out += [path("M16.5 14.2l-.9-.4m7.6-.2.8-.4",stroke=INK,line=.65)]
    out += [ell(17.1,14.7,.79,1.16,INK),ell(22.7,14,.63,1.02,INK)]
    return ''.join(out)


for index in range(len(palettes)):
    poses=[frame(index,pose) for pose in range(3)]
    def svg(w,content):
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="54" viewBox="0 0 {w} 54">{content}</svg>'
    (OUT/f"person-{index}.svg").write_text(svg(32,poses[0]))
    strip=''.join(f'<g transform="translate({32*pose} 0)">{art}</g>' for pose,art in enumerate(poses))
    (OUT/f"person-{index}-poses.svg").write_text(svg(96,strip))

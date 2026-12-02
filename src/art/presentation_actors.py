"""Select production poses and shapes from the pinned, authored character-renderer atlas."""
import json
import re
import subprocess
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
SOURCE = "7869df763d2aaa7bdb3355fef9abad8bdd8420dc:candidates/character-renderer/"
ART = ROOT / "public/assets/art/presentation-v2-actors.svg"
CODE = ROOT / "src/presentation/actors"


def read(path):
    return subprocess.check_output(["git", "show", SOURCE + path], cwd=ROOT).decode()


catalog = json.loads(read("catalog.json"))
atlas = ET.fromstring(read("assets/parts.svg"))
ET.register_namespace("", "http://www.w3.org/2000/svg")
by_position = {(int(p.get("x")), int(p.get("y"))): p for p in atlas}
atlas.clear()
items = {"wp-switchback", "wp-coil-vine", "wp-drum-caster", "coat-surveyor", "coat-night"}
plates = {}
x = y = row_height = 0
for name, (old_x, old_y, width, height) in catalog["parts"].items():
    if not (name in items or name in {"leg0", "boot0", "spray"} or
            re.fullmatch(r"(torso|hair|back|arm|sleeve|hand)[0-5]", name) or
            re.fullmatch(r"face([0-5])-\1", name) or name.startswith("tool-") and name != "tool-lamp"):
        continue
    if x + width + 2 > 384:
        x, y, row_height = 0, y + row_height + 2, 0
    plate = by_position[(old_x, old_y)]
    plate.set("x", str(x))
    plate.set("y", str(y))
    plate.set("id", name)
    atlas.append(plate)
    plates[name] = [x, y, width, height]
    x += width + 2
    row_height = max(row_height, height)

# The shipping work gloves change only the hands. Keep the same wrist/finger sockets.
hand = ET.fromstring('<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7" viewBox="0 0 7 7">'
                     '<path d="M1 2 3 1l2 .5.8 2-.6 2.1-2.5.4-1.5-1Z" fill="#b08350" '
                     'stroke="#303b38" stroke-width="1"/><path d="m2 2.4 3 .7" fill="none" '
                     'stroke="#ece0a6" stroke-width="1.1"/></svg>')
hand.set("id", "gloves")
hand.set("x", "0")
hand.set("y", str(y + row_height + 2))
atlas.append(hand)
plates["gloves"] = [0, y + row_height + 2, 7, 7]
height = y + row_height + 9
atlas.set("width", "384")
atlas.set("height", str(height))
atlas.set("viewBox", f"0 0 384 {height}")
ART.write_bytes(ET.tostring(atlas, encoding="utf-8") + b"\n")
(CODE / "plates.json").write_text(json.dumps(plates, indent=2) + "\n")

# rigid.py : how far, in the gun's own pixels, its sight and the gun under it stand below their places in each frame
# fired. Frames where it is not aimed are left out.
import json
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.dirname(os.path.abspath(__file__)) + "/../out/"
with open(f"{OUT}rg-run.json") as run:
    capture = json.load(run)
model = capture["model"]
arcs = capture.get("arcs")
sights = ("iron", "dot", "optic", "scope") if model == "solstice" else ("iron", "dot", "optic")
if arcs:
    sights = ("iron",)


def handgun_error(arc, shown, own, x, y):
    # Each impulse both lifts and turns the handgun. Track the iron and
    # receiver independently against the shared wrist motion in source pixels.
    cx, cy = arc["from"]
    a, b = arc["a"], arc["b"]
    u = np.rint(arc["x"] + a * (x - cx) - b * (y - cy)).astype(int)
    v = np.rint(arc["y"] + b * (x - cx) + a * (y - cy)).astype(int)
    return np.abs(shown[v, u] - own).mean(), round(arc["y"] - cy)


bad = 0
for sight, name in enumerate(sights):
    aimed = np.array(json.load(open(f"{OUT}rg-{sight}.json")), np.uint8).reshape(108, 192, 4)
    solid = aimed[..., 3] > 250
    rows = np.nonzero(solid[:, 80:112].any(1))[0]
    moved = []
    for i in range(13):
        frame = Image.open(f"{OUT}rg-{sight}-{i}.png").convert("RGB")
        shown = np.array(frame.resize((192 * 5, 108 * 5), 0), int)[2::5, 2::5]
        best = []
        for low, high in ((rows[0], min(rows[0] + 12, 66)), (76, 95) if arcs else (86, 101)):
            part = solid.copy()
            part[:low] = 0
            part[high:] = 0
            part[:, :76] = 0
            part[:, 117:] = 0
            y, x = np.nonzero(part)
            own = aimed[y, x, :3].astype(int)
            if arcs:
                best.append(min(handgun_error(arc, shown, own, x, y) for arc in arcs))
            else:
                best.append(min((np.abs(shown[np.clip(y + d, 0, 107), x] - own).mean(), d) for d in range(-2, 7)))
        # Otherwise it is reloading, or at the hip after.
        if max(error for error, _ in best) < 40:
            moved.append(tuple(d for _, d in best))
    apart = sum(top != foot for top, foot in moved)
    fired = sum(foot != 0 for _, foot in moved)
    bad += apart
    print(name, "sight/gun", " ".join("%d/%d" % m for m in moved), "| moved in", fired, "frames, apart in", apart)
    if fired < 3:
        bad += 1
        print("TOO FEW FRAMES FIRED TO TELL")
    elif (arcs or model in ("solstice", "sickle")) and len(set(moved)) < 2:
        bad += 1
        print("NO CHANGE IN SIGHT AND GUN POSITION")
sys.exit(bool(bad))

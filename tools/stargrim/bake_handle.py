"""Level the carrying handle on Barrage's barrel. ChatGPT's cels show it sloping down toward the eye while the gun is
held ready, fired and turned to load, so there it becomes the level one of the turned gun, as much shorter as it was.
derive_armory runs this in the pinned environment: bake_handle.py atlas.json out.json"""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_barrage import Atlas, Sheet  # noqa: E402

TURNED, LEVEL, PLAIN = 28, (121, 74, 143, 78), slice(8, 12)  # the cel with a level grip, where, and columns to spare
POST = (128, 66)  # the grip's corner over its post while the gun rests
KICK = ((0, -1), (1, -2), (1, -3), (2, -2), (2, -1), (1, -1), (0, -1), (0, 0), (0, 1), (0, 0))  # the gun, cel by cel
TURN = {0: (0, 0), 1: (-1, 0), 2: (-2, -5), 52: (-1, -5), 53: (-1, -2), 54: (0, -1), 55: (0, 0)}  # as it loads
DEEP = (4, 8, 9)  # how far down the sloping grip reaches over its post, along it and at its end
CLEAR = {2: (4, 7, 6), 52: (4, 6, 5), 53: (4, 7, 7)}  # and no farther where the rear sight stands behind it


def level(art, grip, x, y, deep):
    """`art` with `grip` in place of the sloping one whose corner is at x, y."""
    out = art.copy()
    for (start, end), rows in zip(((-1, 5), (5, 14), (14, 19)), deep, strict=True):
        out[y:y + rows, x + start:x + end] = 0
    h, w = grip.shape[:2]
    out[y:y + h, x:x + w] = np.where(grip[..., 3:] > 0, grip, out[y:y + h, x:x + w])
    return out


def draw(data):
    atlas, sheet = Atlas(data), Sheet(len(data["at"]))
    view = data["views"]["Barrage"]
    x, y, right, foot = LEVEL
    grip = np.delete(atlas.cel(view["reload"]["cells"][TURNED])[y:foot, x:right], PLAIN, 1)

    def levelled(tile, dx, dy, deep=DEEP):
        i, left, top, *belt = tile
        return [sheet.add(level(atlas.tile(i), grip, POST[0] + dx - left, POST[1] + dy - top, deep)), left, top, *belt]

    view["held"] = levelled(view["held"], 0, 0)
    for shot, moved in zip(view["fire"]["frames"], KICK, strict=True):
        shot[4] = levelled(shot[4], *moved)
    for c, moved in TURN.items():
        view["reload"]["cells"][c] = levelled(view["reload"]["cells"][c], *moved, CLEAR.get(c, DEEP))
    places, png = sheet.page(len(data["atlases"]))
    data["at"] += places
    data["atlases"].append(png)
    return data


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as file:
        atlas_ = json.load(file)
    with open(sys.argv[2], "w", encoding="utf8") as file:
        json.dump(draw(atlas_), file, separators=(",", ":"))

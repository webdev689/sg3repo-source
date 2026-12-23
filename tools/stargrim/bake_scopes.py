"""Take the black out from round the two sniper scopes painted on it, Rouge's and Longwatch's, so that the world shows
there, as it does round Oracle's and Solstice's; the game puts it out of focus.
derive_armory runs this in the pinned environment: bake_scopes.py atlas.json out.json"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_barrage import Atlas, Sheet  # noqa: E402

W, H = 192, 108
y, x = np.mgrid[:H, :W]
# Longwatch's tyre is black between its teeth, and so are the stems of its two side knobs. Those stay.
SOLID = {"Rouge": np.zeros((H, W), bool),
         "Longwatch3": (np.hypot(x - 96, y - 54) < 58.6) | (abs(y - 54) < 10) & (abs(x - 96) < 56)}


def opened(a, solid):
    """The cel with nothing where its corners' one colour reaches, but for the scope's own `solid` parts."""
    out = Image.fromarray(a).copy()  # a picture that shares the array's memory cannot be filled
    for corner in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)):
        ImageDraw.floodfill(out, corner, (0, 0, 0, 0))
    return np.where(solid[..., None], a, np.array(out))


def draw(data):
    atlas, sheet = Atlas(data), Sheet(len(data["at"]))
    for name, solid in SOLID.items():
        view = data["views"][name]
        for clip in (view["rest"], view["aim"]):
            clip["cells"] = [sheet.tile(opened(atlas.cel(tile)[:H], solid)) for tile in clip["cells"]]
    places, png = sheet.page(len(data["atlases"]))
    data["at"] += places
    data["atlases"].append(png)
    return data


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as file:
        atlas_ = json.load(file)
    with open(sys.argv[2], "w", encoding="utf8") as file:
        json.dump(draw(atlas_), file, separators=(",", ":"))

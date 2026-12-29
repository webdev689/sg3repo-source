"""Draw the shared sheets from the supply, cargo and field goods models.

The models are marched by the ordnance weapons' workshop, `ordnance_solids.cjs.in`, so every item shares its light and
its pixels. `client/src/platform/loot.ts` finds an item's cell by the same order.
"""

import json
from pathlib import Path
import struct
import subprocess
import zlib

from derive_raum import PNG, chunk

PACKS = ()
HERE = Path(__file__).resolve().parent
SIDE = 48
# Each pixel is this many wide and high in the picture, so a page or the HUD brings it down smoothly to any size and
# its pixels stay even.
TIMES = 4
GRADED = ("medkit", "ammo", "repair", "inferno", "vortex")
ITEMS = ("credits", "alloy", "shards", "frag", "weapon", *GRADED)
# Each cell of the sheet, left to right: its item and its grade.
CELLS = [(name, grade) for name in ITEMS for grade in range(3 if name in GRADED else 1)]
GOODS = ("material", "highGrade", "anomalous", "wire", "coil", "lens", "regulator", "archive", "prism", "relic", "core",
         "dusk", "glacier", "solar", "grip", "laser", "dot", "optic", "scope", "extended", "light")
CELLS.extend((name, 0) for name in GOODS)


# Keep each sheet below 8192 pixels wide. The HUD and the stands need only the first.
SPLIT = len(CELLS)
FINDS = ("rationTin", "enamelMug", "playingCards", "workLamp", "harmonica", "fieldCompass", "pocketRadio", "wristwatch",
         "surveyCamera", "brassTelescope", "bentPlate", "cableBundle", "crackedVisor", "deadBattery", "burntBoard",
         "seizedMotor", "brokenPump")
CELLS.extend((name, 0) for name in FINDS)


def sheet(cells=CELLS):
    """The cells side by side, as rows of red, green, blue and alpha."""
    files = ("ordnance_solids.cjs.in", "items.cjs.in", "cargo_items.cjs.in", "field_goods.cjs.in")
    parts = [(HERE / name).read_text(encoding="utf-8") for name in files]
    parts.append(f"main({json.dumps(cells)});")
    return subprocess.run(["node", "--permission", "--input-type=commonjs", "-"], input="\n".join(parts).encode(),
                          stdout=subprocess.PIPE, check=True).stdout


def png(cells):
    pixels, wide = sheet(cells), len(cells) * SIDE
    # A row that repeats the one above it is stored as no change from it.
    repeats = (b"\2" + bytes(wide * TIMES * 4)) * (TIMES - 1)
    rows = b"".join(
        b"\0" + b"".join(pixels[at + x:at + x + 4] * TIMES for x in range(0, wide * 4, 4)) + repeats
        for at in range(0, len(pixels), wide * 4))
    header = struct.pack(">II5B", wide * TIMES, SIDE * TIMES, 8, 6, 0, 0, 0)
    return PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


def derive(_stage):
    return {"icons.png": png(CELLS[:SPLIT]), "finds.png": png(CELLS[SPLIT:])}

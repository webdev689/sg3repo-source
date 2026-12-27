"""Pack the pictures ordnance.cjs drew for the mission: `ordnance.py out ../stargrim`.

Every different picture lies once on one sheet, 512 wide, in `ordnance_sheets.txt`: three planes, a byte a pixel each
(what it is and its tone, where it lies on its gauge, how fire lights it), 255 all through where nothing is. A picture
of something turning in a gun at rest keeps only the box that differs from it. `ordnance_cels.json` says where each
picture lies, on the sheet and on the view, and where its marks are. The guns' side views (inventory.cjs) go into
`ordnance_icons.txt`, beside the pack's. Prettier then lays the table out: `npx prettier --write ordnance_cels.json`.
"""

import base64
import json
import lzma
from pathlib import Path
import sys

from PIL import Image

GUNS = ("Gatling", "Flamethrower", "Lobber")
WIDE = 512
CLEAR = b"\xff\xff\xff"
# What a turning part's picture is laid over.
REST = {"spin": "ready", "turn": "ready", "brace": "aim"}


def rest_of(name):
    return REST.get(name.rstrip("0123456789"))


def opened(made):
    x, y, w, h = made["box"]
    raw = base64.b64decode(made["px"])
    return x, y, w, h, [raw[3 * w * j:3 * w * (j + 1)] for j in range(h)]


def patch(cel, under):
    """The box of `cel` in which it differs from `under`, which has the same outline."""
    x, y, w, h, rows = cel
    if under[:4] != (x, y, w, h):
        raise ValueError("a turning part changed the gun's outline")
    differs = [(i, j) for j in range(h) for i in range(w) if rows[j][3 * i:3 * i + 3] != under[4][j][3 * i:3 * i + 3]]
    left, right = min(i for i, _ in differs), max(i for i, _ in differs) + 1
    top, foot = min(j for _, j in differs), max(j for _, j in differs) + 1
    return x + left, y + top, right - left, foot - top, [row[3 * left:3 * right] for row in rows[top:foot]]


def packed(drawn):
    """The sheet's planes, one after another, its height, and each gun's part of the table."""
    pieces, table = {}, {}
    for name, gun in drawn.items():
        made = gun["made"]
        ports = {cel: one["port"] for cel, one in made["skin"].items() if not rest_of(cel)}
        table[name] = {"ms": gun["ms"], "full": gun["full"], "cels": {hand: {} for hand in made}, "ports": ports}
        for hand, all_ in made.items():
            whole = {cel: opened(one) for cel, one in all_.items()}
            for cel, one in whole.items():
                x, y, w, h, rows = patch(one, whole[rest_of(cel)]) if rest_of(cel) else one
                pieces.setdefault((h, w, b"".join(rows)), []).append((table[name]["cels"][hand], cel, x, y))
                table[name]["cels"][hand][cel] = None
    x = y = row = 0
    laid = []
    for key in sorted(pieces, key=lambda k: (-k[0], -k[1], k[2])):
        h, w, _ = key
        if x + w > WIDE:
            x, y, row = 0, y + row, 0
        laid.append((x, y, key))
        for cels, cel, left, top in pieces[key]:
            cels[cel] = [x, y, w, h, left, top]
        x, row = x + w, max(row, h)
    high = y + row
    page = bytearray(CLEAR * (WIDE * high))
    for x, y, (h, w, raw) in laid:
        for j in range(h):
            at = 3 * ((y + j) * WIDE + x)
            page[at:at + 3 * w] = raw[3 * w * j:3 * w * (j + 1)]
    return b"".join(page[plane::3] for plane in range(3)), high, table


def lines(data):
    code = base64.b64encode(lzma.compress(data, preset=9 | lzma.PRESET_EXTREME)).decode()
    return [code[i:i + 120] for i in range(0, len(code), 120)]


def side(path):
    """A picture as a block of the icons' text: its size, its colours, and which of them each pixel is."""
    image = Image.open(path).convert("RGBA")
    pixels = [p if p[3] else (0, 0, 0, 0) for p in image.get_flattened_data()]
    colours = sorted(set(pixels))
    head = f"{image.width} {image.height}\n" + " ".join(bytes(c).hex() for c in colours)
    return "\n".join([head, *lines(bytes(map(colours.index, pixels)))])


if __name__ == "__main__":
    source, out = map(Path, sys.argv[1:])
    drawn = {name: json.loads((source / "ordnance" / f"{name.lower()}.json").read_text()) for name in GUNS}
    data, high, table = packed(drawn)
    (out / "ordnance_sheets.txt").write_text("\n".join([f"{WIDE} {high}", *lines(data)]) + "\n")
    first = drawn[GUNS[0]]
    cels = {"ramp": first["ramp"], "hands": first["hands"], "guns": table}
    (out / "ordnance_cels.json").write_text(json.dumps(cels))
    icons = out / "ordnance_icons.txt"
    blocks = dict(block.split(" ", 1) for block in icons.read_text().strip().split("\n\n"))
    for name in GUNS:
        for size, wide in (("", 128), ("Small", 64)):
            blocks[name + size] = side(source / "inventory" / name.lower() / f"0-0-0-0-{wide}.png")
    icons.write_text("\n\n".join(f"{name} {block}" for name, block in blocks.items()) + "\n")
    print(f"{WIDE} by {high}, {len(data):,} bytes")

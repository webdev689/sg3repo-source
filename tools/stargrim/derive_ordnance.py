"""The ordnance weapons in the hands, their side views and the Ordnance Pack's, and the game's own soldier with the
Flamethrower or the Lobber (`ordnance_soldier.py`).

The gun kit drew the weapons from their models (`tools/guns/ordnance.cjs`). `ordnance_sheets.txt` holds every picture
of them in the hands as what each pixel is, `ordnance_cels.json` where each lies and where its marks are, and
`ordnance_icons.txt` the side views, each a block: its name, its size, its colours and its pixels.
"""

from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor
import json
import lzma
from pathlib import Path
import struct
import zlib

from derive_drill import sheets
from derive_raum import PNG, chunk
import ordnance_soldier

PACKS = ("master", "motion")
HERE = Path(__file__).resolve().parent
WEAPONS = ("Gatling", "Flamethrower", "Lobber")


def side_views():
    """Each side view's name, width, height and pixels, red, green, blue and alpha."""
    for name, (wide, high, colours, pixels) in sheets(HERE / "ordnance_icons.txt").items():
        yield name, wide, high, b"".join(colours[p] for p in pixels)


def arms():
    """A table and what it speaks of: the sheet's three planes, then the side views."""
    size, *code = (HERE / "ordnance_sheets.txt").read_text(encoding="utf-8").split("\n")
    views = list(side_views())
    table = {"page": [int(side) for side in size.split()], "icons": [view[:3] for view in views],
             **json.loads((HERE / "ordnance_cels.json").read_text(encoding="utf-8"))}
    head = json.dumps(table, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    planes = lzma.decompress(b64decode("".join(code)))
    return zlib.compress(b"".join([struct.pack("<I", 4 + len(head)), head, planes, *(view[3] for view in views)]), 9)


def icons():
    """The weapons' side views, one under the other, for the vessel's screen."""
    views = {name: (wide, pixels) for name, wide, _, pixels in side_views()}
    rows = b"".join(b"\0" + pixels[at:at + wide * 4] for wide, pixels in map(views.get, WEAPONS)
                    for at in range(0, len(pixels), wide * 4))
    header = struct.pack(">II5B", 128, len(rows) // 513, 8, 6, 0, 0, 0)
    return PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


def derive(stage):
    with ThreadPoolExecutor(max_workers=2) as pool:
        held, worn = pool.submit(arms), pool.submit(ordnance_soldier.derive, stage)
        return {"arms.bin": held.result(), **worn.result(), "icons.png": icons()}

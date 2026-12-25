"""Unpack the Repair Drill's two sheets, the drill and the hand that holds it, which `drill_sheets.txt` holds.

The gun kit drew them from a model of the drill. Each block of the text is a sheet: its name, its size, its colours and
its pixels. `client/src/mission/arms/repairTool.ts` says which cell is which.
"""

from base64 import b64decode
import lzma
from pathlib import Path
import struct
import zlib

from derive_raum import PNG, chunk

PACKS = ()
SHEETS = Path(__file__).resolve().with_name("drill_sheets.txt")


def sheets(source=SHEETS):
    """Each sheet's width, height, colours (red, green, blue and alpha) and pixels, by its name."""
    found = {}
    for block in source.read_text(encoding="utf-8").split("\n\n"):
        head, colours, *packed = block.split("\n")
        name, wide, high = head.split()
        found[name] = int(wide), int(high), [bytes.fromhex(c) for c in colours.split()], lzma.decompress(
            b64decode("".join(packed)))
    return found


def picture(wide, high, colours, pixels):
    rows = b"".join(b"\0" + pixels[y * wide:(y + 1) * wide] for y in range(high))
    return (PNG + chunk(b"IHDR", struct.pack(">II5B", wide, high, 8, 3, 0, 0, 0))
            + chunk(b"PLTE", b"".join(c[:3] for c in colours)) + chunk(b"tRNS", bytes(c[3] for c in colours))
            + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def derive(_stage):
    return {f"{name}.png": picture(*sheet) for name, sheet in sheets().items()}

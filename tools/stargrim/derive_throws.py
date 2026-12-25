"""Unpack the pictures of the two throws, the frag's and the beacon's, and the table of when each shows.

The gun kit drew them from models of the hand, the frag and the beacon. `throw_sheets.txt` holds them packed, as
`drill_sheets.txt` is: a sheet of the hands in skin and one in steel. `throw_cels.json` holds the skin tones' colours
and, for each throw and hand, its pictures: the milliseconds into the throw each shows from, then the box of each of
its pieces from the crosshair, in texels, and where the piece is on the sheet. `client/src/mission/arms/throws.ts` draws
them.
"""

import json
from pathlib import Path

from derive_drill import picture, sheets

PACKS = ()
HERE = Path(__file__).resolve().parent
SHEETS = HERE / "throw_sheets.txt"
CELS = HERE / "throw_cels.json"


def table():
    return json.loads(CELS.read_text(encoding="utf-8"))


def derive(_stage):
    out = {f"{name}.png": picture(*sheet) for name, sheet in sheets(SHEETS).items()}
    out["cels.json"] = json.dumps(table(), separators=(",", ":")).encode()
    return out

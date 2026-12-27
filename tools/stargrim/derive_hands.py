"""Unpack the pictures of the hands that hold no gun, and the table of when each shows.

The gun kit drew them from its model of the hand: the throws of the frag and the beacon, the climb and the low ledge,
the arm that brings up the wrist map and the finger that taps it. `hand_sheets.txt` holds them packed, as
`drill_sheets.txt` is: a sheet in skin and one in steel. `hand_cels.json` holds the skin tones' colours and, for each
of those acts and each sheet, its pictures: from when each shows, then the box of each of its pieces from the
crosshair, in texels, and where the piece is on the sheet. A throw's also lean the view, as `blade_cels.json`'s do.
`client/src/mission/arms/hands.ts` reads the table and draws them.
"""

import json
from pathlib import Path

from derive_drill import picture, sheets

PACKS = ()
HERE = Path(__file__).resolve().parent
SHEETS = HERE / "hand_sheets.txt"
CELS = HERE / "hand_cels.json"


def table():
    return json.loads(CELS.read_text(encoding="utf-8"))


def derive(_stage):
    out = {f"{name}.png": picture(*sheet) for name, sheet in sheets(SHEETS).items()}
    out["cels.json"] = json.dumps(table(), separators=(",", ":")).encode()
    return out

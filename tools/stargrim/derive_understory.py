"""Unpack the two image-generated families of small plants with the same indexed-sheet reader as the drill.

Each 64 px cell has a clear two-pixel gutter. Physical proportions come from the original silhouettes in
client/src/mission/field/understory.ts. The loader and the sun and world passes share this one 4 by 8 page.
"""
from pathlib import Path
from derive_drill import picture, sheets

PACKS = ()
SHEETS = Path(__file__).with_name("understory_sheets.txt")


def derive(_stage):
    return {"cover.png": picture(*sheets(SHEETS)["cover"])}

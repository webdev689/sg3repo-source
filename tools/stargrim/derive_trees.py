"""Stage the field and Sol Court tree pages with the same indexed reader as the ground cover."""
from pathlib import Path
from derive_drill import picture, sheets

PACKS = ()
SHEETS = Path(__file__).with_name("tree_sheets.txt")


def derive(_stage):
    return {f"{name}.png": picture(*sheet) for name, sheet in sheets(SHEETS).items()}

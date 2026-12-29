"""Decode the driving hands drawn by the gun kit, including its bionic plates.

Refresh wheel_sheets.txt with tools/guns/wheel.cjs when the hand rig or Panther changes.
The game recolours only the skin version, using the same table as the gun-free actions.
"""
from pathlib import Path

from derive_drill import picture, sheets

PACKS = ()
SHEETS = Path(__file__).resolve().with_name("wheel_sheets.txt")


def derive(_stage):
    return {f"{name}.png": picture(*sheet) for name, sheet in sheets(SHEETS).items()}

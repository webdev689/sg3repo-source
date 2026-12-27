"""The Honorblade: the drawings of it in the hand, and the soldier who carries it from outside, out of the R5 page.

The gun kit drew the hand's. `blade_sheets.txt` holds them packed, as `drill_sheets.txt` is, one under another, on skin
and on steel. Their inks are nothing, the sixteen shades of the hand, then the metal, the light and its trail.
`blade_cels.json` holds each clip's drawings in turn, 66 ms each or 40 for the blade drawn and put away, how far the
view leans with each drawing, and the inks past the hand's in each foundry's colours.
"""

import base64
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import zlib

from derive_drill import sheets
from derive_hands import CELS as HANDS

HERE = Path(__file__).resolve().parent
SHEETS = HERE / "blade_sheets.txt"
CELS = HERE / "blade_cels.json"


def _table(html, marker, name):
    line = html.split(marker, 1)[1].split("const " + name + "=", 1)[1].split("\n", 1)[0]
    return json.loads(line.rstrip(";"))


def _timing(html, frames, third):
    rules = html.split("const actions={", 1)[1].split("}", 1)[0]
    duration = dict(re.findall(r"(\w+):\[(\d+),", rules))
    impact = float(html.split("const timing=Object.freeze({impact:", 1)[1].split(",", 1)[0])
    cuts = html.split("const cutTimes=Object.freeze({", 1)[1].split("}", 1)[0]
    clocks = {}
    for name, ms in re.findall(r"(\w+):\s*(\[.*?\])", cuts):
        times = json.loads(ms)
        length = int(duration[name])
        index = math.floor(len(times) * impact)
        if len(times) != len(frames[name]) or times[index] != math.ceil(impact * length / 5) * 5:
            raise ValueError(f"{name} has an unregistered contact")
        # Match the short follow-through on a missed swing in R5's strikeProgress.
        lead = times[index + 1] - times[index] - 20
        miss = [t - lead if index < i <= index + 3 else t for i, t in enumerate(times)]
        # Third-person impact originates between the palm and the tip on
        # the contact cell, then stays there through the brief follow-through.
        start = (third["rows"][name][0] + index) * 8
        reach = .93 if name == "sprint" else .74
        contact = [
            [math.floor(reach * a + (1 - reach) * b + .5) for a, b in ((x, px), (y, py))]
            for x, y, px, py, _ in third["meta"][start:start + 8]
        ]
        clocks[name] = {"length": length, "hit": times, "miss": miss, "impact": times[index], "contact": contact}
    if len(clocks) != 7:
        raise ValueError("Expected all seven blade attacks")
    return clocks


def _carry(atlas):
    """R5 drew the same grip at sub-pixel offsets. Keep its original motion in thirds of a gun pixel."""
    base = atlas["centers"][0]
    return {clip: [[round((v - b) * 3) for v, b in zip(atlas["centers"][key], base)] for key in atlas["rows"][clip]]
            for clip in ("idle", "walk")}


def _first():
    """The blade in the hand, as the gun kit drew it: every drawing on skin, then every one on steel, a row at a time
    without what is clear at its ends."""
    pages, starts = bytearray(), []
    drawn = sheets(SHEETS)
    for hand in ("skin", "steel"):
        _, high, _, pixels = drawn[hand]
        for y in range(high):
            if y % 108 == 0:
                starts.append(len(pages))
            row = pixels[192 * y:192 * (y + 1)].rstrip(b"\0")
            left = len(row) - len(row.lstrip(b"\0"))
            pages += struct.pack("<HH", left, len(row) - left) + row[left:]
    return starts, pages


def _soldier(third, sheet):
    """Register the live wardrobe anchors and resolve the rear layers once per release."""
    program = (HERE / "blade.cjs.in").read_text(encoding="utf8")
    poses = {"heavy": third["rows"]["heavy"][0], "tips": [m[0] for m in third["meta"]]}
    raw = subprocess.check_output(
        ["node", "--permission", "--input-type=commonjs", "-e", program],
        input=json.dumps(poses).encode() + b"\n" + sheet,
    )
    directory, _, pages = raw.partition(b"\n")
    offsets = json.loads(directory)
    if len(offsets) != len(third["meta"]) or not pages:
        raise ValueError("Incomplete Honorblade registration")
    return offsets, pages


def derive(html: bytes) -> bytes:
    """Fold the first-person drawings, the R5 impact, soldier and belt into one immutable asset."""
    text = html.decode() if isinstance(html, bytes) else html
    first = _table(text, "Stargrim • Honorblade. These are finished sprite drawings", "atlas")
    third = _table(text, "STARGRIM · Honorblade third-person / 96", "data")
    for clip, frames in first["rows"].items():
        if len(frames) != third["rows"][clip][1]:
            raise ValueError(f"Camera clocks disagree for {clip}")
    starts, pages = _first()
    hits = base64.b64decode(first["hit"], validate=True)
    soldier = zlib.decompress(base64.b64decode(third["atlas"], validate=True), -15)
    if len(hits) != 120 * 120 * 5 or len(soldier) != third["bytes"]:
        raise ValueError("Incomplete spark or soldier sheet")
    third["offsets"], soldier = _soldier(third, soldier)
    # The managed player is never cut into target fragments. Contact masks
    # belong to the range's practice dummy, outside either controlled camera.
    table = {
        "first": json.loads(CELS.read_text(encoding="utf-8"))
        | {"tones": json.loads(HANDS.read_text(encoding="utf-8"))["tones"]},
        "third": {k: third[k] for k in ("rows", "joins", "walkIndex", "mounts", "hipPaint", "hipIndex", "offsets")},
        "carry": _carry(first),
        "timing": _timing(text, first["rows"], third),
        "starts": starts,
        "hitStart": len(pages),
        "soldierStart": len(pages) + len(hits),
        "cells": len(third["meta"]),
    }
    header = json.dumps(table, separators=(",", ":")).encode()
    return zlib.compress(struct.pack("<I", len(header)) + header + pages + hits + soldier, 9)

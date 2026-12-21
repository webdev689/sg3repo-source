"""Extract the Honorblade cels used by both live R5 cameras without running the review page."""

import base64
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import zlib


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
        clocks[name] = {"length": length, "hit": times, "miss": miss, "contact": contact}
    if len(clocks) != 7:
        raise ValueError("Expected all seven blade attacks")
    return clocks


def _first(atlas):
    # Keep each native 576 x 324 drawing as indexed spans. This fits both hand
    # sets in memory without inflating a new zlib stream during a swing.
    pages = bytearray()
    starts = []
    art = base64.b64decode(atlas["art"], validate=True)
    for a, b in zip(atlas["offsets"], atlas["offsets"][1:]):
        cel = zlib.decompress(art[a:b], -15)
        if len(cel) != 576 * 324:
            raise ValueError("Incomplete first-person blade drawing")
        starts.append(len(pages))
        for y in range(0, len(cel), 576):
            row = cel[y:y + 576]
            left = len(row) - len(row.lstrip(b"\0"))
            pixels = row[left:].rstrip(b"\0")
            pages.extend(struct.pack("<HH", left, len(pixels)))
            pages.extend(pixels)
    if len(starts) != atlas["count"] * 2:
        raise ValueError("Missing paired hand poses")
    return starts, pages


def _soldier(third, sheet):
    """Register the live wardrobe anchors and resolve the rear layers once per release."""
    program = Path(__file__).with_name("blade.cjs.in").read_text(encoding="utf8")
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
    """Fold the R5 first-person drawings, impact, soldier and belt into one immutable asset."""
    text = html.decode() if isinstance(html, bytes) else html
    first = _table(text, "Stargrim • Honorblade. These are finished sprite drawings", "atlas")
    third = _table(text, "STARGRIM · Honorblade third-person / 96", "data")
    for clip, frames in first["rows"].items():
        if len(frames) != third["rows"][clip][1]:
            raise ValueError(f"Camera clocks disagree for {clip}")
    indices, pages = _first(first)
    hits = base64.b64decode(first["hit"], validate=True)
    soldier = zlib.decompress(base64.b64decode(third["atlas"], validate=True), -15)
    if len(hits) != 120 * 120 * 5 or len(soldier) != third["bytes"]:
        raise ValueError("Incomplete spark or soldier sheet")
    third["offsets"], soldier = _soldier(third, soldier)
    # The managed player is never cut into target fragments. Contact masks
    # belong to the range's practice dummy, outside either controlled camera.
    table = {
        "first": {k: first[k] for k in ("rows", "joins", "count", "hands", "grey")},
        "third": {k: third[k] for k in ("rows", "joins", "walkIndex", "mounts", "hipPaint", "hipIndex", "offsets")},
        "timing": _timing(text, first["rows"], third),
        "starts": indices,
        "hitStart": len(pages),
        "soldierStart": len(pages) + len(hits),
        "cells": len(third["meta"]),
    }
    header = json.dumps(table, separators=(",", ":")).encode()
    return zlib.compress(struct.pack("<I", len(header)) + header + pages + hits + soldier, 9)

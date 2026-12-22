"""Extract the Honorblade cels used by both live R5 cameras without running the review page."""

import base64
import json
import math
from pathlib import Path
import re
from statistics import mode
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
        clocks[name] = {"length": length, "hit": times, "miss": miss, "impact": times[index], "contact": contact}
    if len(clocks) != 7:
        raise ValueError("Expected all seven blade attacks")
    return clocks


def _cutting_edge(cel):
    # Indices 32 to 43 are the solid emission ramp. The powered edge can be
    # one source pixel wide. Keep it continuous where it falls between samples
    # without widening a lone spark or painting over the fingers.
    energy = {}
    for match in re.finditer(rb"[\x20-\x2b]", cel):
        y, x = divmod(match.start(), 576)
        dst = min(107, (y + 1) // 3) * 192 + min(191, (x + 1) // 3)
        count, peak = energy.get(dst, (0, 0))
        energy[dst] = count + 1, max(peak, cel[match.start()])
    return energy


# The blade, guard and fingers share the same three lighting banks. Keep
# the material of the authored sample even on a thin outline. Within it,
# resolve the local highlight or crease from its neighbours before reducing
# to the firearm grid. Never average across a finger, edge or trail.
def _bands(cel, source):
    banks = [(1, 18), (48, 63), (64, 81), (82, 97), (98, 115), (116, 127)]
    limits = {i: pair for pair in banks for i in range(pair[0], pair[1] + 1)}
    for i, value in enumerate(cel):
        if value not in limits:
            continue
        lo, hi = limits[value]
        y, x = divmod(i, 192)
        offset = 3 * (576 * y + x)
        group = [v for row in (offset - 576, offset, offset + 576) if row >= 0
                 for v in source[row - (x != 0):row + 2] if lo <= v <= hi]
        if len(group) < 5:
            continue
        group.sort()
        mid = group[len(group) // 2]
        # Preserve a lit ridge or a deep joint supported by two or more taps.
        if value > mid + 1:
            mid = group[-2]
        elif value < mid - 1:
            mid = group[1]
        cel[i] = mid


_HAND = {v: (lo, hi) for lo, hi in ((48, 63), (82, 97), (116, 127)) for v in range(lo, hi + 1)}
_GLINTS = {peak - step for peak in (18, 81, 115) for step in range(3)} | set(range(32, 44))


def _skin_highlights(cel):
    # R5 uses a handful of steel and emission inks on the bare knuckles.
    # Recover their local skin tone before those specks can cast hilt shadows.
    # Read a frozen neighbourhood, keeping the blade and connected edge intact.
    source = bytes(cel)
    for pos, ink in enumerate(source):
        if ink not in _GLINTS:
            continue
        y, x = divmod(pos, 192)
        neighbours = [
            source[row * 192 + col]
            for row in range(max(0, y - 1), min(108, y + 2))
            for col in range(max(0, x - 1), min(192, x + 2))
            if (row, col) != (y, x)
        ]
        skin = [v for v in neighbours if v in _HAND]
        if len(skin) < 4 or len(skin) * 2 <= len(neighbours) - neighbours.count(0):
            continue
        if 32 <= ink <= 43 and sum(32 <= v <= 43 for v in neighbours) >= 2:
            continue
        bank = mode(_HAND[v] for v in skin)
        shades = sorted(v for v in skin if _HAND[v] == bank)
        cel[pos] = shades[len(shades) // 2]


def _grip(cel, *, bionic=False):
    # The hilt shadows both materials. Only the steel hand gets a specular ridge.
    if not bionic:
        _skin_highlights(cel)
    guard = set(range(1, 19)) | set(range(64, 82)) | set(range(98, 116))
    source = bytes(cel)
    for pos, v in enumerate(source):
        if v not in _HAND or pos < 384 or pos + 192 >= len(source):
            continue
        lo, hi = _HAND[v]
        above, below = source[pos - 192], source[pos + 192]
        if above in guard:
            cel[pos] = max(lo, v - 3)
        elif source[pos - 384] in guard:
            cel[pos] = max(lo, v - 1)
        elif bionic and lo <= below < v and v >= hi - 5 and (above == 0 or lo <= above < v):
            cel[pos] = min(hi, v + 1)


def _bevel(cel, center, tip):
    """Keep one continuous spine, fuller and cutting edge in the R5 metal mask."""
    if not center or not tip:
        return
    x, y = center
    dx, dy = tip[0] / 3 - x, tip[1] / 3 - y
    length = math.hypot(dx, dy)
    if length < 14:
        return
    across = abs(dx) > abs(dy)
    base, span, other, slope = (x, dx, y, dy) if across else (y, dy, x, dx)
    width, height, step, stride = (192, 108, 1, 192) if across else (108, 192, 192, 1)
    # Follow the long axis from the guard. The tip can be cropped by the
    # screen, so any accents are measured from the guard, never the crop.
    for row in range(width):
        phase = (row - base) / span
        distance = phase * length
        if distance < 7 or phase > 1:
            continue
        col = round(other + phase * slope)
        start = row * step
        line = cel[start:start + height * stride:stride]
        if not 0 <= col < height or not 1 <= line[col] <= 43:
            continue
        left = right = col
        while left and 1 <= line[left - 1] <= 43:
            left -= 1
        while right + 1 < height and 1 <= line[right + 1] <= 43:
            right += 1
        size = right - left + 1
        if not 3 <= size <= 14:
            continue
        # Preserve the original centre-lit, edge-on plunge and thrust.
        lit = [j for j in range(left, right + 1) if line[j] >= 32]
        if not lit:
            continue
        if lit[-1] <= left + 1:
            direction = 1
        elif lit[0] >= right - 1:
            direction = -1
            left = right
        else:
            continue
        # The two steps at the collar and the reflection above it stay put
        # through a cut. Resolve individual planes even at the narrow tip.
        ridge = 13 if distance < 25 or 43 <= distance < 54 else 11
        if 9 <= distance < 11 or 14 <= distance < 15:
            ridge = 16
        edge = 39 if max(line[k] for k in lit) >= 39 else 38
        if size == 3:
            shades = [edge, ridge, 2]
        elif size == 4:
            shades = [edge, 5, ridge, 2]
        elif size == 5:
            shades = [edge, 9, 3, ridge, 2]
        else:
            # Bevel, recessed channel, broad flat, spine and back.
            bevel = [edge, 10, 6] if size >= 7 else [edge, 10]
            channel = [3] * (2 if size > 7 else 1)
            flat = [8] * (size - len(bevel) - len(channel) - 2)
            shades = bevel + channel + flat + [ridge, 2]
        for j, shade in enumerate(shades):
            cel[start + (left + direction * j) * stride] = shade


def _carry(atlas):
    """R5 drew the same grip at sub-pixel offsets. Keep its original motion
    in thirds of a gun pixel and store a single drawing for the entire loop."""
    keys = set(atlas["rows"]["idle"] + atlas["rows"]["walk"])
    base = atlas["centers"][0]
    return {key: [round((v - b) * 3) for v, b in zip(atlas["centers"][key], base)]
            for key in sorted(keys)}


def _gun_cells(atlas, carry):
    """Armory R5 bladeFirstCell uses the same 192 x 108 pixel grid as the guns."""
    art = base64.b64decode(atlas["art"], validate=True)
    for key, (a, b) in enumerate(zip(atlas["offsets"], atlas["offsets"][1:])):
        pose = key % atlas["count"]
        if pose in carry and pose != 0:
            yield None, {}, (), b""
            continue
        cel = zlib.decompress(art[a:b], -15)
        if len(cel) != 576 * 324:
            raise ValueError("Incomplete first-person blade drawing")
        # Sample the top left of each 3x3 block, then restore the authored
        # single-pixel corrections on the return, lunge and plunge.
        pixels = bytearray().join(cel[y:y + 576:3] for y in range(0, len(cel), 3 * 576))
        original = bytes(pixels)
        _bands(pixels, cel)
        repairs = atlas["samples"].get(str(key), [])
        yield pixels, _cutting_edge(cel), repairs, original


# The two drawings share blade and hilt indices. Where the bionic drawing
# differs, register its steel values in the hand slots for the gun palette.
# Keep the transparent, emissive and trail indices untouched.
def _steel_indices():
    lookup = bytearray(range(256))
    for start in (1, 64, 98):
        for i, shade in enumerate((0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 9, 10, 12, 13, 13, 15)):
            lookup[start + i] = 48 + shade
    return lookup


def _first(atlas):
    pages = bytearray()
    starts = []
    cells = list(_gun_cells(atlas, _carry(atlas)))
    count = atlas["count"]
    if len(cells) != count * 2:
        raise ValueError("Missing paired hand poses")
    lookup = _steel_indices()
    for (steel, _, _, original), (_, _, _, bare) in zip(cells[:count], cells[count:]):
        if steel is None:
            continue
        for i, (a, b) in enumerate(zip(original, bare)):
            if a != b:
                steel[i] = lookup[steel[i]]
    for key, (cel, edge, repairs, _) in enumerate(cells):
        pose = key % count
        if cel is None:
            starts.append(starts[key - pose])
            continue
        for dst, (taps, peak) in edge.items():
            if 1 <= cel[dst] <= 18 or (taps >= 2 and (not cel[dst] or cel[dst] >= 128)):
                cel[dst] = peak
        _grip(cel, bionic=key < count)
        _bevel(cel, atlas["centers"][pose], atlas["tips"][pose])
        for i in range(0, len(repairs), 2):
            cel[repairs[i]] = repairs[i + 1]
        starts.append(len(pages))
        for y in range(0, len(cel), 192):
            row = cel[y:y + 192]
            left = len(row) - len(row.lstrip(b"\0"))
            pixels = row[left:].rstrip(b"\0")
            pages.extend(struct.pack("<HH", left, len(pixels)))
            pages.extend(pixels)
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
        "first": {k: first[k] for k in ("rows", "joins", "count", "hands")},
        "third": {k: third[k] for k in ("rows", "joins", "walkIndex", "mounts", "hipPaint", "hipIndex", "offsets")},
        "carry": _carry(first),
        "timing": _timing(text, first["rows"], third),
        "starts": indices,
        "hitStart": len(pages),
        "soldierStart": len(pages) + len(hits),
        "cells": len(third["meta"]),
    }
    header = json.dumps(table, separators=(",", ":")).encode()
    return zlib.compress(struct.pack("<I", len(header)) + header + pages + hits + soldier, 9)

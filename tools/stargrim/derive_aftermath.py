"""Eight directions of the full Dorset reaction strips at their original 20 Hz.

The source sheets decode to just under a GiB. Store only inked spans, sharing identical spans
of the rig, released rifle, stains and debris across cells. One frame can be decoded independently
without retaining a page in GPU memory. No palette reduction or resampling.
"""

import json
from pathlib import Path
import re
import struct
import zlib

from derive_raum import scanlines
import dorset_drop

PACKS = ("aftermath", "master")
SHORT = ("chest", "gut", "back", "neck", "head", "arm", "elbow", "leg", "knee", "cross", "blast", "gib")
LONG = ("reach", "crawl", "clutch", "sky")
FACING = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
INK = re.compile(b"[^\x00]+")


def pack(frames, extra=b""):
    """DOR2 followed by a little-endian span index and deduplicated RGBA dictionary.

    Cell addresses count pairs of words. Each pair holds a pixel offset and length,
    then the RGBA word index. The last address marks the end of the final cell.
    """
    table, refs, pixels, lookup = bytearray(), bytearray(), bytearray(), {}
    for frame in frames:
        table.extend(struct.pack("<I", len(refs)//8))
        for run in INK.finditer(frame[3::4]):
            lo, hi = run.span()
            if hi - lo > 65535:
                raise ValueError("invalid Dorset frame")
            chunk = frame[4*lo:4*hi]
            offset = lookup.get(chunk)
            if offset is None:
                offset = len(pixels)//4
                pixels.extend(chunk)
                lookup[chunk] = offset
            refs.extend(struct.pack("<HHI", lo, hi-lo, offset))
    count = len(table)//4
    table.extend(struct.pack("<I", len(refs)//8))
    return zlib.compress(b"DOR2" + struct.pack("<II", count, len(extra)) + extra + table + refs + pixels, 6)


def frames(stage, gore=True):
    for folder, clips in (("Sheets", SHORT), ("Expansion", LONG)):
        base = stage / "aftermath/Deaths" / folder / "Dorset"
        manifest = json.loads((base / "manifest.json").read_bytes())
        full = manifest["full"]
        if (manifest["ms"], manifest["directions"], full["cell"], full["pivot"]) != (50, FACING, [256,128], [128,96]):
            raise ValueError("expected Deaths v2 full strips")
        for name in clips:
            expected = 40 if folder == "Sheets" else (120,138,116,124)[LONG.index(name)]
            if manifest["clips"][name].get("frames", manifest.get("frames")) != expected:
                raise ValueError("Dorset reaction timing changed")
    yield from dorset_drop.frames(stage, [*SHORT, *LONG], gore)


def anchors():
    """Use the simulation's moving targets for follow-up dismemberment, one sample per four ticks."""
    data = bytearray()
    rows = (Path(__file__).parent / "dorset-impact.tsv").read_text(encoding="utf8").splitlines()[1:]
    if len(rows) != len(LONG)*8*29:
        raise ValueError("expected 29 pose samples per facing")
    for i, row in enumerate(rows):
        name, direction, frame, *points = row.split("\t")
        if (name, int(direction), int(frame)) != (LONG[i//232], (i//29)%8, 1 + (i%29)*4) or len(points) != 11:
            raise ValueError("unexpected Dorset pose order")
        data.extend(int(coord) for point in points for coord in point.split(","))
    return data


def masks(stage):
    """Store body-only coverage in travel-baked coordinates to keep shed gear out of follow-up hits."""
    base = stage / "aftermath/Deaths/Expansion/Dorset"
    clips = json.loads((base / "manifest.json").read_bytes())["clips"]
    offsets = json.loads((base / "offsets.json").read_bytes())
    index, runs = bytearray(), bytearray()
    for name in LONG:
        for page in clips[name]["bodyPages"]:
            stride, data = scanlines((base / page["file"]).read_bytes())
            if stride != 3073:
                raise ValueError("expected 96 × 80 Dorset body cells")
            for frame in range(page["first"], page["last"]+1):
                for direction, (dx, dy) in enumerate(offsets[name][frame]):
                    index.extend(struct.pack("<I", len(runs)//4))
                    start = (frame-page["first"])*80*stride + direction*384 + 4
                    for y in range(80):
                        row = start + y*stride
                        for run in INK.finditer(data[row:row+384:4]):
                            lo, hi = run.span()
                            begin = (24+dy+y)*256 + 80+dx+lo
                            if not 0 <= begin <= 32768-(hi-lo):
                                raise ValueError("Dorset body outside its stage")
                            runs.extend(struct.pack("<HH", begin, hi-lo))
    index.extend(struct.pack("<I", len(runs)//4))
    return index + runs


def derive(stage):
    joints = anchors() + masks(stage)
    return {
        "dorset.bin": pack(frames(stage), joints),
        # The falls with the blood effects off. The follow-up hits meet the same joints.
        "dorset-clean.bin": pack(frames(stage, gore=False), joints),
    }

"""Eight directions of the full Dorset reaction strips at their original 20 Hz.

The source sheets decode to just under a GiB. Store only inked spans, sharing identical spans
of the rig, released rifle, stains and debris across cells. One frame can be decoded independently
without retaining a page in GPU memory. No palette reduction or resampling.
"""

from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import re
import struct
import zlib

from derive_raum import scanlines
import dorset_drop
from span_pack import INK, pack, spans

PACKS = ("aftermath", "master")
SHORT = ("chest", "gut", "back", "neck", "head", "arm", "elbow", "leg", "knee", "cross", "blast", "gib")
LONG = ("reach", "crawl", "clutch", "sky")
FACING = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
# Runs of differing bytes, joined over the equal bytes inside a pixel.
CHANGED = re.compile(b"(?:[^\x00]\x00{0,3})+")
# A pixel the kit's own soldier inks and this one does not. No painter draws an alpha of one.
CLEAR = b"\0\0\0\1"
TAKES = 3


def dressed(base, frame):
    """The runs in which a look differs from the kit's own soldier in the same cell."""
    size = len(frame)
    other = (int.from_bytes(base, "little") ^ int.from_bytes(frame, "little")).to_bytes(size, "little")
    runs = []
    for run in CHANGED.finditer(other):
        lo, hi = run.start() // 4, (run.start() + len(run.group().rstrip(b"\0")) + 3) // 4
        pixels = [frame[at:at + 4] for at in range(4 * lo, 4 * hi, 4)]
        runs.append((lo, b"".join(pixel if pixel[3] else CLEAR for pixel in pixels)))
    return runs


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


def ranked(job):
    """One fall in one take: the kit's own soldier's runs, then what each look changes of them."""
    stage, gore, clip, take = job
    worn = [None, *dorset_drop.looks()]
    drawn = zip(*(dorset_drop.frames(stage, [clip], gore, look, take) for look in worn), strict=True)
    cells = [[spans(base), *(dressed(base, frame) for frame in frames)] for base, *frames in drawn]
    return list(zip(*cells, strict=True))


def ranks(stage, gore, pool):
    """The kit's own soldier in the later takes, then what each look changes in every take."""
    jobs = [(stage, gore, clip, take) for take in range(TAKES) for clip in (SHORT if take else [*SHORT, *LONG])]
    falls = list(zip(jobs, pool.map(ranked, jobs), strict=True))
    for look in range(1 + len(dorset_drop.looks())):
        for (_, _, _, take), cells in falls:
            if look or take:
                yield from cells[look]


def derive(stage):
    joints = anchors() + masks(stage)
    files = {
        "dorset.bin": pack(map(spans, frames(stage)), joints),
        # The falls with the blood effects off. The follow-up hits meet the same joints.
        "dorset-clean.bin": pack(map(spans, frames(stage, gore=False)), joints),
    }
    with ProcessPoolExecutor() as pool:
        files["dorset-ranks.bin"] = pack(ranks(stage, True, pool))
        files["dorset-ranks-clean.bin"] = pack(ranks(stage, False, pool))
    return files

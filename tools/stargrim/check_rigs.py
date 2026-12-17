"""Check third-person loadouts against Stargrim-Hip-Fire-v1.84.0.zip without installing the art."""

import csv
import hashlib
import json
import struct
import sys
import zipfile
from itertools import accumulate
from pathlib import Path


ROOT = "Stargrim-Hip-Fire-v1.84.0/Shared/Weapons/HipFire/"
SHEETS = ROOT + "Sheets/"
INDEX_SHA = "c43761f95bbf3107786aad2c7f771f488a2bcf91dafc68d6f4c8d72d052b9dd3"
LIVE_SHA = "dbeb5d2a7f63e5b4471e702cb8256cb209d6b0dd864104a58841c39e0843c0dc"
RIGS = "outfit weapon raise_ms lower_ms lift_ms hold_ms cycle_ms frame_ms hip_shots_ms aim_shots_ms sheet"
PAGES = "outfit weapon column columns stride groups directions frame_px foot_xy step_ms page png_sha256"


def require(valid, where):
    if not valid:
        raise ValueError(f"Rig mismatch in {where}")


def joined(items):
    return ",".join(map(str, items))


def compare(name, header, rows):
    with Path(__file__).with_name(name).open(encoding="utf-8", newline="") as source:
        reader = csv.reader(source, delimiter="\t")
        require(next(reader, None) == header.split(), name + " header")
        for line, expected in enumerate(rows, 2):
            require(next(reader, None) == list(map(str, expected)), f"{name} row {line}")
        require(next(reader, None) is None, name + " trailing rows")


def inspect_rigs(archive):
    # Match the live runtime and index shared by the art master and the standalone kit.
    raw = archive.read(ROOT + "index.json")
    require(hashlib.sha256(raw).hexdigest() == INDEX_SHA, "index.json")
    require(hashlib.sha256(archive.read(ROOT + "Source/live.js")).hexdigest() == LIVE_SHA, "Source/live.js")
    master = json.loads(raw)
    atlas = json.loads(archive.read(SHEETS + "clips.json"))
    for field in ("version", "frame", "pivot", "directions", "alpha", "filter", "pages"):
        require(atlas[field] == master[field], field)
    require(atlas["items"].keys() == master["items"].keys(), "loadouts")
    require(atlas["stride"]["stepCount"] == master["gait"]["steps"], "walk steps")
    require(atlas["stride"]["stepMs"] == master["gait"]["stepMs"], "step duration")

    rigs, pages = [], []
    cells = 0
    for key, clock in sorted(master["items"].items()):
        outfit, weapon = key.split("/")
        sheet = key + "/sheet.json"
        item = atlas["items"][key]
        require(json.loads(archive.read(SHEETS + sheet)) == item, sheet)
        clips = item["clips"]
        starts = list(accumulate(clock["ms"], initial=0))
        require(starts[-1] == clock["duration"] == clips["Fire"]["durationMs"], key)
        require(starts[:-1] == clips["Fire"]["times"], key + " frame starts")
        events = [{"id": "fire", "frame": i, "atMs": starts[i]} for i in clock["fires"]]
        require(clips["Fire"]["events"] == events, key + " shots")
        for clip, field in (("HipRaise", "up"), ("HipLower", "down"), ("HipToAim", "lift"), ("AimToHip", "lift")):
            require(clips[clip]["durationMs"] == clock[field], key + " " + clip)
        rigs.append([
            outfit, weapon, clock["up"], clock["down"], clock["lift"], clock["hold"], clock["duration"],
            joined(clock["ms"]), joined(starts[i] for i in clock["fires"]),
            joined(starts[i] for i in clock["aimFires"]), sheet,
        ])

        # Column and stride starts are inclusive. Standing is stride zero. Step zero maps to stride one.
        covered = set()
        for page in item["pages"]:
            path = page["file"]
            data = archive.read(SHEETS + path)
            require(data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", path)
            start, count = page["column"], page["count"]
            stride, groups = page["stride"], page["groups"]
            size = (count * atlas["frame"][0], groups * len(atlas["directions"]) * atlas["frame"][1])
            require(struct.unpack(">II", data[16:24]) == size == (page["width"], page["height"]), path)
            for column in range(start, start + count):
                for group in range(stride, stride + groups):
                    require((column, group) not in covered, path + " overlap")
                    covered.add((column, group))
            pages.append([
                outfit, weapon, start, count, stride, groups, joined(atlas["directions"]),
                joined(atlas["frame"]), joined(atlas["pivot"]), atlas["stride"]["stepMs"],
                path, hashlib.sha256(data).hexdigest(),
            ])
        expected = {(col, row) for col in range(len(item["poses"])) for row in range(master["gait"]["steps"] + 1)}
        require(covered == expected, key + " coverage")
        require(len(covered) * len(atlas["directions"]) == item["cells"], key + " cells")
        cells += item["cells"]
    require(cells == atlas["cells"] == master["atlasCells"], "total cells")
    require(len(pages) == master["pages"], "page count")
    return rigs, pages, cells


def check_rigs(path):
    with zipfile.ZipFile(path) as archive:
        rigs, pages, cells = inspect_rigs(archive)
    compare("rig_timing.tsv", RIGS, rigs)
    compare("rig_pages.tsv", PAGES, pages)
    print(f"Verified {len(rigs)} loadouts, {len({r[1] for r in rigs})} weapons, {len(pages)} pages, {cells} cells.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 check_rigs.py /path/to/Stargrim-Hip-Fire-v1.84.0.zip")
    try:
        check_rigs(sys.argv[1])
    except (OSError, ValueError, KeyError, IndexError, struct.error, zipfile.BadZipFile) as error:
        sys.exit(f"Rig check failed: {error}")

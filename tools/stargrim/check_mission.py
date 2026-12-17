"""Check the mission and throw tables against a Hollow Orbit reference ZIP."""

import argparse
import csv
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = "Stargrim-The-Hollow-Orbit-v3.3.1/"


def rows(name):
    with (HERE / name).open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source, delimiter="\t"))


def check(condition, label):
    if not condition:
        raise ValueError(f"Mission reference mismatch in {label}")


def table(logic, key):
    found = re.search(r"const " + key + r"=\{([^}]+)\}", logic)
    check(found, key)
    return dict(re.findall(r"(\w+):'?([.\w]+)'?", found.group(1)))


def scene_checks(archive):
    logic = archive.read(ROOT + "src/logic.js").decode()
    phases, reels = table(logic, "phases"), table(logic, "reels")
    points = re.search(r"const checkpoints=\[([^\]]+)\]", logic)
    check(points, "checkpoints")
    checkpoints = re.findall(r"'(\w+)'", points.group(1))
    scene = rows("mission.tsv")
    check([r["state"] for r in scene] == list(phases), "state order")
    saved = [r["save_on_entry"] for r in scene if r["save_on_entry"] != "-"]
    check(saved == checkpoints[1:], "save gates")
    check("prev==='radio'&&next==='search'" in logic, "search entry reuses the radio save")
    check(scene[1]["other_routes"].split(",") == checkpoints, "resume routes")
    expected = list(phases)[1:-1] + ["title", "-"]
    check([r["next"] for r in scene] == expected, "first playthrough")
    for row in scene:
        key = row["state"]
        check(row["music_cue"] == phases[key], key + " cue")
        duration = int(Decimal(reels[key]) * 1000) if key in reels else "-"
        check(row["reel_ms"] == str(duration), key + " reel")
        check(set(row["other_routes"].split(",")) <= set(phases) | {"-"}, key + " alternate routes")
    for start, end in table(logic, "next").items():
        check(any(r["state"] == start and r["next"] == end for r in scene), start)
    interface = archive.read(ROOT + "src/interface.js").decode()
    game = archive.read(ROOT + "src/game.js").decode()
    check("run.checkpoint('survey')" in interface and "run.checkpoint('history')" in interface, "forms")
    check("profile.cleared=true;checkpoint('orbit')" in logic and "menu('complete')" in game, "clear")
    check("profile.seenVault?'boss':'awaken'" in logic and "if(liveFrag())p.z=-53.2" in logic, "vault")
    check("if(capture||a.practice)return" in game, "practice isolation")
    return logic


def clock_checks(archive, logic):
    runtime = archive.read(ROOT + "arms/runtime.js").decode()
    clocks = rows("ordnance.tsv")
    check([r["action"] for r in clocks] == ["frag", "beacon"], "throw types")
    for row in clocks:
        name = row["action"]
        path = ROOT + "export/FirstPerson/" + row["manifest"]
        data = json.loads(archive.read(path))
        release = data["release"]
        check(data["frame"] == [192, 108] and release["logicalViewport"] == [768, 432], name + " viewport")
        check([int(row[k]) for k in ("x_768", "y_432")] == release["logicalCentrePx"], name + " origin")
        check([float(row[k]) for k in ("x_192", "y_108")] == release["nativeCentrePx"], name + " pixel origin")
        check([v * 4 for v in release["nativeCentrePx"]] == release["logicalCentrePx"], name + " projection")
        check(float(row["depth_m"]) == release["forwardDepthMetres"], name + " depth")
        socket = table(runtime, "fragRelease" if name == "frag" else "release")
        for field, column in (("x", "x_768"), ("y", "y_432"), ("depth", "depth_m")):
            check(Decimal(socket[field]) == Decimal(row[column]), name + " runtime " + field)
        start, step = int(row["start_ms"]), int(row["frame_ms"])
        end, count = int(row["end_exclusive_ms"]), int(row["count"])
        check([start, step, count, end] == [data[k] for k in ("startMs", "frameMs", "count", "endExclusiveMs")], name)
        free, at = int(row["first_free_frame"]), int(row["release_ms"])
        check(at == release["ms"] == start + free * step and free == release["firstFreeFrame"], name + " release")
        check(len(data["timeline"]) == count and start + count * step == end, name + " span")
        for i, cel in enumerate(data["timeline"]):
            check(cel["i"] == i and cel["ms"] == start + i * step, name + " frame time")
            check((cel["heldCentrePx"] is None) == (i >= free), name + " attachment")
            if name == "frag":
                check(cel["grip"] == ("clasp" if i < free else "release"), "frag grip")
        check([s["tone"] for s in data["sheets"]] == list(range(7)), name + " appearances")
        for sheet in data["sheets"]:
            image = archive.read(path.rsplit("/", 1)[0] + "/" + sheet["file"])
            check(sha256(image).hexdigest() == sheet["sha256"], sheet["file"])
        cues = data["cuesMs"]
        check(str(cues[row["outcome_cue"]]) == row["outcome_ms"], name + " outcome")
        check(str(cues.get("beaconLock", "-")) == row["lock_ms"], name + " lock")
        check(str(data.get("ringSeparateMs", "-")) == row["ring_separation_ms"], name + " ring")
        action = "frag" if name == "frag" else "throw"
        clip = runtime.split("if(s.action==='" + action + "'){", 1)[1].split("}", 1)[0]
        times = [int(Decimal(v) * 1000) for v in re.findall(r"if\(age<([.0-9]+)\)", clip)]
        check(times == [start, int(row["raise_ms"]), int(row["ready_ms"])], name + " weapon handoff")
        if name == "frag":
            clock = {k: Decimal(v) * 1000 for k, v in table(logic, "fragClock").items()}
            check(clock["release"] == at and clock["recover"] == times[-1], "frag recovery")
            check(clock["fuse"] + at == int(row["outcome_ms"]), "frag fuse")
        else:
            check("t>=.66" in logic and "t>=1.39" in logic and "t>=2.39" in logic, "beacon schedule")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mission_zip", type=Path)
    with ZipFile(parser.parse_args().mission_zip) as package:
        clock_checks(package, scene_checks(package))
    print("Mission verified, 28 states, 10 resume points, two throw clocks and 14 sheets.")

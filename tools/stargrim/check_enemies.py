"""Verify the three original Stargrim enemy archives. Pass a folder or three archive paths."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile


def files(root, name, *names):
    package = "Stargrim-" + name
    filename = package + ".zip"
    with ZipFile(root[filename] if isinstance(root, dict) else root / filename) as archive:
        for path in names:
            raw = archive.read(package + "/" + path)
            yield json.loads(raw) if path.endswith(".json") else raw.decode("utf-8")


def verify(condition, reason):
    if not condition:
        raise ValueError(reason)


def compile_tables(root):
    husk, = files(root, "Husk-v3", "sheets/index.json")
    skitter, remains = files(root, "Skitterling-v2", "sheets/index.json", "remains/index.json")
    boss, logic, rig = files(root, "Lattice-Bulwark-v3.3", "export/manifest.json",
                             "mission/src/logic.js", "rig/player.js")
    clips = [["enemy", "clip", "frames", "duration_ms", "loop", "events_ms", "notes"]]
    for name, c in husk["clips"].items():
        duration = int(c["frames"] * c["ms"])
        cues = []
        for event, phase in zip(("open", "close"), c.get("contact", [])):
            cues.append(event + "=" + str(round(phase * duration)))
        for event in ("impact", "hold"):
            if event in c:
                cues.append(event + "=" + str(c[event] * c["ms"]))
        clips.append(["Husk", name, c["frames"], duration, int(c["loop"]),
                      " ".join(cues) or "-", c.get("variant", "-")])
    for name, c in skitter["actions"].items():
        duration = c["durationMs"]
        cues = [e["name"] + "=" + str(round(e["phase"] * duration)) for e in c["events"]]
        clips.append(["Skitterling", name, c["count"], duration, int(c["loop"]),
                      " ".join(cues) or "-", "short death" if name == "death" else "-"])
    for name in remains["finishers"]:
        across = {(c["frames"], c["ms"]) for h in remains["sheets"].values() for c in h["clips"][name]}
        (frames, step), = across
        clips.append(["Skitterling", name, frames, frames * step, 0,
                      "hold=" + str((frames - 1) * step), "full death"])
    poses = [["page", "index0", "mask", "clip", "frame0", "left_xy", "right_xy", "core_xy",
              "left_hook_xywr", "right_hook_xywr"]]
    seen = set()
    for sheet in dict.fromkeys(boss["bulwark"]["variants"]):
        page = boss["pages"][sheet]
        verify((page["w"], page["h"]) == (208, 172), "Bulwark cell size changed")
        for key, c in page["anims"].items():
            variant, name, facing = key.split("_")
            mask = 7 if name in boss["bulwark"]["endings"] else int(variant)
            signature = (name, c["count"], round(c["duration"] * 1000), int(c["loop"]))
            if signature not in seen:
                seen.add(signature)
                cue = {"attack": "slam=450", "windup": "stretch=960",
                       "death": "left-first", "deathR": "right-first"}.get(name, "-")
                clips.append(["Bulwark", *signature, cue if "=" in cue else "-",
                              cue if mask == 7 else "masks 0-3"])
            for n in range(c["count"]):
                index = n + c["base"]
                sites, pads = page["sites"][index], page["contacts"][index]
                pairs = [*sites, pads[5], pads[8]]
                poses.append([sheet, index, mask, name, n, *[",".join(map(str, p)) for p in pairs]])
                if name == "attack" and n == int(.45 * c["count"] / c["duration"]):
                    verify(n == 9 and pads[5][2] == pads[8][2] == 1, "Strike lost floor contact")
    verify(len(poses) == 793, "Expected 792 Bulwark poses")
    verify("x/w,1-y/h,points[k][2]" in rig, "Socket coordinates changed")
    verify(all(abs(q[2] * 172 - 13.6) < 1e-7 for q in boss["points"]), "Socket radius changed")
    rules = [["clock_or_unit", "value", "event"]]

    def rule(marker, unit, value, label):
        verify(marker in logic, "Encounter source changed for " + label)
        rules.append([unit, value, label])

    rule("parts:[6,6,9]", "hp", "6,6,9", "Screen-left shoulder, screen-right shoulder, chest")
    rule("hit.mask|=1<<j", "broken bits", "1,2,4", "Shoulder L, shoulder R, chest. Ignore broken parts")
    rule("j===2&&(e.mask&3)!==3", "mask", 3, "Chest vulnerable only after both shoulders break")
    rule("site[2]*H", "pixels", 13.6, "Radius before assist. xy from top left of 208x172 cell")
    rule("r.options.assist?1.68:1.11", "multiplier", "1.11,1.68", "Unassisted and assisted radius")
    rule("const clawHits=[5,8]", "pad index", "5,8", "Middle hooks. xywr = x,y,weight,radius in pixels")
    rule("lock:.96,windup:.8", "warning ms", 960, "Stretch 800 ms of windup to the live warning")
    rule("contact:.45,recover:1.22", "attack ms", 450, "Slam at frame 9. Recover at 1220 ms")
    rule("b.firstBreak!=null||b.dealt", "call", 1, "First shoulder break or first slam")
    rule("b.mask===3&&r.t-r.seededAt>=4.5", "first call ms", 4500, "Second call eligible with chest open")
    rule("r.broodCalls>=2", "calls", 2, "Maximum successful calls per fight")
    rule("min(2,(r.options.story?2:3)-used)", "capacity", "3,2", "Live plus pending. Standard, story. 2 per call")
    rule("r.t-e.born<.18", "pod age ms", 180, "Pod becomes shootable")
    rule("(second?1.45:1.25)", "pod age ms", "1250,1450", "Hatch delay for first and second calls")
    rule("+.38*batch.length", "extra ms", 380, "Second pod within either call")
    rule("(r.options.story?.48:0)", "extra ms", 480, "All story pods")
    rule("e.broodId&&e.appearance<.42", "appearance", 0.42, "Hatchling becomes targetable")
    rule("e.broodId&&e.t<.32", "hatch age ms", 320, "Hatchling may start chase")
    rule("e.cool=r.options.story?1.25:.89", "cooldown ms", "890,1250", "Initial cooldown, normal and story")
    rule("e.firstBreak===1?'deathR':'death'", "mask", 7, "Right first uses deathR. Left first uses death")
    rule("severBrood()\n   e.wind=0", "death ms", 0, "Cancel pods and linked enemies. Open exit immediately")
    for event, frame in [("rupture", 17), ("brace", 32), ("shoulder", 44), ("skull", 58)]:
        rule(event + ":" + str(frame) + "/20", "death ms", frame * 50, event)
    return {"enemy-clips.tsv": clips, "bulwark-poses.tsv": poses, "bulwark-events.tsv": rules}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path, nargs="+")
    parser.add_argument("--write", action="store_true", help="Regenerate the three tables")
    args = parser.parse_args()
    root = args.archives[0] if len(args.archives) == 1 else {p.name: p for p in args.archives}
    for name, rows in compile_tables(root).items():
        result = "".join("\t".join(map(str, row)) + "\n" for row in rows).encode()
        file = Path(__file__).resolve().parent / name
        if args.write:
            file.write_bytes(result)
        verify(file.read_bytes() == result, name + " differs from its sources")
        print(name, len(rows) - 1, "rows verified")


if __name__ == "__main__":
    main()

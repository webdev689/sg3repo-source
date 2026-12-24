"""Brings the owner's Freesound picks into the game's art from the freesound workflow's download: each pick staged
under the hash of its bytes, the art's table and the picks' record written. A pick not read whole, or under a licence
the list does not allow, stops it. No step here holds a key: cutting decodes a stranger's audio.

    python3 -I tools/stargrim/freesound.py --cut <download>   # first: cut the picks the list cuts (ffmpeg)
    python3 -I tools/stargrim/freesound.py <download>         # then: stage them, write the table and the record
"""

import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
if __package__:
    from . import art
else:
    import art

ROOT = Path(__file__).resolve().parents[2]
CUES = ROOT / "tools/freesound/cues.json"
RECORD = ROOT / "tools/freesound/picks.json"
# Each licence by its own address with its version, as a pick's page links it.
LICENCES = {
    "CC0": re.compile(r"https://creativecommons\.org/publicdomain/zero/\d\.\d/"),
    "CC-BY": re.compile(r"https://creativecommons\.org/licenses/by/\d\.\d/"),
}
# A cut recording fades in and out over its ends so it never clicks: in fast, to keep a hit's attack.
FADE_IN_S, FADE_OUT_S = 0.005, 0.05
# A cut turned up to its current sound's loudness is held 1 dB under full scale, so its peaks never clip.
LIMIT = "alimiter=limit=0.891:level=disabled:latency=1:attack=1:release=30"


def listed(path=CUES):
    """The list: the licences it allows, and each cue by its name."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return set(data["licences"]), {cue["id"]: cue for cue in data["cues"]}


def picks_of(cue):
    """A cue's pick, with its name in the art and its file in a download, or none: the game plays one pick a sound. A
    `mix` is one sound made of several, each with a file of its own."""
    if cue.get("mix"):
        numbers = dict.fromkeys(part["picked"] for part in cue["mix"])
        return [(f"freesound/{cue['id']}", number, f"picks/{cue['id']}.{number}.mp3") for number in numbers]
    picked = cue.get("picked")
    if picked is None:
        return []
    if not isinstance(picked, int) or isinstance(picked, bool):
        sys.exit(f"{cue['id']}: picks {picked!r}, but the game plays one Freesound number a sound")
    return [(f"freesound/{cue['id']}", picked, f"picks/{cue['id']}.mp3")]


def how(cue):
    """What is done to a cue's picks on their way in, as their record keeps it: kept whole unless cut. A cut may also
    run at `pace` times its own speed, lower as it is slower, lose what lies under `highpass` Hz, be turned up or down
    by `gain` dB, and `fade` out over that many seconds; and a `loop` crossfades its end into its start over that
    many. A `mix` is laid down as its parts and its own `fx` say (`layers`)."""
    if cue.get("mix"):
        return {"mix": cue["mix"], **({"fx": cue["fx"]} if cue.get("fx") else {})}
    if not cue.get("cut"):
        return {}
    return {"cut": cue["cut"], "mono": bool(cue.get("mono")),
            **{key: cue[key] for key in ("pace", "highpass", "gain", "fade", "loop") if cue.get(key)}}


def ending(cue):
    """A loop is a WAV at 24 kHz, as the game's other loops are: an MP3 pads its ends, which would gap every turn."""
    return "wav" if cue.get("loop") else "mp3"


def is_mp3(data):
    """Whether the bytes open as an MP3 does: its tags, or a frame's sync."""
    return data[:3] == b"ID3" or (len(data) > 1 and data[0] == 0xFF and data[1] >= 0xE0)


def source_of(pick):
    """Whose recording a pick is, as the record credits it."""
    return {**{key: pick[key] for key in ("freesound", "name", "author")},
            "licence": pick["licence"]["name"], "licenceUrl": pick["licence"]["url"], "page": pick["page"]}


def read(download, licences, cues):
    """Each sound of the download, its picks checked against the list: (its name in the art, its record, its bytes, or
    a mix's by the number of each recording, its cue)."""
    picks = json.loads((Path(download) / "picks.json").read_text(encoding="utf-8"))
    read_cues = {pick["id"] for pick in picks}
    # Every pick the list names for each cue read, and no other: a run that searched only some cues read only theirs.
    held = sorted((pick["id"], pick["freesound"]) for pick in picks)
    wanted = sorted((cue, number) for cue in read_cues if cue in cues for _, number, _ in picks_of(cues[cue]))
    if held != wanted:
        sys.exit(f"the download holds {held}, the list picks {wanted}")
    files = {(cue, number): (name, file) for cue in read_cues for name, number, file in picks_of(cues[cue])}
    mixes = {}
    for pick in picks:
        cue = pick["id"]
        name, file = files[(cue, pick["freesound"])]
        licence = pick.get("licence") or {}
        if not all(pick.get(key) for key in ("name", "author", "page", "file")):
            sys.exit(f"{cue}: not read whole, so not published: {pick}")
        # Checked here, before anything is staged: the download is read, not trusted.
        allowed = LICENCES.get(licence.get("name")) if licence.get("name") in licences else None
        if not (allowed and allowed.fullmatch(licence.get("url", ""))):
            sys.exit(f"{cue}: {licence} is not a licence the list allows")
        if pick["file"] != file:
            sys.exit(f"{cue}: its file is {pick['file']!r}, not {file}")
        data = (Path(download) / file).read_bytes()
        if not is_mp3(data):
            sys.exit(f"{cue}: {file} is not an MP3")
        if cues[cue].get("mix"):
            mixes.setdefault((name, cue), []).append((source_of(pick), data))
        else:
            yield name, {**source_of(pick), **how(cues[cue])}, data, cues[cue]
    for (name, cue), parts in mixes.items():
        record = {"of": [source for source, _ in parts], **how(cues[cue])}
        yield name, record, {source["freesound"]: data for source, data in parts}, cues[cue]


def cut_path(download, name, cue):
    return Path(download) / "picks" / (name.removeprefix("freesound/") + ".cut." + ending(cue))


def stretch(at, length):
    """A stretch of the recording, trimmed from the whole decode: ffmpeg seeking into an MP3 starts it on a few
    milliseconds of silence, which a loop's end would then jump from."""
    return f"atrim=start={at}:duration={length},asetpts=PTS-STARTPTS"


def stretches(cue):
    """The filter graph that cuts the recording as its cue asks, into [out]: read once, or for a loop twice, [0] [1]."""
    start, seconds = cue["cut"]
    floor = f"highpass=f={cue['highpass']}," if cue.get("highpass") else ""
    level = f"{floor}volume={cue.get('gain', 0)}dB,{LIMIT}"
    loop = cue.get("loop")
    if not loop:
        pace = cue.get("pace", 1)
        slowed = f"aresample=48000,asetrate={round(48000 * pace)},aresample=48000," if pace != 1 else ""
        out = cue.get("fade", FADE_OUT_S)
        fades = f"afade=t=in:d={FADE_IN_S},afade=t=out:st={round(seconds / pace - out, 3)}:d={out}"
        return f"[0]{stretch(start, seconds)},{slowed}{fades},{level}[out]"
    # The stretch after the loop's end fades out as its start fades in, so each turn runs on without a seam.
    return (f"[0]{stretch(start + seconds, loop)}[end];[1]{stretch(start, seconds)}[run];"
            f"[end][run]acrossfade=d={loop}:c1=qsin:c2=qsin,{level}[out]")


def layers(cue):
    """What ffmpeg reads for a mix, by each recording's number, and the graph that lays the parts down: each `from` a
    second of it, `for` so many or `again` so many times over, through its `fx`; then all through the mix's own."""
    reads = [([word for key, flag in (("again", "-stream_loop"), ("from", "-ss"), ("for", "-t")) if part.get(key)
               for word in (flag, str(part[key]))], part["picked"]) for part in cue["mix"]]
    if len(reads) == 1:
        return reads, f"[0]{cue['mix'][0]['fx']}[out]"
    # A part brought to the mix's rate within its own chain is left there: again after it, each side would be delayed
    # apart.
    parts = [f"[{index}]{part['fx']}{'' if 'aresample=' in part['fx'] else ',aresample=32000'}[p{index}]"
             for index, part in enumerate(cue["mix"])]
    return reads, ";".join(parts) + ";" + "".join(f"[p{index}]" for index in range(len(reads))) + f"{cue['fx']}[out]"


def mixed(data, cue):
    """The recordings of a mix made one sound: mono, for it plays from a place, and as small as the ear allows."""
    with tempfile.TemporaryDirectory() as here:
        for number, each in data.items():
            (Path(here) / f"{number}.mp3").write_bytes(each)
        reads, graph = layers(cue)
        inputs = [word for flags, number in reads for word in (*flags, "-i", str(Path(here) / f"{number}.mp3"))]
        out = Path(here) / "out.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[out]", "-ac", "1",
                        "-ar", "32000", "-codec:a", "libmp3lame", "-q:a", "5", "-map_metadata", "-1", str(out)],
                       check=True)
        return out.read_bytes()


def cut(data, cue):
    """The stretch of a recording its cue asks for: a long one is cut, so the game fetches and holds less."""
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is needed to cut a recording")
    if cue.get("mix"):
        return mixed(data, cue)
    with tempfile.TemporaryDirectory() as here:
        source, out = Path(here) / "in.mp3", Path(here) / f"out.{ending(cue)}"
        source.write_bytes(data)
        channels = ["-ac", "1"] if cue.get("mono") else []
        wav = ["-ar", "24000", "-codec:a", "pcm_s16le"]
        codec = wav if cue.get("loop") else ["-codec:a", "libmp3lame", "-b:a", "160k"]
        reads = ["-i", str(source)] * (2 if cue.get("loop") else 1)
        subprocess.run(["ffmpeg", "-v", "error", "-y", *reads, "-filter_complex", stretches(cue), "-map", "[out]",
                        *channels, *codec, "-map_metadata", "-1", str(out)], check=True)
        return out.read_bytes()


def kept(name, record, before, rows):
    """The art's line a pick already has, the same sound brought in the same way: ffmpeg's bytes differ from one
    version to the next, so cut again it would be a new file of the same sound."""
    return rows.get(name) if before.get(name) == record else None


def numbers(record):
    """The recordings a record credits, by their numbers."""
    return [each["freesound"] for each in record.get("of", [record] if record else [])]


def line(name, source, sha, size):
    return f"  '{name}': ['{source}', '{sha}', {size}],"


def table_with(text, lines):
    """The art's table with its Freesound lines replaced by `lines`, which go at its end."""
    others = [each for each in text.splitlines() if not each.lstrip().startswith("'freesound/")]
    end = next(index for index, each in enumerate(others) if each.startswith("} as const"))
    return "\n".join(others[:end] + lines + others[end:]) + "\n"


def stage(download, cues_path=CUES, record_path=RECORD, table_path=art.TABLE):
    """Stages each pick's file not yet in the art and writes the table and the record; gives how many were staged."""
    licences, cues = listed(cues_path)
    before = json.loads(Path(record_path).read_text(encoding="utf-8"))
    text = Path(table_path).read_text(encoding="utf-8")
    rows = {name: (source, sha, size) for name, source, sha, size in art.table(text) if name.startswith("freesound/")}
    record, lines, staged = {}, [], 0
    for name, each, data, cue in read(download, licences, cues):
        found = kept(name, each, before, rows)
        if not found:
            if cue.get("cut") or cue.get("mix"):
                if not cut_path(download, name, cue).exists():
                    sys.exit(f"{name}: not cut yet: run freesound.py --cut first")
                data = cut_path(download, name, cue).read_bytes()
            sha = hashlib.sha256(data).hexdigest()
            target = Path(download) / "stage" / f"{sha}.{ending(cue)}"
            target.parent.mkdir(exist_ok=True)
            target.write_bytes(data)
            found, staged = (f"{name}.{ending(cue)}", sha, len(data)), staged + 1
        record[name] = each
        lines.append(line(name, *found))
    # A pick the download did not read keeps its line and record, while the list picks the same: one neither read nor
    # published stops it, as an older download would drop it from the game unsaid.
    for cue in cues.values():
        picks = picks_of(cue)
        if not picks or picks[0][0] in record:
            continue
        name, wanted = picks[0][0], sorted(number for _, number, _ in picks)
        if sorted(numbers(before.get(name, {}))) != wanted or name not in rows:
            sys.exit(f"{name}: its pick {wanted} is neither in the download nor published")
        record[name] = before[name]
        lines.append(line(name, *rows[name]))
    new = table_with(text, sorted(lines))
    art.table(new)
    Path(table_path).write_text(new, encoding="utf-8")
    Path(record_path).write_text(json.dumps(dict(sorted(record.items())), indent=2) + "\n", encoding="utf-8")
    return staged


def main():
    arguments = sys.argv[1:]
    cutting = arguments[:1] == ["--cut"]
    if len(arguments) != 1 + cutting:
        sys.exit(__doc__)
    download = arguments[-1]
    if cutting:
        licences, cues = listed()
        before = json.loads(RECORD.read_text(encoding="utf-8"))
        for name, record, data, cue in read(download, licences, cues):
            if (cue.get("cut") or cue.get("mix")) and before.get(name) != record:
                cut_path(download, name, cue).write_bytes(cut(data, cue))
                print(f"{name}: cut", flush=True)
        return
    print(f"{stage(download)} picks staged; the art's table and the picks' record written")


if __name__ == "__main__":
    main()

"""Makes Sol Court's music and the landing before it with the owner's recorded market crowd in place of the murmur code
made, from the freesound workflow's download, and stages both beside its picks. First Lights has the old murmur mixed
into the music, so it is rendered again as the studio made it, its level in the music found, and taken out.

    python3 -I tools/stargrim/court_market.py --needed      # whether the art still has First Lights' own files
    python3 -I tools/stargrim/court_market.py <download> <First Lights' folder> <the studio's masters>

The new crowd is as loud as the old. Needs numpy and ffmpeg. To make both again, put First Lights' lines back in the
art's table.
"""

import hashlib
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
if __package__:
    from . import art
else:
    import art

RATE = 48000
COURT_S, ARRIVAL_S = 96, 57
# The studio's court lays its 25.6 s murmur four times, each 24 s after the last, every other one with its sides
# swapped, and crosses each into the next over 1.6 s (studio/source/cinema.py, `court`).
FIRST_S, EVERY_S, CROSS_S = -3.3, 24, 1.6
# The crowd laps this often, so that the loop holds five whole laps, and its two copies stand this far to each side.
LAP_S, SIDE = 19.2, 0.8
# The landing's last seconds fade into the court's own last seconds, the murmur with them, this long before its end.
FADE_S, HELD_S = 4, 0.58


def decoded(path):
    import numpy as np

    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, "f4").reshape(-1, 2).astype(float)


def encoded(sound):
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
                           "-c:a", "libopus", "-b:a", "224k", "-map_metadata", "-1", "-fflags", "+bitexact",
                           "-flags:a", "+bitexact", "-f", "ogg", "-"],
                          input=sound.astype("f4").tobytes(), capture_output=True, check=True).stdout


def old_murmur(court, bed):
    """The murmur as it stands in `court`: each pass of `bed` at the level that fits the music best."""
    import numpy as np

    bed, cross = bed.copy(), round(CROSS_S * RATE)
    fade = np.linspace(0, np.pi / 2, cross)[:, None]
    bed[:cross] *= np.sin(fade)
    bed[-cross:] *= np.cos(fade)
    passes = []
    for turn in range(4):
        laid = np.zeros_like(court)
        at = (np.arange(len(bed)) + round((FIRST_S + EVERY_S * turn) * RATE)) % len(court)
        np.add.at(laid, at, bed if turn % 2 == 0 else bed[:, ::-1])
        passes.append(laid.ravel())
    passes = np.stack(passes, 1)
    levels, *_ = np.linalg.lstsq(passes, court.ravel(), rcond=None)
    # Not there, or not lined up: nothing right could be taken out.
    if levels.min() <= 0 or levels.max() > 2 * levels.min():
        sys.exit(f"the old murmur does not fit the music: {levels}")
    return (passes @ levels).reshape(-1, 2)


def new_crowd(recording, murmur):
    """The recorded crowd over the whole court, two copies half a lap apart, one to each side, as loud as `murmur`."""
    import numpy as np

    lap = round(LAP_S * RATE)
    over = len(recording) - lap
    if over < 0:
        sys.exit("the crowd's recording is shorter than a lap")
    turn, fade = recording[:lap, 0].copy(), np.linspace(0, np.pi / 2, over)
    turn[:over] = turn[:over] * np.sin(fade) + recording[lap:, 0] * np.cos(fade)
    at = np.arange(len(murmur))
    left, right = turn[at % lap], turn[(at + lap // 2) % lap]
    near, far = np.sqrt((1 + SIDE) / 2), np.sqrt((1 - SIDE) / 2)
    crowd = np.stack([left * near + right * far, left * far + right * near], 1)
    return crowd * np.sqrt((murmur**2).mean() / (crowd**2).mean())


def remixed(court, arrival, bed, recording):
    """The court and the landing with the crowd in the murmur's place."""
    import numpy as np

    court, arrival = court[:COURT_S * RATE], arrival[:ARRIVAL_S * RATE].copy()
    murmur = old_murmur(court, bed)
    change = new_crowd(recording, murmur) - murmur
    tail, held = FADE_S * RATE, round(HELD_S * RATE)
    rise = np.linspace(0, 1, tail - held)
    fade = np.r_[np.sin((0.5 - 0.5 * np.cos(np.pi * rise)) * np.pi / 2), np.ones(held)][:, None]
    arrival[-tail:] += fade * change[-tail:]
    return court + change, arrival


def table_with(text, made):
    """The art's table with each file of `made`, by its name in the art, in its own line's place."""
    for name, (source, sha, size) in made.items():
        line = f"  '{name}': ['{source}', '{sha}', {size}],"
        text, found = re.subn(rf"^  '{re.escape(name)}': \[.*\],$", lambda _, line=line: line, text, flags=re.M)
        if found != 1:
            sys.exit(f"the art's table has {found} lines for {name}")
    art.table(text)
    return text


def needed(text):
    return any(name in ("raum/court", "raum/arrival") and not source.startswith("freesound/")
               for name, source, *_ in art.table(text))


def main():
    text = art.TABLE.read_text(encoding="utf-8")
    if sys.argv[1:] == ["--needed"]:
        print(str(needed(text)).lower())
        return
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    download, lights, masters = map(Path, sys.argv[1:])
    court, arrival = remixed(decoded(lights / "court.ogg"), decoded(lights / "arrival.ogg"),
                             decoded(masters / "city.ambience.wav"),
                             decoded(download / "picks/court.market.cut.wav"))
    made, stage = {}, download / "stage"
    stage.mkdir(exist_ok=True)
    for name, sound in (("court", court), ("arrival", arrival)):
        data = encoded(sound)
        sha = hashlib.sha256(data).hexdigest()
        (stage / f"{sha}.ogg").write_bytes(data)
        made[f"raum/{name}"] = (f"freesound/{name}.ogg", sha, len(data))
    art.TABLE.write_text(table_with(text, made), encoding="utf-8")
    print("Sol Court's music and the landing staged; the art's table written")


if __name__ == "__main__":
    main()

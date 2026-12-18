"""Draw The Hollow Orbit's sound out of its score, `sound/score.js`, where ChatGPT's packager wrote its three banks.

The banks are three lines of the script: `const music=` (each cue's loops, MP3 in base64, with their lengths),
`const effects=` (each effect's channels and its 8-bit companded samples in base64) and `const ambients=` (each
room's loop, MP3). The loops come out as the MP3 files they are: a cue's first layer under the cue's name, a second
as `<cue>-2.mp3`, a room's as `room-<room>.mp3`. The effects, then the Lattice Bulwark v3.3's four new ones from its
own score, come out packed into one file, `effects.bin`, one after another as the banks hold them; `effects.json`
gives each effect's channels, and where its bytes start in the pack and how many there are.
"""

import base64
import json
from pathlib import Path
import re

PACKS = ("mission", "bulwark")
SCORE = "mission/Stargrim-The-Hollow-Orbit-v3.3.1/sound/score.js"
BULWARK = "bulwark/Stargrim-Lattice-Bulwark-v3.3/mission/sound/score.js"
BULWARK_EFFECTS = ("bwDeathR", "bwRage", "bwSeed", "bwHatch")


def bank(text, name):
    """The bank the line `const <name>=` of the score's `text` holds."""
    found = re.search(rf"^const {name}=(\{{.*\}})$", text, re.M)
    if not found:
        raise ValueError(f"the score has no bank {name}")
    return json.loads(found.group(1))


def files_of(text, bulwark=None):
    """Each file the score's `text` holds, by its name, as bytes, with the Bulwark's new effects from its score's
    text `bulwark`, where given."""
    files = {}
    for cue, layers in bank(text, "music").items():
        for number, layer in enumerate(layers, 1):
            files[f"{cue}.mp3" if number == 1 else f"{cue}-{number}.mp3"] = base64.b64decode(layer["b64"])
    for room, loop in bank(text, "ambients").items():
        files[f"room-{room}.mp3"] = base64.b64decode(loop["b64"])
    effects = bank(text, "effects")
    if bulwark is not None:
        added = bank(bulwark, "effects")
        for name in BULWARK_EFFECTS:
            if name in effects:
                raise ValueError(f"the mission already has the effect {name}")
            effects[name] = added[name]
    pack, index = bytearray(), {}
    for name, (channels, data) in effects.items():
        samples = base64.b64decode(data)
        if channels not in (1, 2) or len(samples) % channels:
            raise ValueError(f"the effect {name} is not whole frames of {channels} channels")
        index[name] = [channels, len(pack), len(samples)]
        pack += samples
    files["effects.bin"] = bytes(pack)
    files["effects.json"] = json.dumps(index, separators=(",", ":")).encode()
    return files


def derive(stage: Path) -> dict[str, bytes]:
    """The score's files, read out of the staged mission and Bulwark at `stage`."""
    return files_of((stage / SCORE).read_text(encoding="utf-8"), (stage / BULWARK).read_text(encoding="utf-8"))

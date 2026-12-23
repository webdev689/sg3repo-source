"""Recover The Hollow Orbit's first album, the game's music, from the original mission pack.

The pack's sound/score.js holds each place's loop as an MP3, and each fight's drums as a second one. Keep the timing
pilot and guard samples for the page's sample-rate-aware loop cut. The art table checks the encoded bytes before
publication.
"""

from base64 import b64decode
import json
from pathlib import Path

if __package__:
    from .intake import MISSION
else:
    from intake import MISSION

PACKS = ("mission",)
SOURCE = Path("mission") / MISSION / "sound/score.js"
# Each track's seconds, which the page's audioBank.ts holds too, and the fights, whose drums are a second recording.
TRACKS = {
    "title": 19.2, "survey": 19.2, "wreck": 19.2, "identity": 38.4, "signal": 19.2, "hunt": 38.4,
    "bulwark": 38.4, "release": 19.2, "sky": 19.2, "siege": 38.4, "arrival": 28.8, "aftermath": 28.8,
}
FIGHTS = ("hunt", "bulwark", "siege")


def derive(stage: Path) -> dict[str, bytes]:
    """Read the JSON declaration only. Leave the mission's effects untouched."""
    prefix = "const music="
    with (stage / SOURCE).open(encoding="utf-8") as source:
        line = next((line for line in source if line.startswith(prefix)), None)
    if not line:
        raise ValueError("Missing Hollow Orbit music bank")
    music = json.loads(line[len(prefix):])
    files = {}
    for cue, seconds in TRACKS.items():
        layers = music.get(cue) if isinstance(music, dict) else None
        names = [cue, f"{cue}.drums"] if cue in FIGHTS else [cue]
        if not isinstance(layers, list) or len(layers) != len(names):
            raise ValueError(f"Expected {len(names)} recordings for {cue}")
        for name, layer in zip(names, layers):
            encoded = layer.get("b64") if isinstance(layer, dict) else None
            if not isinstance(encoded, str) or not encoded or layer.get("dur") != seconds:
                raise ValueError(f"Expected a loop of {seconds} seconds for {name}")
            files[f"{name}.mp3"] = b64decode(encoded, validate=True)
    return files

"""Recover the two Hollow Orbit WebGPU v6 exploration cues from the original mission pack.

The v6 manifest identifies the same MP3s as the 3.3.1 mission's sound/score.js.
Keep the timing pilot and guard samples for the page's sample-rate-aware loop cut.
The art table checks the encoded bytes before publication.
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
CUES = ("signal", "wreck")


def derive(stage: Path) -> dict[str, bytes]:
    """Read the JSON declaration only. Leave mission effects and the rest of the score untouched."""
    prefix = "const music="
    with (stage / SOURCE).open(encoding="utf-8") as source:
        line = next((line for line in source if line.startswith(prefix)), None)
    if not line:
        raise ValueError("Missing Hollow Orbit music bank")
    music = json.loads(line[len(prefix):])
    files = {}
    for cue in CUES:
        layers = music.get(cue) if isinstance(music, dict) else None
        if not isinstance(layers, list) or len(layers) != 1 or not isinstance(layers[0], dict):
            raise ValueError(f"Expected one v6 layer for {cue}")
        layer = layers[0]
        encoded = layer.get("b64")
        if layer.get("dur") != 19.2 or not isinstance(encoded, str) or not encoded:
            raise ValueError(f"Expected a 19.2 second v6 loop for {cue}")
        files[f"{cue}.mp3"] = b64decode(encoded, validate=True)
    return files

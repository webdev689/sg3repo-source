"""Pack the selected effects into one download. Loops stay separate for playback on demand.

Each offset and size covers a whole WAV, header included. The selected gains already include the review trims.
Keep the original effects and clocks. Give each mission cue its own orchestration and combat pulse.
"""

import hashlib
import json
import math
from pathlib import Path
import re

PACKS = ("audio-v3",)


def check_bank(bank):
    """Refuse an incomplete selection or a reference to a sound outside the selected bank."""
    if bank["version"] != 2 or bank["revision"] != 3 or bank["locked"] is not True:
        raise ValueError("Expected the locked Stargrim mix v3")
    slots, routes, sequences = bank["slots"], bank["routes"], bank["sequences"]
    if len(slots) != 66 or sum(slot["loop"] is True for slot in slots.values()) != 11:
        raise ValueError("Expected 55 effects and 11 loops")
    if len(routes) != 633 or len(sequences) != 64:
        raise ValueError("Expected 633 routes and 64 sequences")
    for event, route in routes.items():
        if route["slot"] is not None and route["slot"] not in slots:
            raise ValueError(f"Unknown slot for {event}")
        if "sequence" in route and route["sequence"] not in sequences:
            raise ValueError(f"Unknown sequence for {event}")
    for name, sequence in sequences.items():
        for cue in sequence["cues"]:
            if cue["id"] not in slots and cue["id"] not in routes:
                raise ValueError(f"Unknown cue in {name}")


def arrange(index):
    """Substitute only the music routes, inheriting the gain of each approved parent once."""
    slots, routes = index["slots"], index["routes"]
    gains = {event: slots[route["slot"]]["gain"] for event, route in routes.items()
             if event.startswith("orbit.score.") and event.endswith(".0")}
    for event, route in routes.items():
        match = re.fullmatch(r"orbit[.]score[.]([a-z]+)[.]([01])", event)
        if not match:
            continue
        cue, layer = match.groups()
        name = ("theme-" if layer == "0" else "pulse-") + cue
        slots[name] = {"gain": gains[f"orbit.score.{cue}.0"], "file": f"audio-v3/{name}"}
        route.pop("reason", None)
        route["slot"] = name


def derive(stage: Path) -> dict[str, bytes]:
    """Read and verify every selected recording, including the loops served directly from the staged pack."""
    runtime = stage / PACKS[0] / "Runtime"
    bank = json.loads((runtime / "bank.json").read_bytes())
    check_bank(bank)
    effects, slots = bytearray(), {}
    for name, slot in sorted(bank["slots"].items()):
        if not re.fullmatch(r"[a-z0-9-]+", name) or slot["path"] != f"Audio/{name}.wav":
            raise ValueError(f"Unexpected recording path for {name}")
        data = (runtime / slot["path"]).read_bytes()
        if hashlib.sha256(data).hexdigest() != slot["sha256"]:
            raise ValueError(f"Wrong SHA-256 for {name}")
        gain = slot["gain"]
        if type(gain) not in (int, float) or not math.isfinite(gain) or gain <= 0:
            raise ValueError(f"Invalid gain for {name}")
        if slot["loop"] is True:
            slots[name] = {"gain": gain, "file": f"{PACKS[0]}/{name}"}
        elif slot["loop"] is False:
            slots[name] = {"gain": gain, "offset": len(effects), "size": len(data)}
            effects.extend(data)
        else:
            raise ValueError(f"Invalid loop flag for {name}")
    index = {"revision": bank["revision"], "slots": slots, "routes": bank["routes"], "sequences": bank["sequences"]}
    arrange(index)
    manifest = json.dumps(index, sort_keys=True, separators=(",", ":")).encode()
    return {"effects.bin": bytes(effects), "index.json": manifest}

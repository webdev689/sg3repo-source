"""Pack Stargrim's approved SFX 01 takes without transcoding or changing their timing.

Give intake.py the pinned final ZIP and --only sfx-01. Run derive.py on that stage with --only sfx.
A little-endian uint32 prefixes the UTF-8 JSON index. Each [offset, size] addresses one whole MP3,
in bytes from the end of the index. Two Bulwark events share one recording.
"""

from collections import Counter
from hashlib import sha256
import json
import re

PACKS = ("sfx-01",)


def bank(root, selection):
    """Use only the chosen files. Never replace a retained sound or reuse a first-round take for a redo."""
    clips = bytearray()
    cues = {}
    for number, row in sorted(selection.items()):
        if row["status"] == "keep_current" and row["audio"] is None and row["take"] is None:
            continue
        take = row["take"]
        if row["status"] != "approved" or take not in ("A", "B") or row["selection_round"] not in (1, 2):
            raise ValueError(f"Unresolved sound {number}")
        file = row["audio"]["files"]["mp3"]
        path = file["path"]
        if (not re.fullmatch(r"mp3/[0-9]{3}[AB]-[A-Za-z0-9-]+\.mp3", path)
                or not path.startswith(f"mp3/{number}{take}-")
                or path.endswith("-R2.mp3") != (row["selection_round"] == 2)):
            raise ValueError(f"Wrong take for {number}")
        data = (root / path).read_bytes()
        if not data or len(data) != file["bytes"] or sha256(data).hexdigest() != file["sha256"]:
            raise ValueError(f"Wrong size or SHA-256 for {path}")
        if not row["review_keys"]:
            raise ValueError(f"No cue for {number}")
        for key in row["review_keys"]:
            if key in cues or not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9.]*", key):
                raise ValueError(f"Invalid or duplicate cue {key}")
            cues[key] = [len(clips), len(data)]
        clips.extend(data)
    header = json.dumps({"version": 1, "cues": cues}, sort_keys=True, separators=(",", ":")).encode()
    return len(header).to_bytes(4, "little") + header + clips


def derive(stage):
    root = stage / PACKS[0]
    manifest = json.loads((root / "Manifest.json").read_bytes())
    cues = manifest["cues"]
    if (manifest["review"] != "SFX 01" or manifest["stage"] != "final" or manifest["pending_count"] != 0
            or set(cues) != {f"{i:03}" for i in range(1, 215)}
            or Counter(c["take"] for c in cues.values()) != {"A": 105, "B": 98, None: 11}
            or Counter(c["selection_round"] for c in cues.values() if c["take"]) != {1: 185, 2: 18}):
        raise ValueError("Expected both completed rounds of SFX 01")
    return {"bank.bin": bank(root, cues)}

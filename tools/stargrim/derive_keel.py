"""The Keel's two ships out of The Hollow Orbit's `assets/keel.js`: the deck and the hull.

Each is a line `const DECK={…};` (and `HULL`) carrying its vertex buffer gzipped in base64 (`packed`) and a PNG of
its atlas (`png`). The buffer comes out as the gzip it is (`deck.bin`), and the rest of the object as compact JSON
(`deck.json`). The PNGs are left: the mission paints both atlases itself, its palette (steel) never the one they
were baked in (crimson), so it never shows them.
"""

import base64
import json

PACKS = ("mission",)
SOURCE = "mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/keel.js"
SHIPS = {"DECK": "deck", "HULL": "hull"}


def parts(text):
    """The files the ships of the script `text` make, by name."""
    files = {}
    for line in text.splitlines():
        for name, file in SHIPS.items():
            head = f"const {name}="
            if not line.startswith(head):
                continue
            ship = json.loads(line[len(head) :].rstrip().removesuffix(";"))
            files[f"{file}.bin"] = base64.b64decode(ship.pop("packed"), validate=True)
            ship.pop("png")
            files[f"{file}.json"] = json.dumps(ship, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    missing = sorted(f"{file}.bin" for file in SHIPS.values() if f"{file}.bin" not in files)
    if missing:
        raise ValueError(f"keel.js has no {', '.join(missing)}")
    return files


def derive(stage):
    """The deck's and the hull's files, out of the staged mission."""
    return parts((stage / SOURCE).read_text(encoding="utf-8"))

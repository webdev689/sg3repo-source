"""The first-person arms' sheets and tables, out of The Hollow Orbit's `arms/arms.js`.

That script opens with `const ARMORY=` and its data as one line of JSON, ending at `;\\nconst round=`, as
`arms/refresh.cjs` splices it. Its icon strips, beacon hands and frag clasp come out as `.png` files, byte for byte.
Each skin tone's fifty weapon sheets come out as one `tone-<n>.bin`, their PNGs one after another, so a tone is one
fetch; `armory.json` names each sheet and its length in that order, beside the guns' clips, the Signal glyphs and the
hands' poses and ramps. The guns' own figures (magazine, timings) are the rules' constants, written in the code.
"""

import base64
import json

PACKS = ("mission",)
SOURCE = "mission/Stargrim-The-Hollow-Orbit-v3.3.1/arms/arms.js"
IMAGES = {"icons": "icons.png", "large": "large.png"}


def armory_of(script):
    """The ARMORY object at the top of `script`."""
    start = script.index("const ARMORY=") + len("const ARMORY=")
    end = script.index(";\nconst round=", start)
    return json.loads(script[start:end])


def png(text):
    return base64.b64decode(text, validate=True)


def files(script):
    """Each file drawn out of `script`, by its name."""
    armory = armory_of(script)
    out = {name: png(armory[key]) for key, name in IMAGES.items()}
    out["beacon.png"] = png(armory["beacon"]["image"])
    out["clasp.png"] = png(armory["clasp"]["image"])
    art = []
    for tone, sheets in sorted(armory["art"].items(), key=lambda item: int(item[0])):
        if int(tone) != len(art):
            raise ValueError(f"the armory's tones skip to {tone}")
        pack = [(key, png(text)) for key, text in sheets.items()]
        out[f"tone-{tone}.bin"] = b"".join(data for _, data in pack)
        art.append([[key, len(data)] for key, data in pack])
    table = {
        "clips": {gun: spec["clips"] for gun, spec in armory["guns"].items()},
        "glyphs": armory["glyphs"],
        "beacon": {key: value for key, value in armory["beacon"].items() if key != "image"},
        "clasp": {key: value for key, value in armory["clasp"].items() if key != "image"},
        "art": art,
    }
    out["armory.json"] = json.dumps(table, separators=(",", ":"), ensure_ascii=False).encode()
    return out


def derive(stage):
    return files((stage / SOURCE).read_text(encoding="utf-8"))

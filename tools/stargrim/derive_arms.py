"""The first-person arms' sheets and tables, out of The Hollow Orbit's `arms/arms.js`.

That script opens with `const ARMORY=` and its data as one line of JSON, ending at `;\\nconst round=`, as
`arms/refresh.cjs` splices it. Its icon strips come out as `.png` files, byte for byte, and
`armory.json` holds the guns' clips and the Signal glyphs. The guns' own figures (magazine, timings) are the rules'
constants, written in the code, and every gun and hand is now the gun kit's (`tools/guns`).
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
    table = {
        "clips": {gun: spec["clips"] for gun, spec in armory["guns"].items()},
        "glyphs": armory["glyphs"],
    }
    out["armory.json"] = json.dumps(table, separators=(",", ":"), ensure_ascii=False).encode()
    return out


def derive(stage):
    return files((stage / SOURCE).read_text(encoding="utf-8"))

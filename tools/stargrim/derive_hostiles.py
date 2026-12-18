"""The hostiles' atlases and tables, out of The Hollow Orbit's `hostiles/hostiles.js`.

The build writes that script as `;(` + the runtime `player.js` + `)(` + its data as one line of JSON + `);`. Each
colour page's PNG comes out as `<page>.png`, byte for byte; the rest of the data the runtime reads (each page's cel
size and clips, the variants, the awakening's sockets and the Bulwark's contacts) as `hostiles.json`. The organ
points, the anchors and the proportions are the rules' constants, written in the code.
"""

import base64
import json

PACKS = ("mission",)
SOURCE = "mission/Stargrim-The-Hollow-Orbit-v3.3.1/hostiles/hostiles.js"
TABLE = ("variants", "awaken", "contacts")


def data_of(script):
    """The data the runtime is called with: the JSON after the runtime's closing `})(`, up to the final `);`."""
    start = script.rindex("\n})(") + len("\n})(")
    end = script.rindex(");")
    return json.loads(script[start:end])


def files(script):
    """Each file drawn out of the bundle `script`, by its name."""
    data = data_of(script)
    out = {}
    pages = {}
    for page, sheet in data["pages"].items():
        out[f"{page}.png"] = base64.b64decode(sheet["png"], validate=True)
        pages[page] = {key: value for key, value in sheet.items() if key != "png"}
    table = {"pages": pages, **{key: data[key] for key in TABLE}}
    out["hostiles.json"] = json.dumps(table, separators=(",", ":")).encode()
    return out


def derive(stage):
    return files((stage / SOURCE).read_text(encoding="utf-8"))

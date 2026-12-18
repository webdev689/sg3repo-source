"""The Lattice Bulwark v3.3's table, out of its `export/manifest.json`.

The fight draws the Bulwark from the package's two pages, `bulwark` (masks 0 and 1, then the left-first `death`) and
`bulwark-open` (masks 2 and 3, then the right-first `deathR`), which the art names as the package exports them. Of
the manifest the runtime reads only what those two pages need: each one's cel size, columns, clips, organ sites and
contacts, and which page each mask and each ending uses. The rest describes the package's own older kits.
"""

import json

PACKS = ("bulwark",)
SOURCE = "bulwark/Stargrim-Lattice-Bulwark-v3.3/export/manifest.json"
PAGES = ("bulwark", "bulwark-open")
FIELDS = ("w", "h", "cols", "anims", "sites", "contacts")


def table_of(manifest):
    """The table the runtime reads, from the package's `manifest`, as compact JSON."""
    pages = {page: {field: manifest["pages"][page][field] for field in FIELDS} for page in PAGES}
    used = set(manifest["bulwark"]["variants"]) | set(manifest["bulwark"]["endings"].values())
    if used != set(PAGES):
        raise ValueError("the Bulwark's masks and endings use pages other than " + ", ".join(PAGES))
    table = {"pages": pages, **manifest["bulwark"]}
    return json.dumps(table, separators=(",", ":")).encode()


def derive(stage):
    return {"bulwark.json": table_of(json.loads((stage / SOURCE).read_text(encoding="utf-8")))}

"""Read the final 55 iron and optic views, inspection icons, soldiers, blade and sound from the R5 release."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess

if __package__:
    from . import actor_armory, blade_art
else:
    import actor_armory
    import blade_art

PACKS = ("armory",)
SOURCE = "armory/Stargrim-Armory-v13-Handguns-R5.html"
DIGEST = "943129b7a3b323c56a69db4277765234a575e5cb921bebf1d8ef54195ebf617f"


def firearms(html):
    start = html.index(b'})({"views":') + 3
    data = html[start:html.index(b'});\n</script>', start) + 1]
    atlas = json.loads(data)
    if len(atlas["views"]) != 55 or not atlas["atlases"]:
        raise ValueError("incomplete Armory atlas")
    # A menu can open before a weapon has been equipped. Keep the 128px side
    # elevations available without decoding the actor or first-person sheets.
    icons = {key: view["icon"] for key, view in atlas["views"].items()}
    return {"firearms.json": data, "icons.json": json.dumps(icons, separators=(",", ":")).encode()}


def files(html):
    if sha256(html).hexdigest() != DIGEST:
        raise ValueError("expected Armory v13 R5")
    out = firearms(html)
    out["blade.bin"] = blade_art.derive(html)
    reader = Path(__file__).with_name("armory.cjs.in")

    def extract(section):
        return subprocess.run(
            ["node", "--permission", "--input-type=commonjs", "-e", reader.read_text(encoding="utf8"), "--", section],
            input=html, stdout=subprocess.PIPE, check=True,
        ).stdout

    catalog = json.loads(extract("catalog"))
    catalog["icons"] = json.loads(out["icons.json"])
    out["icons.json"] = json.dumps(catalog, separators=(",", ":")).encode()
    out["cues.bin"] = extract("cues")
    return out


def derive(stage):
    html = (stage / SOURCE).read_bytes()
    return {**files(html), **actor_armory.files(html)}

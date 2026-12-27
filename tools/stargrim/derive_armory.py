"""The guns in the hand, their side views and the soldiers who carry them, as tools/guns draws them, and the blade and
sound of the R5 release."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess

if __package__:
    from . import blade_art
else:
    import blade_art

PACKS = ("armory", "coded-guns")
SOURCE = "armory/Stargrim-Armory-v13-Handguns-R5.html"
CODED = "coded-guns"
DIGEST = "943129b7a3b323c56a69db4277765234a575e5cb921bebf1d8ef54195ebf617f"


def side_views(coded):
    """Each gun's side view with each of its sights, for a menu that opens before any gun is in the hand."""
    return {gun: [view["icon"] for view in art["views"]] for gun, art in json.loads(coded).items()}


def files(html, coded, fits):
    if sha256(html).hexdigest() != DIGEST:
        raise ValueError("expected Armory v13 R5")
    reader = Path(__file__).with_name("armory.cjs.in")

    def extract(section):
        return subprocess.run(
            ["node", "--permission", "--input-type=commonjs", "-e", reader.read_text(encoding="utf8"), "--", section],
            input=html, stdout=subprocess.PIPE, check=True,
        ).stdout

    catalog = json.loads(extract("catalog"))
    catalog["icons"] = side_views(coded)
    catalog["fits"] = json.loads(fits)
    return {
        "firearms.json": coded, "icons.json": json.dumps(catalog, separators=(",", ":")).encode(),
        "blade.bin": blade_art.derive(html), "cues.bin": extract("cues"),
    }


def derive(stage):
    html = (stage / SOURCE).read_bytes()
    coded, fits, soldiers = ((stage / CODED / part).read_bytes() for part in ("firearms.json", "fits.json", "actors.bin"))
    return {**files(html, coded, fits), "actors.bin": soldiers}

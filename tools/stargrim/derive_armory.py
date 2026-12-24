"""Read the final 55 iron and optic views, inspection icons, soldiers, blade and sound from the R5 release, and give
its long guns the human hands it has only for the handguns, and Barrage the reload of `bake_barrage.py`."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile

if __package__:
    from . import actor_armory, blade_art, render_env
else:
    import actor_armory
    import blade_art
    import render_env

PACKS = ("armory", "long-gun-hands")
PINS = ("Pillow==13.0.0", "numpy==2.3.5")
SOURCE = "armory/Stargrim-Armory-v13-Handguns-R5.html"
HANDS = "long-gun-hands/hands.json"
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


def fit_hands(data, pack):
    """The Armory's atlas with the pack's hands on each view that has none: six tones, a tile or null each frame."""
    art, extra = json.loads(data), json.loads(pack)
    views, hands = art["views"], extra["views"]
    if hands.keys() != {key for key, view in views.items() if not view.get("hands")}:
        raise ValueError("the hands are not for the views that need them")
    tiles, pages = len(art["at"]), len(art["atlases"])

    def moved(tile):
        return tile and [tile[0] + tiles, *tile[1:]]

    for key, tones in hands.items():
        view = views[key]
        frames = {"fire": view["fire"]["frames"], "aim": view["aim"]["cells"], "reload": view["reload"]["cells"]}
        if len(tones) != 6 or any(
            hand.keys() != {"held", "rest", *frames} or any(len(hand[clip]) != len(frames[clip]) for clip in frames)
            for hand in tones
        ):
            raise ValueError(f"the hands of {key} miss a tone, a pose or a frame")
        view["hands"] = [
            {pose: [moved(tile) for tile in drawn] if pose in frames else moved(drawn)
             for pose, drawn in hand.items()}
            for hand in tones
        ]
    art["at"] += [[page + pages, *box] for page, *box in extra["at"]]
    art["atlases"] += extra["atlases"]
    return json.dumps(art, separators=(",", ":")).encode()


def redraw(data):
    """The atlas with Barrage's reload and the Crimson long guns' flashes drawn anew, no black round a scope, and
    Barrage's carrying handle level."""
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        atlas, loaded, lit, clear, out = (
            folder / f"{name}.json" for name in ("atlas", "loaded", "lit", "clear", "out"))
        atlas.write_bytes(data)
        barrage, crimson, scopes, handle = (
            Path(__file__).with_name(f"bake_{name}.py") for name in ("barrage", "crimson", "scopes", "handle"))
        render_env.run(folder, PINS, (barrage, atlas, loaded), (crimson, loaded, lit), (scopes, lit, clear),
                       (handle, clear, out))
        return out.read_bytes()


def long_guns(stage):
    """The finished atlas of the guns in the hand."""
    drawn = firearms((stage / SOURCE).read_bytes())["firearms.json"]
    return redraw(fit_hands(drawn, (stage / HANDS).read_bytes()))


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
    return {**files(html), **actor_armory.files(html), "firearms.json": long_guns(stage)}

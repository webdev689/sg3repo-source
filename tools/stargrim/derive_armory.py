"""The guns in the hand, their side views and the soldiers who carry them, as tools/guns draws them, and the blade and
sound of the R5 release. The ordnance weapons still take their arms from the release's own guns, `long_guns`."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile

if __package__:
    from . import blade_art, render_env
else:
    import blade_art
    import render_env

PACKS = ("armory", "coded-guns", "gun-fittings")
PINS = ("Pillow==13.0.0", "numpy==2.3.5")
SOURCE = "armory/Stargrim-Armory-v13-Handguns-R5.html"
HANDS = "long-gun-hands/hands.json"
SOLDIERS = "coded-guns/actors.bin"
FITTED = "gun-fittings"
DIGEST = "943129b7a3b323c56a69db4277765234a575e5cb921bebf1d8ef54195ebf617f"


def firearms(html):
    start = html.index(b'})({"views":') + 3
    data = html[start:html.index(b'});\n</script>', start) + 1]
    atlas = json.loads(data)
    if len(atlas["views"]) != 55 or not atlas["atlases"]:
        raise ValueError("incomplete Armory atlas")
    return data


def side_views(coded):
    """Each gun's side view with each of its sights, for a menu that opens before any gun is in the hand."""
    return {gun: [view["icon"] for view in art["views"]] for gun, art in json.loads(coded).items()}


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
    """The release's atlas of the guns in the hand, finished."""
    drawn = firearms((stage / SOURCE).read_bytes())
    return redraw(fit_hands(drawn, (stage / HANDS).read_bytes()))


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
    html, coded, fits = (
        (stage / name).read_bytes() for name in (SOURCE, f"{FITTED}/firearms.json", f"{FITTED}/fits.json"))
    return {**files(html, coded, fits), "actors.bin": (stage / SOLDIERS).read_bytes()}

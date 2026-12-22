"""Stage the pinned Hollow Orbit runtime and the matching Pause atlases without executing either kit."""

import base64
from contextlib import ExitStack
import json
import re
from io import BytesIO
import os
import subprocess
from pathlib import Path
import tempfile
from zipfile import ZipFile

if __package__:
    from . import dialogue_takes, intake
else:
    import dialogue_takes
    import intake

KIT = {
    "file": "Stargrim-Original-Audio-v15-Kit.zip",
    "bytes": "431704070",
    "sha256": "3d6295e1340771d3e5a7e7e8a2a26d7230b9add5d2c4563d180fb3c3f848a079",
}

# The selector and banner use the original transparent glyphs from Pause v2.
HERALDRY = {
    "pause/glyphs": "Stargrim-Brand-Kit-v1.3/UI/Pause/Atlas/glyphs.png",
    "pause/seals": "Stargrim-Brand-Kit-v1.3/UI/Pause/Atlas/seals.png",
}
ATLAS = {*HERALDRY, "pause/panoramas"}


CREW = {"pause/starfarers", *(f"pause/faction-{index}" for index in range(4))}


def roster_art(bundle):
    """Select the original glyphs and idle strips without importing or running the archived TypeScript."""
    path = "studio/crew/portrait-art.ts"
    data = bundle.read(path).decode("utf-8")
    glyphs = re.search(r"^export const glyphs = (\[.*\])", data, re.M)
    strips = re.search(r'^export const strips = "([A-Za-z0-9+/=]+)"', data, re.M)
    prefix = "data:image/png;base64,"
    images = json.loads(glyphs[1]) if glyphs else []
    if len(images) != 4 or any(not uri.startswith(prefix) for uri in images) or not strips:
        raise ValueError(f"Invalid roster art in {path}")
    result = {f"pause/faction-{i}": base64.b64decode(uri[len(prefix):], validate=True)
              for i, uri in enumerate(images)}
    script = Path(__file__).with_name("starfarer.cjs.in").read_text(encoding="utf-8")
    result["pause/starfarers"] = subprocess.check_output(
        ["node", "--permission", "--input-type=commonjs", "-e", script],
        input=base64.b64decode(strips[1], validate=True))
    return result


def atlas_only(files):
    return all(name in ATLAS for name, *_ in files)


def landscapes(source, dest, sha, size):
    """Render the approved strips from source, with no access to files or the network."""
    script = Path(__file__).with_name("pause.cjs.in").read_bytes()
    raw = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=script)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("xb") as output:
        intake.digest(BytesIO(raw), {"file": source, "bytes": size, "sha256": sha}, output)


def stage_atlas(root, name, source, dest, sha, size):
    """Read only an approved, ordinary atlas file from the v18 art tree."""
    path = root / source
    if source != "derived/" + name + ".png" or path.is_symlink() or path.resolve() != root.resolve() / source:
        raise ValueError(f"Invalid Pause atlas path for {name}: {path}")
    if not path.is_file():
        raise ValueError(f"Missing {path}. Apply the v18 art patch or set SG3_ART to its studio/art directory.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with path.open("rb") as data, dest.open("xb") as output:
        intake.digest(data, {"file": source, "bytes": size, "sha256": sha}, output)


def uses_kit(files):
    """The kit already contains the runtime versions of both the art and the sound."""
    return any(name == "studio/index" for name, *_ in files)


# The studio predates these packs. Route by staged source so a shared atlas
# or a renamed cue always comes from the same package as its original.
SEPARATE = (
    "audio-v3/", "derived/score/", "derived/film/", "firstlights/", "derived/v6/",
    "derived/field/", "derived/palms/", "derived/rack/", "derived/travel/",
    "derived/rescue/", "derived/soldier/", "derived/aftermath/", "derived/foley/",
    "vehicle/", "derived/panther/", "derived/armory/", "derived/bridge/", "derived/chart/",
    "derived/lattice/", "derived/flicker/", "derived/flicker_voice/",
)


def held(files):
    """The part of the runtime art supplied by the studio archive."""
    return [row for row in files if not row[1].startswith(SEPARATE)]


def cached(cache):
    """Use a supplied ZIP, or a matching published volume when registered in the release table."""
    archive = cache / KIT["file"]
    if archive.is_file():
        return archive
    for row in intake.read_rows("delivery.tsv", "volume").values():
        if all(row[key] == value for key, value in KIT.items()):
            cache.mkdir(parents=True, exist_ok=True)
            return intake.fetch(cache, row)
    raise ValueError(f"Supply {archive} or stage the approved kit with art.py --kit before deployment.")


def stage(files, archive, target, *, download=False):
    """Verify the pinned archives and all requested files before publishing the new directory."""
    checkout = Path(__file__).resolve().parents[2]
    files = tuple(files)
    art = Path(os.environ.get("SG3_ART") or checkout.parent / "studio/art")
    local = bool(os.environ.get("SG3_ART")) or (art / "derived/pause/panoramas.png").is_file()
    if any(path.resolve().is_relative_to(checkout) for path in (archive, target)):
        raise ValueError("Keep the kit and its stage outside the checkout")
    if target.exists() or target.is_symlink():
        raise ValueError(f"Choose a new output folder. {target} already exists.")
    with ExitStack() as stack:
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = Path(stack.enter_context(tempfile.TemporaryDirectory(dir=target.parent)))
        out = temp / "art"
        bundle = brand = roster = None
        if not atlas_only(files):
            stream = stack.enter_context(archive.open("rb"))
            intake.digest(stream, KIT)
            stream.seek(0)
            bundle = stack.enter_context(ZipFile(stream))
        takes = []
        for name, source, sha, size in files:
            if name in dialogue_takes.TAKES:
                takes.append((name, source, sha, size))
                continue
            dest = out / intake.safe_name(source)
            if name in CREW:
                if roster is None:
                    roster = roster_art(bundle)
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("xb") as output:
                    intake.digest(BytesIO(roster[name]), {"file": source, "bytes": size, "sha256": sha}, output)
                continue
            if name == "pause/panoramas" and (not local or sha ==
                    "87d8bdbebc4c786e95eedce2bf7057573bdd92f36201ab019667ef714ef5577f"):
                landscapes(source, dest, sha, size)
                continue
            if local and name in ATLAS:
                stage_atlas(art, name, source, dest, sha, size)
                continue
            kit = bundle
            member = "studio/art/" + source
            if name in HERALDRY:
                if brand is None:
                    chosen = {"brand": intake.read_rows("packs.tsv", "key")["brand"]}
                    volumes = intake.read_rows("delivery.tsv", "volume")
                    packs = intake.locate(archive.parent, temp, chosen, volumes, download)
                    brand = stack.enter_context(ZipFile(packs["brand"]))
                kit = brand
                member = HERALDRY[name]
            try:
                info = kit.getinfo(member)
            except KeyError as exc:
                raise ValueError(f"Missing {member} for {name}") from exc
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"Symlink in {member}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with kit.open(info) as data, dest.open("xb") as output:
                intake.digest(data, {"file": member, "bytes": size, "sha256": sha}, output)
        dialogue_takes.stage(takes, out)
        if target.exists() or target.is_symlink():
            raise ValueError("Refusing to replace a folder created during staging")
        out.rename(target)

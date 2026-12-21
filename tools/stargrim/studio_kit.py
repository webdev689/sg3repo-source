"""Stage the runtime subset of the approved Hollow Orbit kit without running its offline build."""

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


def uses_kit(files):
    """The kit already contains the runtime versions of both the art and the sound."""
    return any(name == "studio/index" for name, *_ in files)


# The studio predates these packs. Route by staged source so a shared atlas
# or a renamed cue always comes from the same package as its original.
SEPARATE = (
    "audio-v3/", "derived/score/", "firstlights/",
    "derived/field/", "derived/palms/", "derived/rack/", "derived/travel/",
    "derived/rescue/", "derived/soldier/", "derived/aftermath/", "derived/foley/",
    "vehicle/", "derived/panther/",
)


def held(files):
    """The part of the runtime art supplied by the studio archive."""
    return [row for row in files if not row[1].startswith(SEPARATE) and row[1] != "opening/work/score.ogg"]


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


def stage(files, archive, target):
    """Verify the whole ZIP first. Make the stage visible only after every requested file verifies."""
    checkout = Path(__file__).resolve().parents[2]
    if any(path.resolve().is_relative_to(checkout) for path in (archive, target)):
        raise ValueError("Keep the kit and its stage outside the checkout")
    if target.exists() or target.is_symlink():
        raise ValueError(f"Choose a new output folder. {target} already exists.")
    with archive.open("rb") as stream:
        intake.digest(stream, KIT)
        stream.seek(0)
        target.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(stream) as bundle, tempfile.TemporaryDirectory(dir=target.parent) as temp:
            out = Path(temp) / "art"
            takes = []
            for name, source, sha, size in files:
                if name in dialogue_takes.TAKES:
                    takes.append((name, source, sha, size))
                    continue
                dest = out / intake.safe_name(source)
                member = "studio/art/" + source
                try:
                    info = bundle.getinfo(member)
                except KeyError as exc:
                    raise ValueError(f"Missing {member} for {name}") from exc
                if (info.external_attr >> 16) & 0o170000 == 0o120000:
                    raise ValueError(f"Symlink in {member}")
                dest.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(info) as data, dest.open("xb") as output:
                    intake.digest(data, {"file": member, "bytes": size, "sha256": sha}, output)
            dialogue_takes.stage(takes, out)
            if target.exists() or target.is_symlink():
                raise ValueError("Refusing to replace a folder created during staging")
            out.rename(target)

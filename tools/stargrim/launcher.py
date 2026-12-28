"""Stage the Stargrim launcher with its verified local media outside the checkout."""

import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import BadZipFile

if __package__:
    from . import intake
else:
    import intake


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "site" / "launcher"
KIT = intake.read_rows("packs.tsv", "key")["launcher-v1"]


def stage(kit, target):
    target = target.resolve()
    if target == ROOT or ROOT in target.parents:
        raise ValueError("Stage the launcher outside the checkout.")
    if target.exists():
        raise ValueError("Choose a fresh output folder.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as scratch:
        # Pin the bytes of the checker before running it. Never execute from a caller's existing folder.
        archive = Path(scratch) / KIT["file"]
        with kit.open("rb") as source, archive.open("xb") as copy:
            intake.digest(source, KIT, copy)
        pack = Path(scratch) / "kit"
        intake.extract(archive, pack)
        for file in SOURCE.iterdir():
            if file.suffix in {".html", ".css", ".js", ".json"} and file.is_file():
                shutil.copyfile(file, pack / "dist" / file.name)
        # The launcher and website share the same film catalogue at the site root.
        shutil.copyfile(SOURCE.parent / "field.js", pack / "field.js")
        subprocess.run(["node", "check.mjs", "--sync"], cwd=pack, check=True)
        target.mkdir()
        try:
            (pack / "field.js").rename(target / "field.js")
            (pack / "dist").rename(target / "launcher")
        except OSError:
            (target / "field.js").unlink(missing_ok=True)
            target.rmdir()
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kit", required=True, type=Path, help=KIT["file"])
    parser.add_argument("--stage", required=True, type=Path, help="New folder to serve at the root")
    args = parser.parse_args()
    stage(args.kit, args.stage)
    print("Serve", args.stage, "and open /launcher/")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, BadZipFile, subprocess.CalledProcessError) as error:
        sys.exit(f"Launcher staging failed. {error}")

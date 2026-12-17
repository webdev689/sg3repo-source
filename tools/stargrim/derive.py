"""Draw the files the game plays out of ChatGPT's staged builds, where a build carries them inside another file.

The mission's modules carry their atlases, sounds and tables as text inside their scripts. Each `derive_<name>.py`
beside this one reads them out of the staged builds: its `derive(stage)` gives each file it makes, by its name, as
bytes, the same bytes every time, and its `PACKS` names the packages it reads. They are written under
`<stage>/derived/<name>/`, where the art's table names them like any other file of the staged builds.
"""

import argparse
import importlib
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent


def modules():
    """Each deriver beside this file, by its name: `derive_hostiles.py` is `hostiles`."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    names = sorted(path.stem.removeprefix("derive_") for path in HERE.glob("derive_*.py"))
    return {name: importlib.import_module(f"derive_{name}") for name in names}


def derivers():
    """Each deriver's `derive`, by its name."""
    return {name: module.derive for name, module in modules().items()}


def packs():
    """The packages each deriver reads (its `PACKS`), by its name, so the deploy stages them first."""
    return {name: tuple(module.PACKS) for name, module in modules().items()}


def write(stage, name, files):
    """Writes `files`, each file's bytes by its name, under `<stage>/derived/<name>/`, only where it changed."""
    folder = stage / "derived" / name
    for file, data in sorted(files.items()):
        if ".." in Path(file).parts or Path(file).is_absolute():
            raise ValueError(f"{name} derives {file}, outside its folder")
        target = folder / file
        if target.is_file() and target.read_bytes() == data:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def derive(stage, only=None):
    """Derives every deriver's files, or only those named in `only`, from the staged builds at `stage`."""
    for name, make in derivers().items():
        if only is None or name in only:
            write(stage, name, make(stage))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", type=Path, help="The staged builds (intake.py --stage)")
    parser.add_argument("--only", nargs="+", help="Only these derivers")
    args = parser.parse_args()
    derive(args.stage, args.only)


if __name__ == "__main__":
    main()

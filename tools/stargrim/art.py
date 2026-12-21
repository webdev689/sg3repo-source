"""Hold the game's art table to ChatGPT's staged builds, and put each file the art's bucket lacks into it.

The table is `client/src/platform/art.ts`: each file the game plays, the file of the staged builds it comes from, the
SHA-256 of its bytes and its size. The art's Worker serves each by its hash, so a file once put is never put again.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
if __package__:
    from . import derive, dialogue_takes, intake, studio_kit
else:
    import derive
    import dialogue_takes
    import intake
    import studio_kit

ROOT = Path(__file__).resolve().parents[2]
TABLE = ROOT / "client/src/platform/art.ts"
LINE = re.compile(r"^\s*'([A-Za-z0-9./-]+)': \['([A-Za-z0-9._/-]+)', '([0-9a-f]{64})', (\d+)\],$")


def table(text):
    """Each file of the art in `text`, the table's source: its name, its file under the staged builds, its hash and
    its size. A line that names a file but does not read as one is refused, so no file is missed."""
    files = []
    for number, line in enumerate(text.splitlines(), 1):
        found = LINE.match(line)
        if found:
            name, source, sha, size = found.groups()
            if any(part in ("", ".", "..") for part in source.split("/")) or "." not in source.rsplit("/", 1)[-1]:
                raise ValueError(f"line {number}: {source} is not a file under the staged builds")
            files.append((name, source, sha, int(size)))
        elif re.match(r"^\s*['\"]?[^'\":/]+(?:/[^'\":]*)?['\"]?: \[", line):
            raise ValueError(f"line {number} names a file of the art but does not read as one: {line.strip()}")
    names = [name for name, *_ in files]
    if len(set(names)) != len(names):
        raise ValueError("the art names a file twice")
    if not files:
        raise ValueError("the art's table names no file")
    return files


def key(source, sha):
    """The file's name in the bucket: its hash and its ending."""
    return sha + source[source.rindex("."):]


def holds(path, sha, size):
    """Whether the file at `path` is the one the table names."""
    if not path.is_file() or path.stat().st_size != size:
        return False
    value = hashlib.sha256()
    with path.open("rb") as stream:
        while block := stream.read(1024 * 1024):
            value.update(block)
    return value.hexdigest() == sha


def check(files, stage):
    """The files of `files` that the staged builds at `stage` do not hold as the table names them."""
    return [name for name, source, sha, size in files if not holds(stage / source, sha, size)]


def served(url):
    """Whether the art's Worker serves `url`."""
    try:
        # Cloudflare refuses Python's own User-Agent with 403.
        with urlopen(Request(url, method="HEAD", headers={"User-Agent": "stargrim-art"}), timeout=30) as answer:
            return answer.status == 200
    except HTTPError as error:
        if error.code == 404:
            return False
        raise


def unserved(at, paths):
    """The paths of `paths` the art at `at` does not serve, asked sixteen at a time."""
    with ThreadPoolExecutor(16) as pool:
        answers = pool.map(served, [f"{at}/{path}" for path in paths])
        return [path for path, answer in zip(paths, answers) if not answer]


def stage_files(files, cache, target, kit=None):
    """Resolve missing objects by their real source. Publish only a fully verified stage.

    The studio archive predates the separate music and soldier packs. Derive only the
    requested banks, even on a cold runner. Never require the studio ZIP for a rifle update.
    """
    if target.exists() or target.is_symlink() or target.resolve().is_relative_to(ROOT):
        raise ValueError("Choose a new stage outside the checkout")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as folder:
        scratch = Path(folder)
        out = scratch / "runtime"
        studio = studio_kit.held(files)
        if studio:
            # The three new banner sheets can be staged without the 431 MB studio archive.
            archive = kit or (cache / studio_kit.KIT["file"] if studio_kit.atlas_only(studio)
                              else studio_kit.cached(cache))
            studio_kit.stage(studio, archive, out, download=kit is None)
        separate = [row for row in files if row not in studio]
        if separate:
            packs = intake.read_rows("packs.tsv", "key")
            volumes = intake.read_rows("delivery.tsv", "volume")
            builders = derive.modules()
            recipes = {path.split("/")[1] for _, path, *_ in separate if path.startswith("derived/")}
            needed = {path.split("/")[0] for _, path, *_ in separate if not path.startswith("derived/")}
            for recipe in recipes:
                needed.update(builders[recipe].PACKS)
            selected = {name: packs[name] for name in sorted(needed)}
            found = intake.locate(cache, scratch, selected, volumes, kit is None)
            sources = scratch / "packs"
            intake.stage(sources, selected, found, False)
            derive.derive(sources, recipes)
            for _, path, *_ in separate:
                dest = out / intake.safe_name(path)
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(sources / path, dest)
        missing = check(files, out)
        if missing:
            raise ValueError("Stage failed verification for " + ", ".join(missing))
        out.rename(target)


def put(files, at, bucket, cache, stage):
    """Puts each file the art at `at` does not serve into `bucket`, staged from the downloads in `cache` first, and
    asks the art for each again after."""
    # The weapon menu and the large arms sheet share one bucket object.
    objects = {key(entry[1], entry[2]): entry for entry in files}
    missing = [objects[path] for path in unserved(at, list(objects))]
    print(f"The art serves {len(objects) - len(missing)} of {len(objects)} files.", flush=True)
    if not missing:
        return
    # A Freesound pick is put by the freesound workflow alone: no kit holds it.
    picks = [name for name, *_ in missing if name.startswith("freesound/")]
    if picks:
        raise ValueError("the art's bucket does not hold " + ", ".join(picks) + ": drop each from "
                         "tools/freesound/picks.json and run the freesound workflow again, which stages and sends it")
    # A missing dialogue recording alone must never trigger the 431 MB kit download.
    if not stage.exists() and any(name not in dialogue_takes.TAKES for name, *_ in missing):
        kit = [entry for entry in missing if entry[0] not in dialogue_takes.TAKES]
        # The packs' own scripts run while staging: keep the deploy's Cloudflare keys out of their reach.
        keys = {name: os.environ.pop(name) for name in list(os.environ) if name.startswith("CLOUDFLARE_")}
        try:
            stage_files(kit, cache, stage)
        finally:
            os.environ.update(keys)
    # Leave an existing v15 stage intact. Verify any supplied recordings like other staged files.
    takes = [entry for entry in missing if entry[0] in dialogue_takes.TAKES and not (stage / entry[1]).exists()]
    wrong = check([entry for entry in missing if entry not in takes], stage)
    if wrong:
        raise ValueError("the staged builds do not hold " + ", ".join(wrong) + " as the art's table names them")
    with tempfile.TemporaryDirectory() as temp:
        dialogue_takes.stage(takes, Path(temp))
        for entry in missing:
            name, source, sha, _ = entry
            print("Putting", name, flush=True)
            target = f"{bucket}/{key(source, sha)}"
            path = (Path(temp) if entry in takes else stage) / source
            subprocess.run(["npx", "wrangler", "r2", "object", "put", target, "--file", str(path), "--remote"],
                           check=True)
    lost = unserved(at, [key(source, sha) for _, source, sha, _ in missing])
    if lost:
        raise ValueError("the art does not serve " + ", ".join(lost) + " after putting it")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path, required=True, help="The staged builds (intake.py --stage)")
    parser.add_argument("--kit", type=Path,
                        help="Select the files the approved v15 ZIP holds into a new stage, rendering the banners and v21 dialogue")
    parser.add_argument("--to", help="The art Worker's address: put into its bucket each file it does not serve")
    parser.add_argument("--bucket", help="The art's R2 bucket, with --to")
    parser.add_argument("--cache", type=Path, help="The downloads' cache, with --to, where the stage is not there")
    args = parser.parse_args()
    files = table(TABLE.read_text(encoding="utf-8"))
    if args.to and (not args.bucket or not args.cache):
        parser.error("--to needs --bucket and --cache")
    # A Freesound pick is staged and sent by the freesound workflow alone: no kit or stage holds it.
    staged = [row for row in files if not row[0].startswith("freesound/")]
    if args.kit:
        stage_files(staged, args.cache or args.kit.parent, args.stage, args.kit)
    if args.to:
        put(files, args.to.rstrip("/"), args.bucket, args.cache, args.stage)
        return
    wrong = check(staged, args.stage)
    if wrong:
        sys.exit("Not as the art's table names them: " + ", ".join(wrong))
    print(f"The staged builds hold all {len(staged)} files of the art outside the Freesound picks.")


if __name__ == "__main__":
    main()

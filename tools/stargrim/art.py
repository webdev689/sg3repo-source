"""Hold the game's art table to ChatGPT's staged builds, and put each file the art's bucket lacks into it.

The table is `client/src/platform/art.ts`: each file the game plays, the file of the staged builds it comes from, the
SHA-256 of its bytes and its size. The art's Worker serves each by its hash, so a file once put is never put again.
"""

import argparse
import hashlib
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
TABLE = ROOT / "client/src/platform/art.ts"
LINE = re.compile(r"^\s*'([a-z0-9/-]+)': \['([A-Za-z0-9._/-]+)', '([0-9a-f]{64})', (\d+)\],$")


def table(text):
    """Each file of the art in `text`, the table's source: its name, its file under the staged builds, its hash and
    its size. A line that names a file but does not read as one is refused, so no file is missed."""
    files = []
    for number, line in enumerate(text.splitlines(), 1):
        found = LINE.match(line)
        if found:
            name, source, sha, size = found.groups()
            if ".." in source.split("/") or "." not in source.rsplit("/", 1)[-1]:
                raise ValueError(f"line {number}: {source} is not a file under the staged builds")
            files.append((name, source, sha, int(size)))
        elif re.match(r"^\s*'[^']*': \[", line):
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


def packs_of(source):
    """The packages a file of the staged builds comes from: its own, or those its deriver reads (`derive.py`)."""
    parts = source.split("/")
    if parts[0] != "derived":
        return {parts[0]}
    import derive  # pylint: disable=import-outside-toplevel

    return set(derive.packs()[parts[1]])


def check(files, stage):
    """The files of `files` that the staged builds at `stage` do not hold as the table names them, derived first
    where the table names a file drawn out of another (`derive.py`)."""
    derived = {source.split("/")[1] for _, source, _, _ in files if source.startswith("derived/")}
    if derived:
        import derive  # pylint: disable=import-outside-toplevel

        derive.derive(stage, derived)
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


def put(files, at, bucket, cache, stage):
    """Puts each file the art at `at` does not serve into `bucket`, staged from the downloads in `cache` first."""
    missing = [file for file in files if not served(f"{at}/{key(file[1], file[2])}")]
    print(f"The art serves {len(files) - len(missing)} of {len(files)} files.", flush=True)
    if not missing:
        return
    packs = sorted(set().union(*(packs_of(source) for _, source, _, _ in missing)))
    if not stage.exists():
        intake = [sys.executable, "-B", str(ROOT / "tools/stargrim/intake.py"), str(cache), "--fetch"]
        subprocess.run([*intake, "--only", *packs, "--stage", str(stage)], check=True)
    wrong = check(missing, stage)
    if wrong:
        raise ValueError("the staged builds do not hold " + ", ".join(wrong) + " as the art's table names them")
    for name, source, sha, _ in missing:
        print("Putting", name, flush=True)
        target = f"{bucket}/{key(source, sha)}"
        subprocess.run(["npx", "wrangler", "r2", "object", "put", target, "--file", str(stage / source), "--remote"],
                       check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path, required=True, help="The staged builds (intake.py --stage)")
    parser.add_argument("--to", help="The art Worker's address: put into its bucket each file it does not serve")
    parser.add_argument("--bucket", help="The art's R2 bucket, with --to")
    parser.add_argument("--cache", type=Path, help="The downloads' cache, with --to, where the stage is not there")
    args = parser.parse_args()
    files = table(TABLE.read_text(encoding="utf-8"))
    if args.to:
        if not args.bucket or not args.cache:
            parser.error("--to needs --bucket and --cache")
        put(files, args.to.rstrip("/"), args.bucket, args.cache, args.stage)
        return
    wrong = check(files, args.stage)
    if wrong:
        sys.exit("Not as the art's table names them: " + ", ".join(wrong))
    print(f"The staged builds hold all {len(files)} files of the art.")


if __name__ == "__main__":
    main()

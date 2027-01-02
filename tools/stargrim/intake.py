"""Fetch, verify and stage the Stargrim art and gameplay references outside the game checkout."""

import argparse
import csv
import hashlib
from http.client import HTTPException
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.parse import quote
from urllib.request import urlopen
from zipfile import BadZipFile, ZipFile

HERE = Path(__file__).resolve().parent
RELEASE = "https://github.com/webdev689/sg3repo-source/releases/download/sg3-handoff-1/"
# The first volume is a release attachment. The Mastiff bank and ordnance previews use pinned media commits.
ELSEWHERE = {
    "Stargrim-Long-Gun-Hands-R1.zip": "https://github.com/user-attachments/files/36773700/",
    "Stargrim-Mastiff-R4.bin": "https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                             "d764e6758cbe11cc607405c1ed34a0560c36892c/mastiff/",
    "Stargrim-Ordnance-Films-R3.zip": "https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                      "d970e238e2c1501c99649ad5b1778f12232702f4/ordnance/",
    "Stargrim-Mastiff-Films-R1.zip": "https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                    "cd255c0cfd01d4521380474aecc0ea425ff7438c/ordnance/",
}
# Some packs are split for transport, each pinned to the commit that was read, never the head of its branch: where its
# parts are and how many. The complete ZIP is verified before it enters the cache.
SPLIT = {
    "Stargrim-SFX-01-Final.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                  "07e4f61ccf86da8415535e006f0589afcad35609/sfx-01/", 7),
    "Stargrim-Opening-Pixel-v10.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                       "3988cb2f99c96321605cf6133fea0c4901e4bfb6/opening-pixel/", 5),
    "Stargrim-Beyond-Sol-R4.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                   "86d6cc11a39e19cbb1d114290f11f9dc7186b2a5/beyond-sol/", 40),
    "Stargrim-Coded-Guns-R9.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                   "91c34fe8adf30eb1f7354c0a45cc9ef0ab1f09f7/coded-guns/", 18),
    "Stargrim-Field-Films-R1.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                    "2112d1525ff0b6c49d9d5d7b712464f0f41ba274/field-films/", 10),
    "Stargrim-Signal-R2.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                               "e843d6b85823b5431945dfa9884779d884a280bc/signal/", 4),
    "Stargrim-Score-R5.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                              "6558230d8bf188a073c75ef6dc1960c33d89cebf/score/", 6),
    "Stargrim-Weapon-Audio-R1.zip": ("https://raw.githubusercontent.com/webdev689/sg3repo-source/"
                                     "9c6e54d842efb02a649d9a3098b787e9704b3b27/weapon-audio/", 10),
}
MISSION = "Stargrim-The-Hollow-Orbit-v3.3.1"
PLAY_SHA = "6d180456c786e4b3ed3228d292e85ccf291ea657472fcf11a81084736ac97d6e"


def safe_name(name):
    parts = PurePosixPath(name).parts
    if not parts or name.startswith("/") or "\\" in name or ":" in name or ".." in parts:
        raise ValueError(f"Unsafe member {name!r}")
    return Path(*parts)


def read_rows(filename, key):
    with (HERE / filename).open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    result = {}
    for row in rows:
        filename = row["file"]
        if safe_name(filename).name != filename or row[key] in result or not row[key]:
            raise ValueError(f"Duplicate or invalid row for {filename}")
        if len(bytes.fromhex(row["sha256"])) != 32 or int(row["bytes"]) < 1:
            raise ValueError(f"Invalid digest or size for {filename}")
        result[row[key]] = row
    return result


def digest(stream, row, destination=None):
    total = 0
    value = hashlib.sha256()
    while block := stream.read(1024 * 1024):
        total += len(block)
        if total > int(row["bytes"]):
            raise ValueError("Oversized " + row["file"])
        value.update(block)
        if destination is not None:
            destination.write(block)
    if total != int(row["bytes"]) or value.hexdigest() != row["sha256"]:
        raise ValueError("Wrong size or SHA-256 for " + row["file"])


def check_file(path, row):
    with path.open("rb") as stream:
        digest(stream, row)


def join(path, row):
    """Put a split pack's parts together and verify it whole. A short, long or wrong part leaves no cache entry."""
    source, parts = SPLIT[row["file"]]
    remaining = int(row["bytes"])
    with path.open("wb") as output:
        for number in range(1, parts + 1):
            with urlopen(f"{source}{row['file']}.{number:02d}", timeout=120) as response:
                while block := response.read(1024 * 1024):
                    remaining -= len(block)
                    if remaining < 0:
                        raise ValueError("Oversized " + row["file"])
                    output.write(block)
    check_file(path, row)


def fetch(folder, row):
    path = folder / row["file"]
    if path.exists():
        check_file(path, row)
        return path
    print("Fetching", path.name, flush=True)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        part = Path(tmp) / path.name
        # A download refused or cut off is tried four times, over two minutes, as a source can be too busy for one:
        # one cut off cleanly reads as the wrong size.
        for wait in (5, 30, 90, 0):
            try:
                if path.name in SPLIT:
                    join(part, row)
                else:
                    source = ELSEWHERE.get(path.name, RELEASE) + quote(path.name)
                    with urlopen(source, timeout=120) as response, part.open("wb") as output:
                        digest(response, row, output)
                break
            except (OSError, HTTPException, ValueError):
                if not wait:
                    raise
                print("Fetching", path.name, "again", flush=True)
                time.sleep(wait)
        if path.exists():
            check_file(path, row)
        else:
            part.rename(path)
    return path


def locate(folder, temp, selected, volumes, download):
    found = {}
    missing = []
    checked = set()
    for key, row in selected.items():
        path = folder / row["file"]
        volume = volumes[row["volume"]]
        if path.is_file():
            check_file(path, row)
        elif download or (folder / volume["file"]).is_file():
            archive = folder / volume["file"]
            if archive not in checked:
                if download:
                    fetch(folder, volume)
                else:
                    check_file(archive, volume)
                checked.add(archive)
            if archive != path:
                path = temp / row["file"]
                with ZipFile(archive) as bundle, bundle.open(path.name) as source, path.open("xb") as output:
                    digest(source, row, output)
        else:
            missing.append(volume["file"])
            continue
        found[key] = path
        print("Verified", key, path.name, flush=True)
    if missing:
        raise ValueError("Missing " + ", ".join(dict.fromkeys(missing)) + ". Supply the files or use --fetch.")
    return found


def extract(path, folder):
    folder.mkdir()
    if path.suffix in (".html", ".bin"):
        shutil.copyfile(path, folder / path.name)
    elif path.suffix == ".zip":
        with ZipFile(path) as archive:
            for member in archive.infolist():
                file = folder / safe_name(member.filename)
                if member.is_dir():
                    continue
                if (member.external_attr >> 16) & 0o170000 == 0o120000:
                    raise ValueError("Symlink in " + member.filename)
                file.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(member) as source, file.open("xb") as output:
                    shutil.copyfileobj(source, output)
    else:
        if not shutil.which("zstd"):
            raise ValueError("Install zstd to stage the art master or select other packs with --only.")
        with subprocess.Popen(["zstd", "-qdc", str(path)], stdout=subprocess.PIPE) as process:
            with tarfile.open(fileobj=process.stdout, mode="r|") as archive:
                for member in archive:
                    if member.isdir():
                        continue
                    if not member.isfile():
                        raise ValueError("Unexpected member " + member.name)
                    file = folder / safe_name(member.name)
                    file.parent.mkdir(parents=True, exist_ok=True)
                    with archive.extractfile(member) as source, file.open("xb") as output:
                        shutil.copyfileobj(source, output)
            process.stdout.read()
            if process.wait():
                raise ValueError("Could not decode art master")


def check_sources(found):
    checks = [
        ("check_mission.py", ["mission"]),
        ("check_rigs.py", ["weapons"]),
        ("check_enemies.py", ["skitterling", "husk", "bulwark"]),
        ("verify-world.py", ["conquest", "vessel"]),
    ]
    for script, keys in checks:
        if set(keys).issubset(found):
            subprocess.run([sys.executable, "-B", HERE / script, *(found[k] for k in keys)], check=True)


def build_mission(folder):
    root = folder / "mission" / MISSION
    subprocess.run(["node", "build.cjs"], cwd=root, check=True)
    build = root / "output/Mission.html"
    if hashlib.sha256(build.read_bytes()).hexdigest() != PLAY_SHA:
        raise ValueError("Unexpected offline build")
    # The listening room and hostile viewer use the short return path.
    with (root / "PLAY.html").open("x", encoding="utf-8") as link:
        link.write('<meta http-equiv="refresh" content="0; url=output/Mission.html">'
                   '<a href="output/Mission.html">Play The Hollow Orbit</a>')
    for suite in ["play", "frag", "beacon", "drill", "vault", "bulwark", "survival"]:
        subprocess.run(["node", f"tests/{suite}.cjs"], cwd=root, check=True)


def stage(target, selected, found, play):
    if target.exists():
        raise ValueError(f"Choose a new output folder. {target} already exists.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        out = Path(tmp) / "stargrim"
        out.mkdir()
        nav = ["# Stargrim reference builds", ""]
        for key, path in found.items():
            extract(path, out / key)
            row = selected[key]
            start = Path(key) / safe_name(row["entry"])
            if not (out / start).is_file():
                raise ValueError("Missing entry " + str(start))
            nav.append(f"- [{key}]({quote(start.as_posix())}) · " + row["purpose"])
        if play:
            build_mission(out)
            nav.insert(2, f"[Play The Hollow Orbit](mission/{MISSION}/output/Mission.html)\n")
        (out / "START.md").write_text("\n".join(nav) + "\n", encoding="utf-8")
        if target.exists():
            raise ValueError("Refusing to replace a folder created during staging")
        out.rename(target)
    print("Open", target / "START.md")


def main():
    packs = read_rows("packs.tsv", "key")
    volumes = read_rows("delivery.tsv", "volume")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", help="Cache of volumes or original archives")
    parser.add_argument("--list", action="store_true", help="List all sources without downloading")
    parser.add_argument("--fetch", action="store_true", help="Download missing volumes from their pinned sources")
    parser.add_argument("--only", nargs="+", choices=list(packs), help="Select specific packs")
    parser.add_argument("--stage", type=Path, help="Extract under a new, separate directory")
    parser.add_argument("--play", action="store_true", help="Build and test the locked mission in the staged copy")
    args = parser.parse_args()
    selected = {key: row for key, row in packs.items() if not args.only or key in args.only}
    if args.list:
        for key, row in selected.items():
            print(key, row["file"], row["purpose"], sep="\t")
        return
    if not args.folder or args.play and (not args.stage or "mission" not in selected):
        parser.error("Provide a pack directory. --play requires --stage and the mission pack.")
    folder = args.folder.resolve()
    checkout = HERE.parents[1]
    for path in [folder, args.stage.resolve() if args.stage else None]:
        if path and (path == checkout or checkout in path.parents):
            parser.error("Keep the media and staged files outside the checkout.")
    if args.fetch:
        folder.mkdir(parents=True, exist_ok=True)
    workspace = args.stage.resolve().parent if args.stage else None
    with tempfile.TemporaryDirectory(dir=workspace if workspace and workspace.is_dir() else None) as tmp:
        found = locate(folder, Path(tmp), selected, volumes, args.fetch)
        check_sources(found)
        if args.stage:
            stage(args.stage.resolve(), selected, found, args.play)
    print("Verified", len(found), "packs.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, BadZipFile, tarfile.TarError, subprocess.CalledProcessError) as error:
        sys.exit(f"Stargrim intake failed. {error}")


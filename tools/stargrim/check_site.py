"""Check staged downloads and shared media before the website goes live."""

import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile

if __package__:
    from .intake import check_file, safe_name
else:
    from intake import check_file, safe_name


MOVIE = {"file": "film/beyond-sol-r4.mp4", "bytes": 357877614,
         "sha256": "7289131f1cfa230f793c10fb11ea9a0c8452bbf4e927325fee16ff5acb5cbef5"}


def check(root, stream):
    # The movie goes to R2. No file in the static deploy may bypass its size limit.
    if not stream.is_file() or (root / MOVIE["file"]).exists() or root.resolve() in stream.resolve().parents:
        raise ValueError("Stage Beyond Sol outside the static website")
    check_file(stream, MOVIE)

    def asset(name, expected=None):
        path = root / safe_name(name)
        if not path.is_file() or not path.stat().st_size:
            raise ValueError("Missing or empty file " + name)
        size = path.stat().st_size
        if size > 25 * 1024 * 1024 or (expected is not None and expected != size):
            raise ValueError(f"Incorrect size for {name} ({size} bytes)")
        return path

    catalog = json.loads(asset("files.json").read_text(encoding="utf-8"))
    video = catalog["groups"].get("Video & motion", [])
    if [row[2] for row in video if row[1] == MOVIE["file"]] != [MOVIE["bytes"]]:
        raise ValueError("Beyond Sol press entry is missing or has the wrong size")
    kit = asset("Stargrim-Press-Kit.zip", catalog["size"])
    with ZipFile(kit) as archive:
        images = 0
        for group, entries in catalog["groups"].items():
            for _, name, size, preview in entries:
                asset(preview)
                if group == "Video & motion" and name == MOVIE["file"]:
                    continue
                path = asset(name, size)
                if group != "Video & motion":
                    member = f"Stargrim/{group}/{path.name}"
                    if archive.read(member) != path.read_bytes():
                        raise ValueError("Press kit differs from the website for " + name)
                    images += 1
        if images != catalog["count"]:
            raise ValueError("Press kit count differs from files.json")
    # A deployment must include the posters, captions and every still shown outside the press library.
    if 'src="field.js"' not in asset("index.html").read_text(encoding="utf-8"):
        raise ValueError("Website is missing the shared film catalogue")
    asset("field.js")
    if 'src="../field.js"' not in asset("launcher/index.html").read_text(encoding="utf-8"):
        raise ValueError("Launcher is missing the shared film catalogue")
    asset("film/beyond-sol-r4.jpg")
    asset("film/beyond-sol-wide-r4.jpg")
    text = asset("film/beyond-sol-r4.vtt").read_text(encoding="utf-8")
    if not text.startswith("WEBVTT") or text.count(" --> ") != 64:
        raise ValueError("Missing captions for Beyond Sol")
    for key in ("ship", "harbor", "search", "ice"):
        stem = f"film/{key}-r1"
        asset(stem + ".mp4")
        asset(stem + ".jpg")
        cues = asset(stem + ".vtt").read_text(encoding="utf-8")
        if not cues.startswith("WEBVTT") or " --> " not in cues:
            raise ValueError("Missing captions for " + key)
    for key in ("crew", "defense", "front", "support", "return", "crimson", "jovian", "saturn", "dorset"):
        asset(f"film/{key}-r1.jpg")
    for suffix in ("mp4", "jpg", "vtt"):
        asset("film/hold-the-signal." + suffix)
    asset("sound/hold-the-signal.mp3")
    asset("launcher/bulletins.js")
    captions = asset("film/hold-the-signal.vtt").read_text(encoding="utf-8")
    if not captions.startswith("WEBVTT") or " --> " not in captions:
        raise ValueError("Trailer captions are missing")
    worlds = json.loads(asset("film/planets.json").read_text(encoding="utf-8"))
    count = sum(bool(p.get("regions")) for p in worlds)
    regions = sum(len(p.get("regions", [])) for p in worlds)
    copy = asset("index.html").read_text(encoding="utf-8")
    if not count or not re.search(rf"\b{regions} regions across {count} planets\b", copy):
        raise ValueError("The website and the current campaign disagree on playable territory")
    print(f"Verified {images} press images, five films, trailer, music and {regions} regions on {count} planets.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--stream", type=Path, required=True, help="The original Beyond Sol MP4 staged for R2")
    args = parser.parse_args()
    check(args.root, args.stream)

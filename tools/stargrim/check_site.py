"""Check staged downloads and shared media before the website goes live."""

import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile

if __package__:
    from .intake import safe_name
else:
    from intake import safe_name


def check(root):
    def asset(name, expected=None):
        path = root / safe_name(name)
        if not path.is_file() or not path.stat().st_size:
            raise ValueError("Missing or empty file " + name)
        size = path.stat().st_size
        if size > 25 * 1024 * 1024 or (expected is not None and expected != size):
            raise ValueError(f"Incorrect size for {name} ({size} bytes)")
        return path

    catalog = json.loads(asset("files.json").read_text(encoding="utf-8"))
    kit = asset("Stargrim-Press-Kit.zip", catalog["size"])
    with ZipFile(kit) as archive:
        images = 0
        for group, entries in catalog["groups"].items():
            for _, name, size, preview in entries:
                path = asset(name, size)
                asset(preview)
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
    print(f"Verified {images} press images, four films, trailer, music and {regions} regions on {count} planets.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    check(parser.parse_args().root)

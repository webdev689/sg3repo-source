"""Pack the pictures mission.cjs drew into the mission's gun table:
`mission.py out/mission out/inventory firearms.json`."""

import base64
from concurrent.futures import ProcessPoolExecutor
import io
import json
from pathlib import Path
import sys

from PIL import Image

NAMES = {
    "claret": "Claret", "sanguine": "Sanguine", "rouge": "Rouge", "insurgent": "Insurgent", "carmine": "Carmine",
    "horizon": "Horizon", "firmament": "Firmament", "oracle": "Oracle", "warden": "Warden", "undertow": "Undertow",
    "furrow": "Furrow", "thresher": "Thresher", "solstice": "Solstice", "sickle": "Sickle", "equinox": "Equinox",
    "m16": "Sentry", "barrage": "Barrage", "longwatch": "Longwatch", "breacher": "Breacher", "marshal": "Marshal",
}
WIDE = 1024


def encoded(picture):
    out = io.BytesIO()
    picture.save(out, "WEBP", lossless=True, quality=100, method=6)
    return base64.b64encode(out.getvalue()).decode()


def sheet(tiles):
    """One sheet of the tiles, tallest first in rows, and where each stands on it."""
    at, x, y, row = {}, 0, 0, 0
    for tile in sorted(tiles, key=lambda t: (-t[1], -t[0], t[2])):
        w, h, _ = tile
        if x + w > WIDE:
            x, y, row = 0, y + row, 0
        at[tile] = (x, y, w, h)
        x, row = x + w, max(row, h)
    page = Image.new("RGBA", (WIDE, y + row))
    for (w, h, data), (left, top, *_) in at.items():
        page.paste(Image.frombytes("RGBA", (w, h), base64.b64decode(data)), (left, top))
    return page, at


def gun(views, icons):
    tiles = {}
    for view in views:
        for tile in view["tiles"]:
            tiles.setdefault(tuple(tile), len(tiles))
    page, at = sheet(tiles)

    def fitted(view):
        def put(tile):
            return tile and [tiles[tuple(view["tiles"][tile[0]])], tile[1], tile[2]]

        def layer(of, poses):
            return {"held": put(of["held"]), "aim": put(of["aimed"]),
                    "shot": [[put(t) for t in of[clip]] for clip in ("fire", "aim")], "poses": [put(t) for t in poses]}

        icon = [encoded(Image.open(icons / f"{view['sight']}-0-0-0-{wide}.png").convert("RGBA")) for wide in (128, 64)]
        # The range's red dot magnifies by a hundredth to tell it from the irons.
        zoom = view["zoom"] if view["zoom"] >= 1.5 else 1
        return {
            "icon": icon[0], "icon64": icon[1], "zoom": zoom, "ms": view["ms"], "total": sum(view["ms"]),
            "port": [view["port"], [96, view["sill"]]], "kick": view["kicks"], "turns": view["wrist"],
            **layer(view, view["poses"]),
            "bursts": [[[put(t) for t in clip] for clip in side] for side in view["bursts"]],
            "reload": [{**clip, "ms": [round(ms, 2) for ms in clip["ms"]], "total": round(sum(clip["ms"]), 2)}
                       for clip in view["reloads"]],
            "hands": [layer(arm, arm["poses"]) for arm in view["arms"]],
            **{key: view[key] for key in ("glass", "fluid") if view.get(key)},
            **({"optic": layer(view["optic"], view["optic"]["poses"])} if view["optic"] else {}),
        }

    return {"sheet": encoded(page), "at": list(at[tile] for tile in tiles), "views": [fitted(view) for view in views]}


def one(path, icons):
    views = json.loads(path.read_text())
    # A saved Rouge counts its irons, the 2× sight and the long scope. The red dot comes after them.
    if path.stem == "rouge":
        views.sort(key=lambda view: view["sight"] == 1)
    return gun(views, icons)


def table(drawn, inventory):
    paths = sorted(drawn.glob("*.json"))
    with ProcessPoolExecutor() as pool:
        out = dict(zip((NAMES[path.stem] for path in paths),
                       pool.map(one, paths, [inventory / path.stem for path in paths]), strict=True))
    if missing := set(NAMES.values()) - out.keys():
        raise SystemExit(f"not drawn: {', '.join(sorted(missing))}")
    return json.dumps(out, separators=(",", ":")).encode()


if __name__ == "__main__":
    drawn, inventory, out = map(Path, sys.argv[1:])
    data = table(drawn, inventory)
    out.write_bytes(data)
    print(out, f"{len(data):,} bytes", ", ".join(json.loads(data)))

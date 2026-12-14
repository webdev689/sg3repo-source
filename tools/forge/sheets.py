"""The ships' frames packed onto sheets, and the index of every frame drawn (`ships.json`).

Each frame is cut to the box it fills (shipdraw.py) and laid on a page, tallest first, a pixel apart. Two images a
page: `ships_<n>.png`, the colour (RGBA, palette colours, alpha 0 or 255), and `ships_<n>_z.png`, the depth along the
camera's forward from the frame's origin, the ship's middle or the effect's mount, in R and G (16 bits, `(depth -
DEPTH_BASE) * DEPTH_SCALE`, nearer smaller), alpha where the frame draws.

The index gives each ship's layers and each effect as a list a frame of a list a heading (a way, for an effect) of
cells; a cell is [page, x, y, w, h, ox, oy], its box on its page and its corner's offset from the origin's pixel,
null where the frame draws nothing. Each ship's mounts are [x, y, z, way] in its own frame (vesper.py `MOUNTS`)."""
import json
import os

import numpy as np

from shipstage import DEPTH_BASE, DEPTH_SCALE, ELEVATION, PX_PER_M
from strips import write_png

INDEX = 'ships.json'
PAGE = 2048
GAP = 1


def pack(sizes, page=PAGE):
    """Each box (w, h) laid on a page, shelves of the tallest first, the same every run: ([(page, x, y)], pages)."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0], i))
    places, pages, x, y, shelf = [None] * len(sizes), 1, 0, 0, 0
    for i in order:
        w, h = sizes[i]
        assert w <= page and h <= page, f'a frame of {w}x{h} is past a page'
        if x + w > page:
            x, y, shelf = 0, y + shelf + GAP, 0
        if y + h > page:
            pages, x, y, shelf = pages + 1, 0, 0, 0
        places[i] = (pages - 1, x, y)
        x, shelf = x + w + GAP, max(shelf, h)
    return places, pages


def depth_rgba(zs):
    """A frame's depths (inf where it draws nothing) as the depth image's pixels."""
    on = np.isfinite(zs)
    d = np.where(on, np.clip(np.round((np.where(on, zs, 0.0) - DEPTH_BASE) * DEPTH_SCALE), 0, 65535), 0)
    d = d.astype(np.uint32)
    out = np.zeros(zs.shape + (4,), np.uint8)
    out[..., 0], out[..., 1], out[..., 3] = d >> 8, d & 255, np.where(on, 255, 0)
    return out


def write(out, drawn, origin, headings, mounts):
    """Pack `drawn` [((kind, name, layer or None, frame, heading), frame or None)] onto pages in `out`, and write the
    index: `origin` the origin's pixel on the work frame, `headings` how many a turn has, `mounts` {ship: MOUNTS}."""
    os.makedirs(out, exist_ok=True)
    got = [(where, f) for where, f in drawn if f is not None]
    places, pages = pack([(f[0].shape[1], f[0].shape[0]) for _, f in got])
    heights = [max([y + f[0].shape[0] for (p, _, y), (_, f) in zip(places, got) if p == n], default=1)
               for n in range(pages)]
    colour = [np.zeros((h, PAGE, 4), np.uint8) for h in heights]
    depth = [np.zeros((h, PAGE, 4), np.uint8) for h in heights]
    cells = {}
    for (p, x, y), (where, (rgba, zs, x0, y0)) in zip(places, got):
        h, w = rgba.shape[:2]
        colour[p][y:y + h, x:x + w] = rgba
        depth[p][y:y + h, x:x + w] = depth_rgba(zs)
        cells[where] = [p, x, y, w, h, x0 - origin[0], y0 - origin[1]]
    for n in range(pages):
        write_png(os.path.join(out, f'ships_{n}.png'), colour[n])
        write_png(os.path.join(out, f'ships_{n}_z.png'), depth[n])
    index = {'pxPerM': PX_PER_M, 'elevation': ELEVATION, 'headings': headings,
             'depth': {'base': DEPTH_BASE, 'scale': DEPTH_SCALE},
             'pages': [{'colour': f'ships_{n}.png', 'depth': f'ships_{n}_z.png'} for n in range(pages)],
             'ships': {}, 'effects': {}}
    for where, _ in drawn:
        kind, name, layer, frame, heading = where
        home = index['ships'].setdefault(name, {'layers': {}, 'mounts': {}})['layers'] if kind == 'ship' else \
            index['effects']
        frames = home.setdefault(layer if kind == 'ship' else name, [])
        while len(frames) <= frame:
            frames.append([])
        row = frames[frame]
        while len(row) <= heading:
            row.append(None)
        row[heading] = cells.get(where)
    for name, named in mounts.items():
        index['ships'][name]['mounts'] = {m: [*map(float, at), float(way)] for m, (at, way) in named.items()}
    with open(os.path.join(out, INDEX), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    return index

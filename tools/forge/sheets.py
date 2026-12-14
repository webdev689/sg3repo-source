"""The ships' frames packed onto sheets, and the index of every frame drawn (`ships.json`).

Each frame is cut to the box it fills and laid on a page a pixel apart, so the few pages hold every view of every
layer: the page loads them once. Two images a page: the colour, and the depth with the paint in its blue. The index
gives each frame's cell [page, x, y, w, h, ox, oy], its box and its corner's offset from its ship's middle, null where
the frame draws nothing."""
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


def depth_rgba(zs, paint):
    """A frame's depths (inf where it draws nothing) and paint as the depth image's pixels."""
    on = np.isfinite(zs)
    d = np.where(on, np.clip(np.round((np.where(on, zs, 0.0) - DEPTH_BASE) * DEPTH_SCALE), 0, 65535), 0)
    d = d.astype(np.uint32)
    out = np.zeros(zs.shape + (4,), np.uint8)
    out[..., 0], out[..., 1] = d >> 8, d & 255
    out[..., 2], out[..., 3] = np.where(on, paint, 0), np.where(on, 255, 0)
    return out


def slot(home, frame, view):
    """The list a frame's cells go in, grown to hold `view`."""
    while len(home) <= frame:
        home.append([])
    row = home[frame]
    while len(row) <= view:
        row.append(None)
    return row


def write(out, drawn, origin, views, ships):
    """Pack `drawn` [((kind, name, layer or None, frame, view), frame or None)] onto pages in `out`, and write the
    index: `origin` the origin's pixel on the work frame, `views` the grid {'yaws', 'pitches', 'rolls'}, `ships`
    {name: {'channels', 'patterns'}}."""
    os.makedirs(out, exist_ok=True)
    got = [(where, f) for where, f in drawn if f is not None]
    places, pages = pack([(f[0].shape[1], f[0].shape[0]) for _, f in got])
    heights = [max([y + f[0].shape[0] for (p, _, y), (_, f) in zip(places, got) if p == n], default=1)
               for n in range(pages)]
    colour = [np.zeros((h, PAGE, 4), np.uint8) for h in heights]
    depth = [np.zeros((h, PAGE, 4), np.uint8) for h in heights]
    cells = {}
    for (p, x, y), (where, (rgba, zs, paint, x0, y0)) in zip(places, got):
        h, w = rgba.shape[:2]
        colour[p][y:y + h, x:x + w] = rgba
        depth[p][y:y + h, x:x + w] = depth_rgba(zs, paint)
        cells[where] = [p, x, y, w, h, x0 - origin[0], y0 - origin[1]]
    for n in range(pages):
        write_png(os.path.join(out, f'ships_{n}.png'), colour[n])
        write_png(os.path.join(out, f'ships_{n}_z.png'), depth[n])
    index = {'pxPerM': PX_PER_M, 'elevation': ELEVATION, 'views': views,
             'depth': {'base': DEPTH_BASE, 'scale': DEPTH_SCALE},
             'pages': [{'colour': f'ships_{n}.png', 'depth': f'ships_{n}_z.png'} for n in range(pages)],
             'ships': {name: {'layers': {}, **meta} for name, meta in ships.items()}, 'effects': {}}
    for where, _ in drawn:
        kind, name, layer, frame, view = where
        home = index['ships'][name]['layers'].setdefault(layer, []) if kind == 'ship' else \
            index['effects'].setdefault(name, [])
        if kind == 'ship':
            slot(home, frame, view)[view] = cells.get(where)
        else:
            while len(home) <= frame:
                home.append(None)
            home[frame] = cells.get(where)
    with open(os.path.join(out, INDEX), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    return index

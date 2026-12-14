"""A move's frames laid into strips, and the index of every strip drawn (`looks.json`).

A strip is a move's frames for one layer: a row a view (0 to 7), a cell a frame, the body's root on the same pixel of
every cell. Two images a strip: `<layer>_<move>.png`, the colour (RGBA, palette colours, alpha 0 or 255), and
`<layer>_<move>_z.png`, the depth and part: the depth along the camera's forward in R and G (16 bits, `(depth -
DEPTH_BASE) * DEPTH_SCALE`, nearer smaller), the part in B's low four bits (raster.py `PIECE_OF`, HELD_PART, HAIR_PART)
and what the page may recolour in its high four (`TONES`: 1 skin, 2 hair, 3 a blade's element, 4 to 7 an outfit's or
a weapon's colour channels, `CHANNELS`), alpha where the layer draws. A move's cell fits every frame of every layer
drawn in it; a layer reaching past it has a cell of its own."""
import contextlib
import json
import os
import shutil
import struct
import zlib

import numpy as np

DEPTH_BASE, DEPTH_SCALE = -3.0, 10000.0   # a depth from -3 m to 3.5 m in tenths of a millimetre
INDEX = 'looks.json'
# an outfit's or a weapon's colour channels: its main colour, its second, its accent (marks, stripes, trim) and its
# light. A texel keeps its step and takes the ramp the page picks for its channel; what is in none keeps its own
CHANNELS = ('main', 'second', 'accent', 'light')
# what the page may recolour, the mark in the part's high four bits
TONES = {'skin': 1, 'hair': 2, 'element': 3, **{c: 4 + k for k, c in enumerate(CHANNELS)}}


def cell_of(boxes, root_px):
    """The cell and root fitting `boxes` (x0, y0, x1, y1 on the work frame, exclusive ends), the root on the middle
    column: (cell [w, h], root [x, y])."""
    rx, ry = root_px
    half = max(max(rx - b[0], b[2] - 1 - rx) for b in boxes) + 1
    top, low = min(b[1] for b in boxes), max(b[3] for b in boxes) - 1
    return [2 * half + 1, low - top + 1], [half, ry - top]


def grown(rows, cell, root, root_px):
    """A layer's own cell where its frames (`rows`, a list a view of (work, depth, x0, y0, part) or None) reach past
    `cell`: the move's cell grown round every frame it draws, the root on the same spot of the body. None if it fits."""
    rx, ry = root_px
    left, top = rx - root[0], ry - root[1]
    right, low = left + cell[0], top + cell[1]
    edges = (left, top, right, low)
    for row in rows:
        for got in row:
            if got:
                w, _, x0, y0, _ = got
                left, top = min(left, x0), min(top, y0)
                right, low = max(right, x0 + w.shape[1]), max(low, y0 + w.shape[0])
    if (left, top, right, low) == edges:
        return None
    return [right - left, low - top], [rx - left, ry - top]


def strip(rows, cell, root, root_px):
    """Each view's frames, laid a row a view, a cell a frame: (colour, depth and part), both (h, w, 4) uint8."""
    cw, ch = cell
    rx, ry = root_px
    cols = max(len(r) for r in rows)
    rgba = np.zeros((ch * len(rows), cw * cols, 4), np.uint8)
    zimg = np.zeros_like(rgba)
    for v, row in enumerate(rows):
        for f, got in enumerate(row):
            if got is None:
                continue
            work, zs, x0, y0, part = got
            cx, cy = x0 - (rx - root[0]), y0 - (ry - root[1])   # the box's corner in the cell
            h, w = work.shape[:2]
            sx0, sy0 = max(0, -cx), max(0, -cy)
            sx1, sy1 = min(w, cw - cx), min(h, ch - cy)
            if sx1 <= sx0 or sy1 <= sy0:
                continue
            at = (slice(v * ch + cy + sy0, v * ch + cy + sy1), slice(f * cw + cx + sx0, f * cw + cx + sx1))
            cut, zcut = work[sy0:sy1, sx0:sx1], zs[sy0:sy1, sx0:sx1]
            mine = cut[..., 3] > 0
            d = np.where(mine, np.clip(np.round((zcut - DEPTH_BASE) * DEPTH_SCALE), 0, 65535), 0).astype(np.uint32)
            rgba[at] = np.where(mine[..., None], cut, rgba[at])
            z = zimg[at]
            z[..., 0] = np.where(mine, d >> 8, z[..., 0])
            z[..., 1] = np.where(mine, d & 255, z[..., 1])
            z[..., 2] = np.where(mine, part[sy0:sy1, sx0:sx1], z[..., 2])
            z[..., 3] = np.where(mine, 255, z[..., 3])
    return rgba, zimg


def part_byte(part, tone):
    """The depth image's blue: the part in the low four bits, the recolour mark in the high four."""
    return (np.asarray(part, np.int64) & 15 | (np.asarray(tone, np.int64) & 15) << 4).astype(np.uint8)


def merge(now, run, body, order):
    """The index `now` with what a run of body `body` drew laid over it: each move it drew (its frames, cell, root),
    each (layer, move) strip and a layer's own cell, and the layers' order, cover, under and the parts each hides. `run`
    is {'moves': {move: {...}}, 'strips': [(layer, move, own cell or None)], 'order': .., 'cover': .., 'under': ..,
    'hides': {layer: [part, ...]}, 'set': {key: value set as it is}};
    `order` lists every move in the order the index lists them. With no `body` (first person) all lies at the top."""
    mine = now.setdefault('bodies', {}).setdefault(body, {}) if body else now
    mine.setdefault('moves', {}).update(run['moves'])
    layers, cells = mine.setdefault('layers', {}), mine.setdefault('cells', {})
    for layer, move, own in run['strips']:
        got = set(layers.get(layer, ())) | {move}
        layers[layer] = [m for m in order if m in got]
        if own:
            frames = mine['moves'][move]['frames']
            cells.setdefault(layer, {})[move] = {'frames': frames, 'cell': own[0], 'root': own[1]}
        elif move in cells.get(layer, {}):
            del cells[layer][move]
            if not cells[layer]:
                del cells[layer]
    if not cells:
        mine.pop('cells')
    for key in ('order', 'cover', 'under', 'hides'):
        if run.get(key):
            now.setdefault(key, {}).update(run[key])
    now.update(run.get('set', {}))
    now['depth'] = {'base': DEPTH_BASE, 'scale': DEPTH_SCALE}
    now['tones'] = dict(TONES)
    return now


def write_index(out, body, run, order, name=INDEX):
    """Lay a run's strips over the index in `out`; gives the index."""
    return _rewrite(out, name, lambda now: merge(now, run, body, order))


def keep_drawn(out, bodies, names, move_names, name=INDEX):
    """Drop from the index in `out`, and their files from `out`, what the forge no longer draws, left by a run before
    it changed: the bodies not in `bodies`, and in the rest the layers not in `names` and the moves not in
    `move_names`; gives the index."""
    def drop(now):
        for body in [b for b in now.get('bodies', {}) if b not in bodies]:
            del now['bodies'][body]
            shutil.rmtree(os.path.join(out, body), ignore_errors=True)
        for body, mine in now.get('bodies', {}).items():
            for layer, listed in list(mine.get('layers', {}).items()):
                for move in [m for m in listed if layer not in names or m not in move_names]:
                    for file in (f'{layer}_{move}.png', f'{layer}_{move}_z.png'):
                        with contextlib.suppress(FileNotFoundError):
                            os.remove(os.path.join(out, body, file))
                mine['layers'][layer] = [m for m in listed if layer in names and m in move_names]
                if not mine['layers'][layer]:
                    del mine['layers'][layer]
            mine['moves'] = {m: v for m, v in mine.get('moves', {}).items() if m in move_names}
            cells = {layer: {m: c for m, c in got.items() if m in move_names}
                     for layer, got in mine.get('cells', {}).items() if layer in names}
            mine.pop('cells', None)
            if any(cells.values()):
                mine['cells'] = {layer: got for layer, got in cells.items() if got}
    return _rewrite(out, name, drop)


def _rewrite(out, name, change):
    """The index in `out` changed by `change` under a lock, so a run beside it keeps its own, and written whole or not
    at all."""
    path = os.path.join(out, name)
    with open(path + '.lock', 'w') as lock:
        _exclusive(lock)
        now = {}
        if os.path.exists(path):
            with open(path) as f:
                now = json.load(f)
        change(now)
        tmp = path + '.tmp'
        with open(tmp, 'w') as f:
            json.dump(now, f, indent=1, sort_keys=True)
            f.write('\n')
        os.replace(tmp, path)
    return now


def _exclusive(file):
    """Hold `file` (a lock file open for writing) for this process alone until it is closed."""
    import fcntl
    fcntl.flock(file, fcntl.LOCK_EX)


def write_png(path, arr):
    """arr: (h, w, 4) uint8, top row first, written as an 8-bit RGBA PNG, whole or not at all."""
    h, w = arr.shape[:2]
    rgba = np.ascontiguousarray(arr, dtype=np.uint8).tobytes()
    raw = b''.join(b'\x00' + rgba[y * w * 4:(y + 1) * w * 4] for y in range(h))

    def chunk(t, d):
        c = t + d
        return struct.pack('>I', len(d)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    with open(path + '.tmp', 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    os.replace(path + '.tmp', path)

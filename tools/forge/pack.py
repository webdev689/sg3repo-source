"""The figure's strips for the page, packed as lossless WebP (exact, so the page reads the PNGs' texels), a strip beside
its depth and a move's strips together, so a move reads one or two packs.

    python3 -I tools/forge/pack.py --forge forge-out

Writes <forge>/packs/NNN.webp, at most 19 MiB each, and <forge>/packs/index.json:
{"packs": ["packs/000.webp", ...], "pictures": {"<path>": [pack, offset, length, type]}}, a path as the page names it
(`unisex/body_walk.png`)."""
import argparse
import io
import json
import os
from concurrent.futures import ProcessPoolExecutor

PACK = 19 * 1024 * 1024
FIRST_PERSON = 'fp'


def indexes(forge):
    """Each body's index and first person's, as (folder, index): first person's moves and layers lie at its top."""
    with open(os.path.join(forge, 'looks.json')) as file:
        found = list(json.load(file).get('bodies', {}).items())
    first = os.path.join(forge, FIRST_PERSON, 'looks.json')
    if os.path.exists(first):
        with open(first) as file:
            found.append((FIRST_PERSON, json.load(file)))
    return found


def pictures(forge):
    """Every strip the indexes list, in pack order: by body, then move as its index lists them, then layer, a strip's
    depth beside it. Each as (path, file on disk)."""
    found = []
    for body, index in indexes(forge):
        for move in index.get('moves', {}):
            for layer, moves in index.get('layers', {}).items():
                if move in moves:
                    found += [(path, os.path.join(forge, path)) for path in
                              (f'{body}/{layer}_{move}.png', f'{body}/{layer}_{move}_z.png')]
    return found


def encode(item):
    """A picture's bytes for its pack: a PNG as lossless WebP, its texels exact (alpha's hidden colour kept too)."""
    from PIL import Image
    path, full = item
    out = io.BytesIO()
    Image.open(full).convert('RGBA').save(out, 'WEBP', lossless=True, quality=80, method=4, exact=True)
    return path, out.getvalue(), 'image/webp'


def pack(forge, jobs=os.cpu_count() or 2):
    """The strips packed into <forge>/packs; gives the index, also written there."""
    folder = os.path.join(forge, 'packs')
    os.makedirs(folder, exist_ok=True)
    packs, index = [], {}
    cur, size = None, 0
    with ProcessPoolExecutor(jobs) as pool:
        for path, data, kind in pool.map(encode, pictures(forge), chunksize=16):
            if cur is None or size + len(data) > PACK:
                if cur:
                    cur.close()
                packs.append(f'packs/{len(packs):03d}.webp')
                cur, size = open(os.path.join(forge, packs[-1]), 'wb'), 0
            cur.write(data)
            index[path] = [len(packs) - 1, size, len(data), kind]
            size += len(data)
    if cur:
        cur.close()
    listing = {'packs': packs, 'pictures': index}
    with open(os.path.join(folder, 'index.json'), 'w') as file:
        json.dump(listing, file, separators=(',', ':'))
    sizes = sum(os.path.getsize(os.path.join(forge, p)) for p in packs)
    print(f'{len(index)} pictures in {len(packs)} packs, {sizes / 2 ** 20:.0f} MiB', flush=True)
    return listing


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--forge', default='forge-out')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    args = ap.parse_args()
    pack(args.forge, args.jobs)


if __name__ == '__main__':
    main()

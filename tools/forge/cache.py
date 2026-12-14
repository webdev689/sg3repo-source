"""The render cache: a strip is drawn again only when something it is made of changed, so a change to one weapon
draws only the strips that show it. A strip's key is its frames' keys, each what the frame is made of (madeof.py), kept
beside the strips (`keys-<body>.json`). Renders are deterministic, so a strip whose key holds is kept as it stands. The
code that turns what a key reads into pixels (`CORE`) is not in the key, so a change that draws nothing new keeps every
strip; a change to it is recorded or raises the drawing version (specs/drawing.json), and test_output.py fails until
one is done:

    python3 tools/forge/cache.py --record   (draws nothing new) or --raise (draws strips differently)"""
import glob
import hashlib
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(HERE, 'specs')
PALETTE = os.path.join(HERE, '..', '..', 'shared', 'palette.json')
# the code that turns what a key reads into pixels: a change to it can draw a strip anew while its key holds
CORE = ('stage.py', 'drawing.py', 'raster.py', 'strips.py', 'body.py', 'render.py', 'fpstage.py', 'fprender.py',
        'items.py')
VERSION = os.path.join(SPECS, 'drawing.json')
PUBLISHING = ('pack.py', 'publish.py', 'r2.py')


def sources(here=HERE):
    """The files every strip is drawn from: the package's code, its specs and the palette, by name. Not its tests, nor
    the files that publish what is drawn."""
    code = [p for p in sorted(glob.glob(os.path.join(here, '*.py')))
            if not os.path.basename(p).startswith('test_') and os.path.basename(p) not in PUBLISHING]
    specs = sorted(glob.glob(os.path.join(here, 'specs', '*.json')))
    return code + specs + [PALETTE]


def feed(h, x):
    """Fold `x` into hash `h`: numbers, text, arrays, matrices and the containers of them, in a fixed order."""
    if x is None:
        h.update(b'\0N')
    elif isinstance(x, (bytes, str)):
        h.update(b'\0S' + (x if isinstance(x, bytes) else x.encode()))
    elif isinstance(x, (bool, int, float, np.integer, np.floating, np.bool_)):
        h.update(b'\0V' + repr(x.item() if isinstance(x, np.generic) else x).encode())
    elif isinstance(x, np.ndarray):
        h.update(f'\0A{x.dtype}{x.shape}'.encode())
        h.update(np.ascontiguousarray(x).tobytes())
    elif isinstance(x, dict):
        h.update(b'\0D')
        for k in sorted(x, key=str):
            feed(h, str(k))
            feed(h, x[k])
    elif isinstance(x, (list, tuple)):
        h.update(b'\0L')
        for v in x:
            feed(h, v)
    elif isinstance(x, (set, frozenset)):
        feed(h, sorted(x, key=repr))
    elif hasattr(x, '__len__') and hasattr(x, '__getitem__'):   # a Blender matrix or vector, or mathx's twin
        feed(h, np.array([list(r) if hasattr(r, '__len__') else r for r in x], np.float64))
    else:
        raise TypeError(f'a key cannot read {type(x).__name__}')


def digest(*parts):
    """A stable digest of `parts`."""
    h = hashlib.sha256()
    feed(h, parts)
    return h.hexdigest()


def code_key(files=None):
    """The digest of every source file's name and bytes."""
    h = hashlib.sha256()
    for p in files if files is not None else sources():
        h.update(os.path.basename(p).encode() + b'\0')
        with open(p, 'rb') as f:
            h.update(f.read())
        h.update(b'\0')
    return h.hexdigest()


def core_key():
    """The core's code (`CORE`) as one digest."""
    return code_key([os.path.join(HERE, n) for n in CORE])


def version():
    """The drawing version and the core's digest it was recorded with: {'draw', 'core'}."""
    with open(VERSION) as f:
        return json.load(f)


def record(raised=False):
    """The core's digest as it stands written beside the drawing version, raised by one first if `raised`."""
    now = {'draw': version()['draw'] + int(raised), 'core': core_key()}
    with open(VERSION, 'w') as f:
        json.dump(now, f, indent=2, sort_keys=True)
        f.write('\n')
    return now


def files_of(out, layer, move):
    """A strip's two images: its colour, and its depth and part."""
    return [os.path.join(out, f'{layer}_{move}{z}.png') for z in ('', '_z')]


class Manifest:
    """The keys of a body's strips in folder `out`: which are fresh, and the new keys of those drawn. Each is kept with
    the run it was last found fresh in (`code`, the forge's code and the run's `settings`): the same code and specs
    build the same keys, so a strip found in this run's is kept without building anything to key it."""

    def __init__(self, out, body, code=None, settings=None):
        self.path = os.path.join(out, f'keys-{body}.json')
        self.code = code and digest(code, settings)
        self.keys = {}
        if os.path.exists(self.path):
            with open(self.path) as f:
                self.keys = json.load(f)

    def fresh(self, name, key, files):
        """Whether strip `name` stands, both its `files` there: found in this run's code, or drawn with the key `key()`
        gives, asked only then. Its entry if so, else None."""
        got = self.keys.get(name)
        if not got or not all(os.path.exists(f) for f in files):
            return None
        if self.code is None or got.get('code') != self.code:
            if got['key'] != key():
                return None
            got['code'] = self.code
        return got

    def put(self, name, key, move, own=None):
        """Strip `name` drawn with `key`: `move` its move's (cell, root), `own` its own (cell, root) where it reaches
        past the move's."""
        self.keys[name] = {'key': key, 'code': self.code, 'move': [list(v) for v in move],
                           'own': own and [list(v) for v in own]}

    def standing(self, out, move, drawn, names):
        """The (cell, root) of `move` as a strip of a layer among `names` not drawn now still lays it, or None: a
        layer drawn beside it keeps it."""
        for layer in names:
            e = self.keys.get(f'{layer}_{move}')
            if layer not in drawn and e and all(os.path.exists(f) for f in files_of(out, layer, move)):
                return e['move']
        return None

    def write(self):
        """Write the keys whole or not at all."""
        tmp = self.path + '.tmp'
        with open(tmp, 'w') as f:
            json.dump(self.keys, f, indent=1, sort_keys=True)
            f.write('\n')
        os.replace(tmp, self.path)


if __name__ == '__main__':
    if sys.argv[1:] not in (['--record'], ['--raise']):
        sys.exit(__doc__.split('\n\n')[-1])
    print('drawing version {draw}, core {core}'.format(**record(sys.argv[1] == '--raise')))

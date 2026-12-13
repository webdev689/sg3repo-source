"""The render cache: a strip is drawn again only when something it is made of changed.

A strip's key is a digest of everything that goes into it, known before Blender builds anything: the forge's code
(every module of the package but its tests), its specs, the palette, the render settings, and the body, the layer and
the move. Renders are deterministic, so a strip whose key is unchanged is kept as it stands; a run whose every strip
is kept never builds the body. The keys are kept beside the strips (`keys-<body>.json` in the run's folder), with each
strip's cell and root, and a strip is kept only while both its images are there."""
import glob
import hashlib
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(HERE, 'specs')
PALETTE = os.path.join(HERE, '..', '..', 'shared', 'palette.json')
VERSION = 1   # raised by hand when a strip is drawn differently and no input above shows it


def sources(here=HERE):
    """The files every strip is drawn from: the package's code, its specs and the palette, by name."""
    code = [p for p in sorted(glob.glob(os.path.join(here, '*.py')))
            if not os.path.basename(p).startswith('test_')]
    specs = sorted(glob.glob(os.path.join(here, 'specs', '*.json')))
    return code + specs + [PALETTE]


def digest(*parts):
    """A stable digest of `parts` (JSON-able values)."""
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()


def code_key(files=None):
    """The digest of every source file's name and bytes."""
    h = hashlib.sha256()
    for p in files if files is not None else sources():
        h.update(os.path.basename(p).encode() + b'\0')
        with open(p, 'rb') as f:
            h.update(f.read())
        h.update(b'\0')
    return h.hexdigest()


def strip_key(code, settings, body, layer, move):
    """A strip's key: the code's digest, the render settings, and what it draws."""
    return digest(VERSION, code, settings, body, layer, move)


def files_of(out, layer, move):
    """A strip's two images: its colour, and its depth and part."""
    return [os.path.join(out, f'{layer}_{move}{z}.png') for z in ('', '_z')]


class Manifest:
    """The keys of a body's strips in folder `out`: which are fresh, and the new keys of those drawn."""

    def __init__(self, out, body):
        self.path = os.path.join(out, f'keys-{body}.json')
        self.keys = {}
        if os.path.exists(self.path):
            with open(self.path) as f:
                self.keys = json.load(f)

    def fresh(self, name, key, files):
        """Whether strip `name` was drawn with `key` and both its `files` are there: its entry if so, else None."""
        got = self.keys.get(name)
        if got and got['key'] == key and all(os.path.exists(f) for f in files):
            return got
        return None

    def put(self, name, key, move, own=None):
        """Strip `name` drawn with `key`: `move` its move's (cell, root), `own` its own (cell, root) where it reaches
        past the move's."""
        self.keys[name] = {'key': key, 'move': [list(v) for v in move], 'own': own and [list(v) for v in own]}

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

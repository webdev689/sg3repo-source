"""Tests of derive_keel.py on a tiny script shaped as The Hollow Orbit's `assets/keel.js`."""

import base64
import gzip
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_keel  # noqa: E402  pylint: disable=wrong-import-position

DECK_GZ = gzip.compress(b"\x00" * 20, mtime=0)
HULL_GZ = gzip.compress(b"\x01" * 40, mtime=0)


def ship(name, packed, ext):
    """One line of the script: a ship with a group, its buffer packed and an atlas PNG."""
    body = {"ext": ext, "groups": [{"name": "Keel", "first": 0, "count": 3}], "atlas": {"size": [4, 2]}, "name": "IRON VOW"}
    return f"const {name}={json.dumps({**body, 'packed': base64.b64encode(packed).decode(), 'png': 'iVBO'})};"


SCRIPT = "\n".join(["function gpuRenderer(){}", 'const SPACE="iVBO";', ship("DECK", DECK_GZ, False), ship("HULL", HULL_GZ, True)])


class DeriveKeelTests(unittest.TestCase):
    def test_each_ship_gives_its_buffer_and_its_parts(self):
        files = derive_keel.parts(SCRIPT)
        self.assertEqual(sorted(files), ["deck.bin", "deck.json", "hull.bin", "hull.json"])
        self.assertEqual(files["deck.bin"], DECK_GZ)
        self.assertEqual(gzip.decompress(files["hull.bin"]), b"\x01" * 40)

    def test_the_parts_keep_all_but_the_buffer_and_the_png(self):
        deck = json.loads(derive_keel.parts(SCRIPT)["deck.json"])
        self.assertEqual(list(deck), ["ext", "groups", "atlas", "name"])
        self.assertEqual(deck["groups"][0]["count"], 3)

    def test_the_same_script_gives_the_same_bytes(self):
        self.assertEqual(derive_keel.parts(SCRIPT), derive_keel.parts(SCRIPT))

    def test_a_script_missing_a_ship_is_refused(self):
        with self.assertRaises(ValueError):
            derive_keel.parts(SCRIPT.replace("const HULL=", "const HOLD="))


if __name__ == "__main__":
    unittest.main()

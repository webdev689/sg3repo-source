"""Tests of derive_arms.py on a script shaped as The Hollow Orbit's `arms/arms.js`."""

import base64
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import derive_arms
else:
    import derive_arms


def b64(data):
    return base64.b64encode(data).decode()


ARMORY = {
    "glyphs": {"A": {"x": 9, "y": 21, "w": 5, "h": 7, "advance": 6, "rows": [14, 17, 17, 31, 17, 17, 17]}, "°": {}},
    "icons": b64(b"icons"),
    "large": b64(b"large"),
    "guns": {"Crimson": {"name": "Claret", "mag": 24, "clips": {"Idle": {"ms": [360], "columns": 1}}}},
    "art": {"0": {"CrimsonIdle": b64(b"zero")}},
    "beacon": {"poses": [[[1, 2, 3, 4, 5, 6]]], "colors": [[0, 1]], "image": b64(b"hands")},
}


def script(armory):
    return ';(function(){\n"use strict";\nconst ARMORY=' + json.dumps(armory) + ";\nconst round=Math.round\n})();\n"


class DeriveArmsTests(unittest.TestCase):
    def test_images_come_out_byte_for_byte(self):
        out = derive_arms.files(script(ARMORY))
        self.assertEqual(out["icons.png"], b"icons")
        self.assertEqual(out["large.png"], b"large")
        self.assertEqual({name for name in out if name.endswith(".png")}, {"icons.png", "large.png"})

    def test_the_table_keeps_only_the_clips_and_the_glyphs(self):
        table = json.loads(derive_arms.files(script(ARMORY))["armory.json"])
        self.assertEqual(table["clips"], {"Crimson": {"Idle": {"ms": [360], "columns": 1}}})
        self.assertEqual(table["glyphs"], ARMORY["glyphs"])
        self.assertEqual(set(table), {"clips", "glyphs"})

    def test_derive_reads_the_staged_script(self):
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder)
            source = stage / derive_arms.SOURCE
            source.parent.mkdir(parents=True)
            source.write_text(script(ARMORY), encoding="utf-8")
            self.assertIn("armory.json", derive_arms.derive(stage))


if __name__ == "__main__":
    unittest.main()

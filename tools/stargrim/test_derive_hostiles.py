"""Tests of derive_hostiles.py on a bundle shaped as The Hollow Orbit's build writes it."""

import base64
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import derive_hostiles
else:
    import derive_hostiles

PNG = b"\x89PNG\r\n\x1a\nnot really"
DATA = {
    "points": [[0.5, 0.5, 0.1]],
    "pages": {
        "husk": {"w": 4, "h": 2, "n": 1, "cols": 2, "anims": {"0_idle_0": {"base": 0, "count": 2, "duration": 0.79,
                                                                             "loop": True}}, "png": ""},
        "cyst": {"w": 1, "h": 1, "n": 1, "cols": 1, "anims": {}, "png": ""},
    },
    "foot": {"husk": 0.125},
    "variants": {"husk": [{"ground": 1.05}]},
    "awaken": [[[54, 97]]],
    "contacts": [[-706, 170, 100]],
}
RUNTIME = "function mountHostiles(data){\n  'use strict'\n  const f=()=>{})()\n}"


def bundle(data):
    for page in data["pages"].values():
        page["png"] = base64.b64encode(PNG).decode()
    return ";(" + RUNTIME + ")(" + json.dumps(data, separators=(",", ":")) + ");\n"


class DeriveHostilesTests(unittest.TestCase):
    def test_each_page_comes_out_as_its_png(self):
        out = derive_hostiles.files(bundle(json.loads(json.dumps(DATA))))
        self.assertEqual(out["husk.png"], PNG)
        self.assertEqual(out["cyst.png"], PNG)

    def test_the_table_keeps_what_the_runtime_reads_without_the_pngs(self):
        out = derive_hostiles.files(bundle(json.loads(json.dumps(DATA))))
        table = json.loads(out["hostiles.json"])
        self.assertEqual(set(table), {"pages", "variants", "awaken", "contacts"})
        self.assertEqual(table["pages"]["husk"], {key: value for key, value in DATA["pages"]["husk"].items()
                                                  if key != "png"})
        self.assertEqual(table["awaken"], DATA["awaken"])
        self.assertNotIn(b" ", out["hostiles.json"])

    def test_derive_reads_the_staged_bundle(self):
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder)
            source = stage / derive_hostiles.SOURCE
            source.parent.mkdir(parents=True)
            source.write_text(bundle(json.loads(json.dumps(DATA))), encoding="utf-8")
            self.assertEqual(sorted(derive_hostiles.derive(stage)), ["cyst.png", "hostiles.json", "husk.png"])


if __name__ == "__main__":
    unittest.main()

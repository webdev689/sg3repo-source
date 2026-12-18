"""Tests of derive_bulwark.py on a manifest shaped as the Lattice Bulwark v3.3 exports it."""

import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_bulwark  # noqa: E402  pylint: disable=wrong-import-position

PAGE = {"w": 208, "h": 172, "n": 4, "cols": 19, "anims": {"0_idle_0": {"base": 0, "count": 1, "duration": 2.2,
                                                                      "loop": True}},
        "sites": [[[56, 64], [152, 64], [104, 110]]], "contacts": [[[89, 165, 1, 12]]]}
MANIFEST = {
    "points": [[0.5, 0.5, 0.1]],
    "pages": {"bulwark": PAGE, "bulwark-open": PAGE, "husk": {"w": 160, "h": 96, "n": 2, "cols": 16, "anims": {}}},
    "emission": {"bulwark": "bulwark-emit.png"},
    "bulwark": {"variants": ["bulwark", "bulwark", "bulwark-open", "bulwark-open"],
                "endings": {"death": "bulwark", "deathR": "bulwark-open"}},
}


class DeriveBulwarkTests(unittest.TestCase):
    def test_keeps_the_two_pages_and_their_routing_only(self):
        table = json.loads(derive_bulwark.table_of(json.loads(json.dumps(MANIFEST))))
        self.assertEqual(set(table), {"pages", "variants", "endings"})
        self.assertEqual(set(table["pages"]), {"bulwark", "bulwark-open"})
        self.assertEqual(table["pages"]["bulwark"], {key: value for key, value in PAGE.items() if key != "n"})
        self.assertEqual(table["endings"], {"death": "bulwark", "deathR": "bulwark-open"})

    def test_refuses_a_mask_on_another_page(self):
        manifest = json.loads(json.dumps(MANIFEST))
        manifest["bulwark"]["variants"][3] = "husk"
        with self.assertRaises(ValueError):
            derive_bulwark.table_of(manifest)

    def test_reads_the_staged_manifest(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / derive_bulwark.SOURCE
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps(MANIFEST), encoding="utf-8")
            self.assertEqual(sorted(derive_bulwark.derive(Path(folder))), ["bulwark.json"])


if __name__ == "__main__":
    unittest.main()

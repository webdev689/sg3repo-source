"""Check the live bridge's art route without putting the source packs or rendered assets in Git."""

import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

if __package__:
    from . import art
else:
    import art


class BridgeDeliveryTests(unittest.TestCase):
    def setUp(self):
        self.builder = art.derive.modules()["bridge"]
        self.files = [row for row in art.table(art.TABLE.read_text()) if row[1].startswith("derived/bridge/")]

    def test_the_bridge_is_separate_from_the_legacy_deck_and_hull(self):
        self.assertEqual({name: path for name, path, *_ in self.files}, {
            "mission/keel/bridge": "derived/bridge/bridge.bin",
            "mission/keel/bridge-atlas": "derived/bridge/bridge.png",
            "mission/keel/worlds": "derived/bridge/worlds.png",
        })
        self.assertFalse(art.studio_kit.held(self.files))
        legacy = [row for row in art.table(art.TABLE.read_text()) if row[1].startswith("derived/keel/")]
        self.assertEqual(len(legacy), 4)
        self.assertEqual(art.studio_kit.held(legacy), legacy)

    def test_an_empty_bucket_or_one_missing_sheet_uses_the_same_verified_packs(self):
        def render(root, pins, bridge, worlds):
            self.assertEqual(pins, ("Pillow==13.0.0",))
            source = bridge[1].parent
            self.assertEqual(bridge, (self.builder.HERE / "bake_conquest_bridge.py", source / "keel", root / "bridge"))
            self.assertEqual(worlds, (self.builder.HERE / "bake_conquest_worlds.py",
                                      source / "conquest/Stargrim-Conquest-v3", root / "bridge/worlds.png"))
            bridge[2].mkdir()
            for _, path, *_ in self.files:
                (bridge[2] / Path(path).name).write_bytes(path.encode())

        fixtures = [(key, path, hashlib.sha256(path.encode()).hexdigest(), len(path)) for key, path, *_ in self.files]
        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "locate") as locate, \
                patch.object(art.intake, "stage"), patch.object(self.builder.render_env, "run", side_effect=render), \
                patch.object(art.studio_kit, "cached", side_effect=AssertionError("Unexpected studio request")):
            cache = Path(folder)
            for index, requested in enumerate([fixtures, *([f] for f in fixtures)]):
                target = cache / str(index)
                art.stage_files(requested, cache, target)
                chosen = locate.call_args.args[2]
                self.assertEqual(set(chosen), {"keel", "conquest"})
                self.assertEqual({row["volume"] for row in chosen.values()}, {"4"})
                self.assertEqual(art.check(requested, target), [])
                self.assertCountEqual([p.relative_to(target).as_posix() for p in target.rglob("*") if p.is_file()],
                                      [path for _, path, *_ in requested])
            # The fixture bytes don't match the live table. No partial stage may be published.
            with self.assertRaisesRegex(ValueError, "verification"):
                art.stage_files(self.files, cache, cache / "corrupt")
            self.assertFalse((cache / "corrupt").exists())


if __name__ == "__main__":
    unittest.main()

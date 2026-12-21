"""Offline release contracts, independent of the external sprite sheets."""
import json
import unittest

if __package__:
    from . import actor_armory, art, derive_armory, intake
else:
    import actor_armory
    import art
    import derive_armory
    import intake


class ArmoryTest(unittest.TestCase):
    def test_intake_uses_the_one_approved_r5_package(self):
        row = intake.read_rows("packs.tsv", "key")["armory"]
        self.assertEqual("armory/" + row["file"], derive_armory.SOURCE)
        self.assertEqual(row["sha256"], derive_armory.DIGEST)
        with self.assertRaisesRegex(ValueError, "Armory v13 R5"):
            derive_armory.files(b"<script>unknown release</script>")

    def test_the_deploy_makes_the_armory_from_its_own_pack(self):
        rows = [row for row in art.table(art.TABLE.read_text(encoding="utf-8")) if row[1].startswith("derived/armory/")]
        self.assertEqual(len(rows), 5)
        self.assertFalse(art.studio_kit.held(rows))

    def test_inventory_includes_every_sight_and_no_sheet_data(self):
        actors = set(actor_armory.keys())
        self.assertEqual(len(actors), 56)
        actors.remove("Marshal/1")  # Second reload capacity shares a side elevation.
        views = {name: {"icon": str(i)} for i, name in enumerate(sorted(actors))}

        def extract():
            data = json.dumps({"views": views, "atlases": ["sheet"]}).encode()
            return derive_armory.firearms(b"})(" + data + b");\n</script>")

        out = extract()
        self.assertEqual(json.loads(out["icons.json"]), {k: v["icon"] for k, v in views.items()})
        self.assertNotIn(b"sheet", out["icons.json"])
        del views["Carmine/0"]
        with self.assertRaisesRegex(ValueError, "incomplete"):
            extract()

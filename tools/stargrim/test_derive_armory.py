"""Offline release contracts, independent of the external sprite sheets."""
import json
import struct
import unittest

if __package__:
    from . import actor_armory, art, blade_art, derive_armory, intake
else:
    import actor_armory
    import art
    import blade_art
    import derive_armory
    import intake


class ArmoryTest(unittest.TestCase):
    def test_every_drawing_of_the_blade_comes_back_whole_on_skin_and_on_steel(self):
        drawn = blade_art.sheets(blade_art.SHEETS)
        cels = json.loads(blade_art.CELS.read_text(encoding="utf-8"))
        count = len(cels["lean"])
        starts, pages = blade_art._first()
        self.assertEqual(len(starts), 2 * count)
        for sheet, hand in enumerate(("skin", "steel")):
            wide, high, _, pixels = drawn[hand]
            self.assertEqual((wide, high, len(pixels)), (192, 108 * count, 192 * 108 * count))
            for key in range(count):
                pos = starts[sheet * count + key]
                cel = bytearray()
                for _ in range(108):
                    left, size = struct.unpack_from("<HH", pages, pos)
                    cel += (bytes(left) + pages[pos + 4:pos + 4 + size]).ljust(192, b"\0")
                    pos += 4 + size
                self.assertEqual(cel, pixels[192 * 108 * key:192 * 108 * (key + 1)], (hand, key))

    def test_each_foundry_colours_every_ink_and_each_clip_names_drawings_there_are(self):
        cels = json.loads(blade_art.CELS.read_text(encoding="utf-8"))
        inks = {len(words.split()) for words in cels["inks"].values()}
        self.assertEqual((len(cels["inks"]), len(inks)), (4, 1))
        last = 16 + inks.pop()
        for _, _, _, pixels in blade_art.sheets(blade_art.SHEETS).values():
            self.assertLessEqual(max(pixels), last)
        named = set(cels["guard"])
        for line in (*cels["clips"].values(), *cels["settle"].values()):
            for cel in line:
                named.update(cel if isinstance(cel, list) else [cel])
        self.assertEqual(named, set(range(len(cels["lean"]))))
        self.assertEqual(cels["lean"][cels["guard"][0]], [0, 0, 0, 0], "the view stands level at rest")

    def test_no_arm_that_holds_the_blade_ends_in_the_air(self):
        for hand, (_, high, _, pixels) in blade_art.sheets(blade_art.SHEETS).items():
            for top in range(0, high, 108):
                cel = [pixels[192 * y:192 * (y + 1)] for y in range(top, top + 108)]
                held = [any(1 <= ink <= 16 for ink in row) for row in cel]
                edge = [*cel[-1], *(row[-1] for row in cel), *(row[0] for row in cel)]
                if any(held):
                    self.assertTrue(any(1 <= ink <= 16 for ink in edge), (hand, top // 108))

    def test_intake_uses_the_one_approved_r5_package(self):
        row = intake.read_rows("packs.tsv", "key")["armory"]
        self.assertEqual("armory/" + row["file"], derive_armory.SOURCE)
        self.assertEqual(row["sha256"], derive_armory.DIGEST)
        with self.assertRaisesRegex(ValueError, "Armory v13 R5"):
            derive_armory.files(b"<script>unknown release</script>", b"{}", b"{}")

    def test_the_deploy_makes_the_armory_from_its_own_pack(self):
        rows = [row for row in art.table(art.TABLE.read_text(encoding="utf-8")) if row[1].startswith("derived/armory/")]
        self.assertEqual(len(rows), 5)
        self.assertFalse(art.studio_kit.held(rows))

    def test_a_menu_gets_each_guns_side_view_with_each_sight_and_no_sheet(self):
        guns = {"Rouge": {"sheet": "all", "views": [{"icon": "a", "held": [0]}, {"icon": "b"}]},
                "Carmine": {"views": [{"icon": "c"}]}}
        self.assertEqual(derive_armory.side_views(json.dumps(guns)), {"Rouge": ["a", "b"], "Carmine": ["c"]})

    def test_the_soldiers_bank_has_each_gun_with_each_sight_and_both_cylinders(self):
        keys = list(actor_armory.keys())
        self.assertEqual((len(keys), len(set(keys))), (55, 55))
        self.assertEqual([key for key in keys if key.startswith("Longwatch")], [f"Longwatch/{i}" for i in range(3)])

"""Offline release contracts, independent of the external sprite sheets."""
from importlib.util import find_spec
import json
import struct
import unittest
from unittest.mock import patch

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

    def test_every_long_gun_gets_a_hand_for_each_tone_and_frame(self):
        def gun(**more):
            fire, clip = {"frames": [[0, 0, None, None]] * 2}, {"cells": [[0, 0, 0]]}
            return {"held": [0, 0, 0], "fire": fire, "aim": clip, "reload": clip, **more}

        def pack():
            hand = {"held": [0, 5, 6], "rest": None, "fire": [[1, 7, 8], None], "aim": [None], "reload": [[1, 9, 9]]}
            return {"at": [[0, 1, 2, 3, 4], [1, 5, 6, 7, 8]], "atlases": ["c", "d"],
                    "views": {"Claret0": [json.loads(json.dumps(hand)) for _ in range(6)]}}

        def fit(hands):
            art = {"views": {"Claret0": gun(), "Carmine": gun(hands=["its own"])}, "at": [[0] * 5] * 3,
                   "atlases": ["a", "b"]}
            return json.loads(derive_armory.fit_hands(json.dumps(art), json.dumps(hands)))

        art = fit(pack())
        self.assertEqual(art["atlases"], ["a", "b", "c", "d"])
        self.assertEqual(art["at"][3:], [[2, 1, 2, 3, 4], [3, 5, 6, 7, 8]])
        self.assertEqual(art["views"]["Carmine"], gun(hands=["its own"]))
        self.assertEqual(art["views"]["Claret0"], gun(hands=[
            {"held": [3, 5, 6], "rest": None, "fire": [[4, 7, 8], None], "aim": [None], "reload": [[4, 9, 9]]}] * 6))
        for spoil in (
            lambda views: views.pop("Claret0"),
            lambda views: views.update(Carmine=views["Claret0"]),
            lambda views: views["Claret0"].pop(),
            lambda views: views["Claret0"][5]["fire"].pop(),
            lambda views: views["Claret0"][0].pop("rest"),
        ):
            hands = pack()
            spoil(hands["views"])
            with self.assertRaisesRegex(ValueError, "hands"):
                fit(hands)

    def test_barrage_the_crimson_flashes_the_scopes_and_the_handle_are_drawn_by_the_pinned_bakers(self):
        def bake(folder, pins, *commands):
            self.assertEqual(pins, derive_armory.PINS)
            for script, before, after in commands:
                self.assertTrue(script.is_file())
                self.assertEqual({before.parent, after.parent}, {folder})
                after.write_bytes(before.read_bytes() + script.stem.encode())

        with patch.object(derive_armory.render_env, "run", side_effect=bake):
            self.assertEqual(derive_armory.redraw(b"atlas "),
                             b"atlas bake_barragebake_crimsonbake_scopesbake_handle")

    @unittest.skipUnless(find_spec("numpy") and find_spec("PIL"), "the baker's own environment has them")
    def test_barrages_handle_lies_level_and_the_rest_of_the_cel_stays(self):
        import numpy as np
        if __package__:
            from . import bake_handle as baker
        else:
            import bake_handle as baker
        art = np.zeros((108, 192, 4), np.uint8)
        gun, slope, flat = (90, 90, 90, 255), (20, 20, 20, 255), (30, 30, 30, 255)
        x, y = baker.POST
        art[y + 4:y + 9, x + 1:x + 4] = art[y + 10:] = gun  # the post, and the gun under it
        for u in range(2, 18):
            art[y + (u - 2) // 4:y + 4 + (u - 2) // 4, x + u] = slope
        grip = np.full((4, 18, 4), flat, np.uint8)
        out = baker.level(art, grip, x, y, baker.DEEP)
        self.assertFalse((out == slope).all(2).any())
        rows, _ = np.nonzero((out == flat).all(2))
        self.assertEqual((rows.min(), rows.max()), (y, y + 3))
        kept = (art == gun).all(2)
        kept[y:y + 4] = False
        self.assertTrue((out[kept] == gun).all())

    @unittest.skipUnless(find_spec("numpy") and find_spec("PIL"), "the baker's own environment has them")
    def test_barrages_hand_keeps_its_grip_and_stays_low(self):
        if __package__:
            from . import bake_barrage as baker
        else:
            import bake_barrage as baker
        self.assertEqual(sum(baker.MS), 2068)
        poses = {cel: baker.settle(*pose) for cel, pose in baker.POSES.items()}
        for cel in range(28, 40):  # finger and thumb close on the round between them
            joints = baker.hand_at(cel, poses).joints
            gap = joints["index"][3] - joints["thumb"][3]
            self.assertLess((gap @ gap) ** .5, 5, cel)
        for cel in range(24, 50):  # the forearm is off the 108 rows the screen shows
            hand = baker.hand_at(cel, poses)
            halfway = (hand.wrist + hand.elbow)[1] / 2 + baker.SINK[cel]
            self.assertGreater(halfway, 108, cel)

    @unittest.skipUnless(find_spec("numpy") and find_spec("PIL"), "the baker's own environment has them")
    def test_a_crimson_flash_burns_on_its_muzzle_and_leaves_the_sight_as_it_was(self):
        import numpy as np
        if __package__:
            from . import bake_crimson as baker
        else:
            import bake_crimson as baker
        pane, steel = (90, 120, 140, 16), (40, 50, 60, 255)
        rest = np.zeros((baker.H, baker.W, 4), np.uint8)
        rest[30:90, 60:130], rest[64:, 94:98] = pane, steel
        for name, (_, (x, y, bore), _, _, _) in baker.GUNS.items():
            burst = baker.flash(name, 0, x, y)
            self.assertEqual(burst[y, x].tolist(), [*baker.FLAME[-1], 255], name)
            lit = [int((baker.flash(name, tick, x, y)[..., 3] == 255).sum()) for tick in range(len(baker.LIFE))]
            self.assertGreater(lit[1], 6 * lit[-1], name)  # it burns out
            old = baker.flash(name, 1, 96, bore, aimed=True)
            old[old[..., 3] < 255] = 0
            fired = np.where(rest[..., 3:] < 180, baker.over(rest, old), rest)
            self.assertTrue((fired != rest).any(), name)
            np.testing.assert_array_equal(baker.cleared(fired, rest), rest, name)

    @unittest.skipUnless(find_spec("numpy") and find_spec("PIL"), "the baker's own environment has them")
    def test_the_black_round_a_scope_opens_and_its_glass_and_its_frame_stay(self):
        import numpy as np
        if __package__:
            from . import bake_scopes as baker
        else:
            import bake_scopes as baker
        far = np.hypot(baker.x - 96, baker.y - 54)
        black, ring, glass = (3, 5, 11, 255), (60, 70, 80, 255), (90, 20, 30, 40)
        scope = np.zeros((baker.H, baker.W, 4), np.uint8)
        scope[:] = black
        scope[far < 49], scope[far < 45], scope[54] = ring, glass, black  # and a cross hair, edge to edge
        for name, solid in baker.SOLID.items():
            cut = baker.opened(scope, solid)
            stays = (far < 49) | solid
            np.testing.assert_array_equal(cut[stays & (baker.y != 54)], scope[stays & (baker.y != 54)], name)
            self.assertFalse(cut[~stays].any(), name)

    def test_a_menu_gets_each_guns_side_view_with_each_sight_and_no_sheet(self):
        guns = {"Rouge": {"sheet": "all", "views": [{"icon": "a", "held": [0]}, {"icon": "b"}]},
                "Carmine": {"views": [{"icon": "c"}]}}
        self.assertEqual(derive_armory.side_views(json.dumps(guns)), {"Rouge": ["a", "b"], "Carmine": ["c"]})

    def test_the_soldiers_bank_has_each_gun_with_each_sight_and_both_cylinders(self):
        keys = list(actor_armory.keys())
        self.assertEqual((len(keys), len(set(keys))), (55, 55))
        self.assertEqual([key for key in keys if key.startswith("Longwatch")], [f"Longwatch/{i}" for i in range(3)])

    def test_a_release_without_all_its_views_is_refused(self):
        def extract(count):
            data = json.dumps({"views": dict.fromkeys(map(str, range(count))), "atlases": ["sheet"]}).encode()
            return data, derive_armory.firearms(b"})(" + data + b");\n</script>")

        self.assertEqual(*extract(55))
        with self.assertRaisesRegex(ValueError, "incomplete"):
            extract(54)

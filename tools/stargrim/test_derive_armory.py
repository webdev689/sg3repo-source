"""Offline release contracts, independent of the external sprite sheets."""
import base64
from importlib.util import find_spec
import json
import struct
import unittest
from unittest.mock import patch
import zlib

if __package__:
    from . import actor_armory, art, blade_art, derive_armory, intake
else:
    import actor_armory
    import art
    import blade_art
    import derive_armory
    import intake


class ArmoryTest(unittest.TestCase):
    def test_blade_keeps_the_edge_and_grip_separate_on_the_firearm_grid(self):
        def drawing(hand):
            cel = bytearray(576 * 324)
            # Common steel on the guard, the changing hand and a single glint.
            cel[0], cel[3], cel[7] = 10, hand, 39
            # A one-pixel edge between sample columns. The second one passes
            # next to the hand but must leave the hand's sample intact.
            for y in range(12):
                cel[y * 576 + 10] = cel[y * 576 + 4] = 38
            stream = zlib.compressobj(wbits=-15)
            return stream.compress(cel) + stream.flush()

        steel, skin = drawing(10), drawing(54)
        atlas = {
            "art": base64.b64encode(steel + skin),
            "offsets": [0, len(steel), len(steel + skin)],
            "count": 1,
            "rows": {"idle": [0], "walk": [0]},
            "centers": [[0, 0]],
            "tips": [None],
            "samples": {"0": [4, 17], "1": [4, 17]},
        }
        starts, pages = blade_art._first(atlas)
        self.assertEqual(len(starts), 2)
        for pos, end, grip in zip(starts, (starts[1], len(pages)), (55, 54)):
            self.assertEqual(struct.unpack_from("<HH", pages, pos), (0, 5))
            self.assertEqual(list(pages[pos + 4:pos + 9]), [10, grip, 0, 38, 17])
            for _ in range(108):
                pos += 4 + struct.unpack_from("<H", pages, pos + 2)[0]
            self.assertEqual(pos, end)

    def test_blade_highlights_follow_the_guard_through_a_crop_and_a_return_cut(self):
        def sliver(y, reverse):
            cel = bytearray(192 * 108)
            for row in range(y):
                strip = bytes([37, 6, 4, 3, 9, 10])
                cel[row * 192 + 12:row * 192 + 18] = strip[::-1] if reverse else strip
            blade_art._bevel(cel, [15, y], [45, 0])
            return [cel[i * 192 + 12:i * 192 + 18] for i in reversed(range(y))]

        outbound = sliver(86, False)
        self.assertEqual(outbound[:70], sliver(70, False))
        self.assertEqual(outbound, [line[::-1] for line in sliver(86, True)])
        self.assertEqual(outbound[9], bytes([38, 10, 3, 8, 16, 2]))
        self.assertEqual(outbound[37], bytes([38, 10, 3, 8, 11, 2]))

    def test_knuckle_shadow_stays_in_the_grip_ramp(self):
        cel = bytearray(192 * 108)
        for i, start in enumerate((48, 82, 116)):
            cel[192 + i] = 6
            cel[384 + i] = cel[576 + i] = start + 2
        blade_art._grip(cel)
        self.assertEqual(cel[192:195], bytes([6, 6, 6]))
        self.assertEqual(cel[384:387], bytes([48, 82, 116]))
        self.assertEqual(cel[576:579], bytes([49, 83, 117]))

    def test_bare_knuckles_use_local_skin_without_repainting_the_edge_or_steel_hand(self):
        def grip(ink):
            cel = bytearray(192 * 108)
            for row in range(3, 10):
                cel[row * 192 + 1:row * 192 + 8] = bytes([91] * 7)
            cel[centre] = ink
            return cel

        centre = 6 * 192 + 4
        for glint in (18, 33, 81, 115):
            bare = grip(glint)
            steel = bare.copy()
            blade_art._grip(bare)
            blade_art._grip(steel, bionic=True)
            self.assertEqual(bare[centre], 91)
            self.assertEqual(bare[centre + 192], 91)
            self.assertEqual(steel[centre], glint)
        ridge = grip(95)
        steel = ridge.copy()
        blade_art._grip(ridge)
        blade_art._grip(steel, bionic=True)
        self.assertEqual(ridge[centre], 95)
        self.assertEqual(steel[centre], 96)
        edge = grip(38)
        edge[centre - 4:centre + 5] = bytes([38] * 9)
        blade_art._grip(edge)
        self.assertEqual(edge[centre - 4:centre + 5], bytes([38] * 9))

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

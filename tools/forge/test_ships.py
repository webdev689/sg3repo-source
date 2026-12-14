"""The ships' forge without Blender: the model's spec, the ship's turn and mounts, the effects' list, and the sheets
and their index as the page reads them."""
import json
import math
import os
import tempfile
import unittest

import numpy as np

import meshspec
import sheets
import shipfx
import shipstage
import vesper


class TestMeshSpec(unittest.TestCase):
    def test_weld_keeps_one_point_a_millimetre_and_drops_the_triangles_it_closes(self):
        points = [(0, 0, 0), (1, 0, 0), (0, 1, 0), (0.0004, 0, 0), (1, 1, 0)]
        kept, tris, whole = meshspec.weld(points, [(0, 1, 2), (3, 1, 4), (0, 3, 1)])
        self.assertEqual(len(kept), 4)
        self.assertEqual(tris[0][0], tris[1][0])
        self.assertEqual(whole.tolist(), [True, True, False])

    def test_a_spec_turns_the_model_and_keeps_each_triangle_s_material(self):
        spec = meshspec.spec_of('t', [(0, -2, 0), (1, -2, 0), (0, -1, 1)], [(0, 1, 2)], [1], ['a  /  b', 'c'], 180)
        points = np.array(spec['points']).reshape(-1, 3)
        self.assertEqual(points[:, 1].tolist().count(2000), 2)
        self.assertEqual(spec['materials'], ['a / b', 'c'])
        self.assertEqual(spec['material'], [1])

    def test_vespers_spec_points_its_nose_along_y_and_every_material_has_a_look(self):
        points, tris, mats, names = meshspec.read(vesper.SPEC)
        self.assertEqual(sorted(names), sorted(vesper.MODEL_LOOKS))
        self.assertTrue(all(look in vesper.LOOKS or look in vesper.GLASS or look in vesper.GLOWS
                            for look in vesper.MODEL_LOOKS.values()))
        nose = points[points[:, 1].argmax()]
        self.assertGreater(nose[1], 7.0)
        self.assertLess(abs(nose[0]), 0.1)
        self.assertEqual(len(tris), len(mats))
        self.assertLess(os.path.getsize(vesper.SPEC), 1_000_000)


class TestShip(unittest.TestCase):
    def test_a_heading_turns_the_nose_clockwise_from_north(self):
        def nose(heading):
            a = shipstage.yaw_of(heading)
            return round(-math.sin(a), 9), round(math.cos(a), 9)
        self.assertEqual(nose(0), (0.0, 1.0))
        self.assertEqual(nose(shipstage.HEADINGS // 4), (1.0, 0.0))
        self.assertEqual(nose(shipstage.HEADINGS // 2), (0.0, -1.0))

    def test_every_mount_lies_on_the_ship_and_pairs_left_with_right(self):
        for name, ((x, y, z), way) in vesper.MOUNTS.items():
            self.assertLess(abs(x), 7.5, name)
            self.assertLess(abs(y), 8.0, name)
            if name.endswith('left'):
                (rx, ry, rz), rway = vesper.MOUNTS[name[:-4] + 'right']
                self.assertEqual((rx, ry, rz), (-x, y, z), name)
                self.assertAlmostEqual(math.sin(rway), -math.sin(way), msg=name)

    def test_the_gear_and_the_doors_ease_from_their_ends(self):
        self.assertEqual((vesper.eased(-1), vesper.eased(0), vesper.eased(1), vesper.eased(2)), (0, 0, 1, 1))
        self.assertAlmostEqual(vesper.eased(0.5), 0.5)
        for leg in vesper.GEAR.values():
            self.assertEqual(len(leg['stowed']), 2)

    def test_every_effect_has_a_way_or_faces_the_camera_and_registers_its_looks(self):
        for name, (ways, frames, build) in shipfx.EFFECTS.items():
            self.assertIn(ways, (1, shipstage.HEADINGS), name)
            self.assertGreater(frames, 0, name)
            self.assertTrue(callable(build), name)

    def test_a_flame_runs_from_its_start_to_its_tip_and_is_mirrored(self):
        outline = shipfx.taper(2.0, 0.6, start=0.5)
        vs = [v for _, v in outline]
        self.assertAlmostEqual(min(vs), 0.5)
        self.assertAlmostEqual(max(vs), 2.5)
        self.assertTrue(0.25 < max(u for u, _ in outline) <= 0.3)
        self.assertAlmostEqual(sum(u for u, _ in outline), 0.0)


def fake(w, h, x0, y0, depth=0.5):
    rgba = np.zeros((h, w, 4), np.uint8)
    rgba[...] = (200, 10, 10, 255)
    rgba[0, 0, 3] = 0
    zs = np.full((h, w), depth)
    zs[0, 0] = np.inf
    return rgba, zs, x0, y0


class TestSheets(unittest.TestCase):
    def test_packing_lays_every_box_on_a_page_apart(self):
        rng = np.random.default_rng(3)
        sizes = [tuple(int(v) for v in rng.integers(1, 300, 2)) for _ in range(300)]
        places, pages = sheets.pack(sizes, page=1024)
        self.assertGreater(pages, 1)
        taken = {}
        for (w, h), (p, x, y) in zip(sizes, places):
            self.assertLessEqual(x + w, 1024)
            self.assertLessEqual(y + h, 1024)
            grid = taken.setdefault(p, np.zeros((1024, 1024), bool))
            self.assertFalse(grid[y:y + h, x:x + w].any())
            grid[y:y + h, x:x + w] = True
        self.assertEqual(sheets.pack(sizes, page=1024), (places, pages))

    def test_depth_round_trips_and_is_empty_where_nothing_is_drawn(self):
        zs = np.array([[shipstage.DEPTH_BASE, 0.0, 3.25, np.inf]])
        px = sheets.depth_rgba(zs).astype(np.float64)
        back = (px[..., 0] * 256 + px[..., 1]) / shipstage.DEPTH_SCALE + shipstage.DEPTH_BASE
        np.testing.assert_allclose(back[0, :3], zs[0, :3], atol=1 / shipstage.DEPTH_SCALE)
        self.assertEqual(px[0, :, 3].tolist(), [255, 255, 255, 0])

    def test_the_index_gives_each_frame_its_cell_about_the_origin(self):
        drawn = [(('ship', 'vesper', 'hull', 0, 0), fake(10, 6, 80, 85)),
                 (('ship', 'vesper', 'hull', 0, 1), None),
                 (('ship', 'vesper', 'gear', 1, 1), fake(4, 4, 90, 90)),
                 (('effect', 'bolt', None, 0, 2), fake(3, 7, 87, 84))]
        with tempfile.TemporaryDirectory() as out:
            index = sheets.write(out, drawn, (88, 88), 4, {'vesper': vesper.MOUNTS})
            with open(os.path.join(out, sheets.INDEX)) as f:
                self.assertEqual(json.load(f), json.loads(json.dumps(index)))
            for page in index['pages']:
                self.assertTrue(os.path.exists(os.path.join(out, page['colour'])))
                self.assertTrue(os.path.exists(os.path.join(out, page['depth'])))
        layers = index['ships']['vesper']['layers']
        self.assertEqual(layers['hull'][0][0][3:], [10, 6, -8, -3])
        self.assertIsNone(layers['hull'][0][1])
        self.assertEqual(layers['gear'][0], [])
        self.assertEqual(layers['gear'][1][1][3:], [4, 4, 2, 2])
        self.assertEqual(index['effects']['bolt'][0][:2], [None, None])
        self.assertEqual(index['effects']['bolt'][0][2][3:], [3, 7, -1, -4])
        self.assertEqual(len(index['ships']['vesper']['mounts']['phaser']), 4)
        self.assertEqual(index['headings'], 4)


if __name__ == '__main__':
    unittest.main()

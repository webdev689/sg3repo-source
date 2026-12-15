"""The ships' forge without Blender: the model's spec, the views' grid and turns, the mounts, jets, gear and paint,
the effects, and the sheets and their index as the page reads them."""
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


def heights(points, triangles, x, y):
    """The lowest and the highest the model's surface is straight up through (`x`, `y`), metres."""
    a, b, c = (points[triangles[:, k]] for k in range(3))
    e1, e2, off = (b - a)[:, :2], (c - a)[:, :2], np.array([x, y]) - a[:, :2]
    den = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    with np.errstate(divide='ignore', invalid='ignore'):
        u = (off[:, 0] * e2[:, 1] - off[:, 1] * e2[:, 0]) / den
        v = (e1[:, 0] * off[:, 1] - e1[:, 1] * off[:, 0]) / den
        z = a[:, 2] + u * (b - a)[:, 2] + v * (c - a)[:, 2]
    z = z[(u >= 0) & (v >= 0) & (u + v <= 1)]
    return z.min(), z.max()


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
    def test_the_grid_numbers_its_views_rolls_fastest(self):
        views = shipstage.views()
        self.assertEqual(len(views), len(shipstage.YAWS) * len(shipstage.PITCHES) * len(shipstage.ROLLS))
        iy, ip, ir = 2, 3, 4
        self.assertEqual(views[(iy * len(shipstage.PITCHES) + ip) * len(shipstage.ROLLS) + ir],
                         (shipstage.YAWS[iy], shipstage.PITCHES[ip], shipstage.ROLLS[ir]))

    def test_a_view_turns_the_nose_right_up_and_the_right_wing_down(self):
        def at(view, v):
            return np.round(shipstage.turned(view) @ v, 9).tolist()
        self.assertEqual(at((0, 0, 0), (1, 2, 3)), [1, 2, 3])
        self.assertEqual(at((90, 0, 0), (0, 1, 0)), [1, 0, 0])
        self.assertEqual(at((0, 90, 0), (0, 1, 0)), [0, 0, 1])
        self.assertEqual(at((0, 0, 90), (1, 0, 0)), [0, 0, -1])

    def test_blender_s_turn_is_the_view_s(self):
        def r(axis, a):
            c, s = math.cos(a), math.sin(a)
            i, j = [(1, 2), (2, 0), (0, 1)][axis]
            m = np.eye(3)
            m[i, i], m[i, j], m[j, i], m[j, j] = c, -s, s, c
            return m
        for view in shipstage.views((-30, 10), (-20, 10), (-45, 30)):
            x, y, z = shipstage.euler(view)
            np.testing.assert_allclose(r(2, z) @ r(0, x) @ r(1, y), shipstage.turned(view), atol=1e-12)

    def test_every_mount_lies_on_the_ship_points_one_way_and_pairs_left_with_right(self):
        for name, ((x, y, z), way) in vesper.MOUNTS.items():
            self.assertLess(abs(x), 7.5, name)
            self.assertLess(abs(y), 8.0, name)
            self.assertAlmostEqual(float(np.linalg.norm(way)), 1.0, msg=name)
            if name.endswith('left'):
                (rx, ry, rz), rway = vesper.MOUNTS[name[:-4] + 'right']
                self.assertEqual((rx, ry, rz), (-x, y, z), name)
                self.assertEqual(tuple(rway), (-way[0], way[1], way[2]), name)

    def test_every_jet_fires_square_off_its_block_and_mirrors_its_twin(self):
        for name, nozzles in vesper.JETS.items():
            for at, way in nozzles:
                self.assertEqual(sorted(abs(c) for c in way), [0, 0, 1], name)
                block = vesper.NOSE_JET if at[1] > 0 else vesper.TAIL_JET
                off = np.subtract(at, (math.copysign(block[0], at[0]), block[1], block[2]))
                self.assertGreater(float(np.dot(off, way)), 0.1, name)
            twin = name.replace('left', '?').replace('right', 'left').replace('?', 'right')
            mirrored = [((-x, y, z), (-dx, dy, dz)) for (x, y, z), (dx, dy, dz) in nozzles]
            self.assertEqual(sorted(vesper.JETS[twin]), sorted(mirrored), name)

    def test_the_gear_and_the_doors_ease_from_their_ends(self):
        self.assertEqual((vesper.eased(-1), vesper.eased(0), vesper.eased(1), vesper.eased(2)), (0, 0, 1, 1))
        self.assertAlmostEqual(vesper.eased(0.5), 0.5)

    def test_stowed_each_gear_sits_inside_the_hull_and_its_shut_doors_inside_the_belly(self):
        points, triangles = meshspec.read(vesper.SPEC)[:2]
        half, shut = vesper.BAY_HALF, math.radians(vesper.BAY_SHUT)
        foot_x, foot_y = vesper.FOOT
        for name, (x, y, hinge, sole) in vesper.GEARS.items():
            for out in np.linspace(0.0, half, 12):
                for across in (x - out, x + out):
                    for along in np.linspace(y - vesper.BAY_LENGTH / 2, y + vesper.BAY_LENGTH / 2, 15):
                        lowest = hinge - (half - out) * math.sin(shut) - vesper.DOOR_THICK * math.cos(shut)
                        self.assertGreater(lowest, heights(points, triangles, across, along)[0], (name, across, along))
            for across in np.linspace(x - foot_x, x + foot_x, 9):
                for along in np.linspace(y - foot_y, y + foot_y, 13):
                    self.assertGreater(sole, heights(points, triangles, across, along)[0], (name, across, along))
            # The piston's top, the highest of the gear, stays under the hull's top.
            self.assertLess(sole + vesper.PISTON_TOP, heights(points, triangles, x, y)[1], name)
            self.assertGreater(sole, hinge - (half - foot_x) * math.sin(shut), f"{name}: the doors shut under the foot")

    def test_the_doors_open_clear_of_the_feet_before_they_drop_and_all_three_stand_on_one_ground(self):
        (opens, opened), (drops, dropped) = vesper.OPENS, vesper.DROPS
        self.assertEqual((opens, dropped), (0.0, 1.0))
        half = vesper.BAY_HALF
        share = vesper.eased((drops - opens) / (opened - opens))
        angle = math.radians(vesper.BAY_SHUT + (vesper.BAY_OPEN - vesper.BAY_SHUT) * share)
        self.assertGreater(half - half * math.cos(angle), vesper.FOOT[0], "the doors' edges are past the feet's sides")
        points = meshspec.read(vesper.SPEC)[0]
        self.assertLess(vesper.GROUND, points[:, 2].min() - 1.0)
        self.assertEqual(sorted(vesper.GEARS), ['left', 'nose', 'right'])
        for name, (_, _, _, sole) in vesper.GEARS.items():
            # Down, each piston's top stays inside its sleeve, which drops half as far.
            drop = sole - vesper.GROUND
            self.assertGreater(vesper.PISTON_TOP - drop, vesper.SLEEVE[0] - drop / 2, name)

    def test_every_painted_look_is_on_its_channel_s_ramp_and_the_paint_fits_its_byte(self):
        self.assertLessEqual(len(vesper.CHANNELS), 7)
        looks = {**vesper.LOOKS, **vesper.GLOWS, **shipfx.GLOWS}
        for look, channel in {**vesper.PAINT, **shipfx.PAINT}.items():
            self.assertEqual(looks[look][0], vesper.CHANNELS[channel - 1][1], look)

    def test_every_effect_has_frames_and_a_builder_and_every_part_has_its_own(self):
        names = {'thrust_low', 'thrust_high', 'muzzle_left', 'muzzle_right', 'phaser'}
        self.assertEqual(set(shipfx.MOUNTED), names | {f'jet_{jet}' for jet in vesper.JETS})
        for name, (frames, build) in {**shipfx.MOUNTED, **shipfx.WORLD}.items():
            self.assertGreater(frames, 0, name)
            self.assertTrue(callable(build), name)

    def test_a_boost_s_plume_is_over_three_times_the_low_s_and_a_step_hotter_throughout(self):
        steps = {look: step for look, (_, step) in shipfx.GLOWS.items()}
        low, high = shipfx.PLUMES[False], shipfx.PLUMES[True]
        self.assertGreater(high[0][0][0], 3 * low[0][0][0])
        for (_, cool), (_, hot) in zip(low, high):
            self.assertGreater(steps[hot], steps[cool], hot)

    def test_the_jets_flares_are_the_engines_light_and_flicker_as_the_plumes_do(self):
        for look in ('fx_gas_outer', 'fx_gas_core'):
            self.assertEqual(shipfx.PAINT.get(look), shipfx.PAINT['fx_plume_core'], look)
        for jet in vesper.JETS:
            self.assertEqual(shipfx.MOUNTED[f'jet_{jet}'][0], 1 + shipfx.MOUNTED['thrust_low'][0], jet)

    def test_a_flame_swells_to_its_width_then_narrows_to_its_tip(self):
        profile = shipfx.flame(2.0, 0.6, head=0.25, n=8)
        self.assertEqual((profile[0][0], profile[-1][0]), (0.0, 2.0))
        self.assertAlmostEqual(max(r for _, r in profile), 0.3)
        self.assertLess(profile[-1][1], 0.01)


def fake(w, h, x0, y0, depth=0.5, paint=9):
    rgba = np.zeros((h, w, 4), np.uint8)
    rgba[...] = (200, 10, 10, 255)
    rgba[0, 0, 3] = 0
    zs = np.full((h, w), depth)
    zs[0, 0] = np.inf
    return rgba, zs, np.full((h, w), paint, np.uint8), x0, y0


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

    def test_depth_and_paint_round_trip_and_are_empty_where_nothing_is_drawn(self):
        zs = np.array([[shipstage.DEPTH_BASE, 0.0, 3.25, np.inf]])
        px = sheets.depth_rgba(zs, np.array([[1, 2, 3, 4]], np.uint8)).astype(np.float64)
        back = (px[..., 0] * 256 + px[..., 1]) / shipstage.DEPTH_SCALE + shipstage.DEPTH_BASE
        np.testing.assert_allclose(back[0, :3], zs[0, :3], atol=1 / shipstage.DEPTH_SCALE)
        self.assertEqual(px[0, :, 2].tolist(), [1, 2, 3, 0])
        self.assertEqual(px[0, :, 3].tolist(), [255, 255, 255, 0])

    def test_the_index_gives_each_frame_its_cell_about_the_origin(self):
        drawn = [(('ship', 'vesper', 'hull', 0, 0), fake(10, 6, 80, 85)),
                 (('ship', 'vesper', 'hull', 0, 1), None),
                 (('ship', 'vesper', 'gear', 1, 1), fake(4, 4, 90, 90)),
                 (('effect', 'blast', None, 2, 0), fake(3, 7, 87, 84))]
        grid = {'yaws': [0], 'pitches': [0], 'rolls': [0, 15]}
        meta = {'channels': []}
        with tempfile.TemporaryDirectory() as out:
            index = sheets.write(out, drawn, (88, 88), grid, {'vesper': meta})
            with open(os.path.join(out, sheets.INDEX)) as f:
                self.assertEqual(json.load(f), json.loads(json.dumps(index)))
            for page in index['pages']:
                self.assertTrue(os.path.exists(os.path.join(out, page['colour'])))
                self.assertTrue(os.path.exists(os.path.join(out, page['depth'])))
        vesper_ = index['ships']['vesper']
        self.assertEqual(vesper_['layers']['hull'][0][0][3:], [10, 6, -8, -3])
        self.assertIsNone(vesper_['layers']['hull'][0][1])
        self.assertEqual(vesper_['layers']['gear'][0], [])
        self.assertEqual(vesper_['layers']['gear'][1][1][3:], [4, 4, 2, 2])
        self.assertEqual(index['effects']['blast'][:2], [None, None])
        self.assertEqual(index['effects']['blast'][2][3:], [3, 7, -1, -4])
        self.assertEqual(index['views'], grid)


if __name__ == '__main__':
    unittest.main()

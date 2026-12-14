"""The palette's grade, the raster, the strips, the index, the cache's keys and its guard, without Blender:
python3 -I -m unittest discover -s tools/forge"""
import json
import os
import tempfile
import unittest
import zlib
from unittest import mock

import numpy as np

import cache
import layers
import madeof
import palette
import raster
import strips


def read_png(path):
    """An 8-bit RGBA PNG as written by strips.write_png: (h, w, 4) uint8."""
    with open(path, 'rb') as f:
        data = f.read()
    w, h = int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big')
    at, idat = 8, b''
    while at < len(data):
        n = int.from_bytes(data[at:at + 4], 'big')
        if data[at + 4:at + 8] == b'IDAT':
            idat += data[at + 8:at + 8 + n]
        at += 12 + n
    raw = zlib.decompress(idat)
    rows = [raw[y * (w * 4 + 1) + 1:(y + 1) * (w * 4 + 1)] for y in range(h)]
    return np.frombuffer(b''.join(rows), np.uint8).reshape(h, w, 4)


class Palette(unittest.TestCase):
    def test_sixteen_ramps_of_sixteen(self):
        r = palette.ramps()
        self.assertEqual(len(r), 16)
        for name in ('void', 'skin_fair', 'skin_mid', 'skin_deep', 'photon'):
            self.assertEqual(r[name].shape, (16, 3))
        self.assertEqual(len(palette.colours()), len({tuple(c) for v in r.values() for c in v}))

    def test_ramps_run_dark_to_light(self):
        for name, ramp in palette.ramps().items():
            y = palette.luminance(palette.to_linear(ramp))
            self.assertTrue(np.all(np.diff(y) >= 0), name)

    def test_a_surface_facing_the_camera_keeps_its_base_step(self):
        light = 1.6
        for ramp, step in (('skin_mid', 9), ('umber', 6), ('gunmetal', 8)):
            lit = np.array(palette.base_colour(ramp, step)) * light
            rgb8 = np.round(255 * np.where(lit <= 0.0031308, lit * 12.92, 1.055 * lit ** (1 / 2.4) - 0.055))
            y = palette.luminance(palette.to_linear(rgb8[None]))
            self.assertEqual(int(palette.steps(y, ramp, step, light)[0]), step, ramp)

    def test_more_light_climbs_the_ramp(self):
        grey = np.array([[40, 40, 40], [90, 90, 90], [160, 160, 160], [230, 230, 230]])
        y = palette.luminance(palette.to_linear(grey))
        for curve in (None, *palette.CURVES.values()):
            self.assertTrue(np.all(np.diff(palette.steps(y, 'skin_mid', 9, 1.6, curve)) >= 0))

    def test_each_class_runs_darker_in_the_middle_and_brighter_at_the_top_than_a_matte_light(self):
        for name, curve in palette.CURVES.items():
            self.assertLess(np.interp(0.5, *curve), 0.5, name)
            self.assertGreater(np.interp(1.25, *curve), 1.25, name)
            self.assertTrue(np.all(np.diff(curve[1]) > 0), name)
        base = palette.luminance(palette.to_linear(palette.ramps()['skin_mid'][9])) * 1.6
        lit = np.array([0.5, 1.0, 1.25]) * base
        matte, skin = (palette.steps(lit, 'skin_mid', 9, 1.6, c) for c in (None, palette.CURVES['skin']))
        self.assertEqual(matte[1], 9)
        self.assertLess(skin[0], matte[0])
        self.assertGreaterEqual(skin[2] - matte[2], 3)

    def test_a_face_loses_its_noise_and_keeps_its_seams(self):
        work = np.full((5, 7, 4), 255, np.uint8)
        work[..., :3] = 120
        work[1, 1, :3] = 126   # a texel the render's noise lifted
        work[:, 4, :3] = 40    # a seam, a texel wide
        ids = np.ones((5, 7), np.int16)
        for kind in ('gun', 'cloth'):
            out = palette.grade(work, ids, {1: ('gunmetal', 8, kind)}, 1.0)
            self.assertEqual(tuple(out[1, 1, :3]), tuple(out[2, 2, :3]), kind)
            self.assertLess(int(out[2, 4, 0]), int(out[2, 2, 0]), kind)

    def test_grade_lays_every_drawn_pixel_on_the_palette(self):
        rng = np.random.default_rng(3)
        work = rng.integers(0, 256, (12, 10, 4)).astype(np.uint8)
        work[..., 3] = np.where(rng.random((12, 10)) > 0.3, 255, 0)
        ids = np.where(np.arange(10)[None, :] < 5, 1, 2).repeat(12, 0).astype(np.int16)
        out = palette.grade(work, ids, {1: ('skin_mid', 9, 'skin'), 2: ('umber', 6, 'gun')}, 1.6)
        self.assertEqual(palette.off_palette(out), 0)
        self.assertGreater(palette.off_palette(work), 0)

    def test_a_drawn_material_with_no_ramp_is_refused(self):
        work = np.full((2, 2, 4), 255, np.uint8)
        with self.assertRaises(ValueError):
            palette.grade(work, np.full((2, 2), 7, np.int16), {1: ('skin_mid', 9, None)}, 1.6)


class Raster(unittest.TestCase):
    def test_split_triangles_are_short(self):
        co = np.array([[0, 0, 0], [0.2, 0, 0], [0, 0, 0.2]], float)
        splits = []
        v, t, c, _ = raster.triangles(co, np.array([[0, 1, 2]]), np.array([5]), None, splits)
        edges = np.linalg.norm(v[t[:, 1]] - v[t[:, 0]], axis=1)
        self.assertLessEqual(edges.max(), raster.MAX_EDGE + 1e-12)
        self.assertTrue(np.all(c == 5))
        self.assertTrue(np.allclose(raster.replay(co, splits), v))

    def test_nearest_surface_wins(self):
        px, py = np.array([0.0, 10, 0, 0, 10, 0]), np.array([0.0, 0, 10, 0, 0, 10])
        depth = np.array([2.0, 2, 2, 1, 1, 1])
        tris, cls = np.array([[0, 1, 2], [3, 4, 5]]), np.array([1, 2])
        img, z = raster.rasterize(px, py, depth, tris, cls, 12, 12, with_depth=True)
        self.assertEqual(img[1, 1], 2)
        self.assertEqual(z[1, 1], 1.0)
        self.assertEqual(img[11, 11], 0)
        self.assertTrue(np.isinf(z[11, 11]))


def frame(w, h, x0, y0, colour=200, depth=0.5, part=3):
    work = np.zeros((h, w, 4), np.uint8)
    work[...] = (colour, colour, colour, 255)
    return work, np.full((h, w), depth), x0, y0, np.full((h, w), part, np.uint8)


class Strips(unittest.TestCase):
    ROOT = (50, 80)

    def test_cell_fits_every_box_about_the_root(self):
        cell, root = strips.cell_of([(45, 20, 52, 81), (40, 30, 51, 80)], self.ROOT)
        self.assertEqual(cell, [23, 61])
        self.assertEqual(root, [11, 60])

    def test_a_layer_past_the_cell_grows_its_own(self):
        cell, root = [21, 61], [10, 60]
        self.assertIsNone(strips.grown([[frame(5, 5, 48, 40)]], cell, root, self.ROOT))
        own = strips.grown([[frame(5, 5, 30, 10)]], cell, root, self.ROOT)
        self.assertEqual(own, ([31, 71], [20, 70]))

    def test_strip_lays_views_in_rows_and_frames_in_cells(self):
        rows = [[frame(3, 2, 49, 78), None], [None, frame(3, 2, 49, 78, depth=-1.0, part=12)]]
        rgba, z = strips.strip(rows, [5, 4], [2, 3], self.ROOT)
        self.assertEqual(rgba.shape, (8, 10, 4))
        self.assertEqual(rgba[1, 1, 3], 255)
        self.assertEqual(rgba[1, 6, 3], 0)
        d = int(z[5, 6, 0]) << 8 | int(z[5, 6, 1])
        self.assertEqual(d, int(round((-1.0 - strips.DEPTH_BASE) * strips.DEPTH_SCALE)))
        self.assertEqual(z[5, 6, 2], 12)

    def test_part_byte_keeps_the_part_and_the_tone(self):
        b = strips.part_byte(np.array([3, 12, 0]), np.array([1, 2, 0]))
        self.assertEqual(list(b & 15), [3, 12, 0])
        self.assertEqual(list(b >> 4), [1, 2, 0])

    def test_png_round_trip(self):
        img = np.random.default_rng(1).integers(0, 256, (7, 9, 4)).astype(np.uint8)
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, 'a.png')
            strips.write_png(path, img)
            self.assertTrue(np.array_equal(read_png(path), img))
            self.assertFalse(os.path.exists(path + '.tmp'))

    def test_index_keeps_the_other_bodys_strips(self):
        order = ['idle', 'walk']
        run = {'moves': {'walk': {'frames': 4, 'cell': [9, 9], 'root': [4, 8]}},
               'strips': [('body', 'walk', None), ('hair_short', 'walk', ([11, 11], [5, 10]))],
               'order': {'hair_short': 0.07}}
        with tempfile.TemporaryDirectory() as d:
            strips.write_index(d, 'man', run, order)
            strips.write_index(d, 'woman', run, order)
            run2 = {'moves': {'idle': {'frames': 1, 'cell': [9, 9], 'root': [4, 8]}},
                    'strips': [('body', 'idle', None), ('hair_short', 'walk', None)]}
            index = strips.write_index(d, 'man', run2, order)
            with open(os.path.join(d, 'looks.json')) as f:
                self.assertEqual(index, json.load(f))
        man = index['bodies']['man']
        self.assertEqual(man['layers']['body'], ['idle', 'walk'])
        self.assertNotIn('cells', man)
        self.assertEqual(index['bodies']['woman']['cells']['hair_short']['walk'],
                         {'frames': 4, 'cell': [11, 11], 'root': [5, 10]})
        self.assertEqual(index['order'], {'hair_short': 0.07})
        self.assertEqual(index['depth'], {'base': strips.DEPTH_BASE, 'scale': strips.DEPTH_SCALE})

    def test_a_body_no_longer_drawn_leaves_the_index_and_its_folder_with_it(self):
        run = {'moves': {'idle': {'frames': 1, 'cell': [9, 9], 'root': [4, 8]}}, 'strips': [('body', 'idle', None)]}
        with tempfile.TemporaryDirectory() as d:
            for body in ('man', 'unisex'):
                os.makedirs(os.path.join(d, body))
                strips.write_index(d, body, run, ['idle'])
            os.makedirs(os.path.join(d, 'fp'))
            index = strips.keep_drawn(d, ('unisex',), ('body',), ('idle',))
            self.assertEqual(sorted(index['bodies']), ['unisex'])
            self.assertEqual(sorted(os.listdir(d)), ['fp', 'looks.json', 'looks.json.lock', 'unisex'])

    def test_a_layer_or_move_no_longer_drawn_leaves_the_index_and_its_files_with_it(self):
        run = {'moves': {'idle': {'frames': 1, 'cell': [9, 9], 'root': [4, 8]},
                         'walk': {'frames': 4, 'cell': [9, 9], 'root': [4, 8]}},
               'strips': [('body', 'idle', None), ('body', 'walk', None), ('cape', 'idle', ([11, 11], [5, 10])),
                          ('hair', 'walk', ([11, 11], [5, 10]))]}
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, 'unisex'))
            for layer, move, _ in run['strips']:
                for file in (f'{layer}_{move}.png', f'{layer}_{move}_z.png'):
                    open(os.path.join(d, 'unisex', file), 'w').close()
            strips.write_index(d, 'unisex', run, ['idle', 'walk'])
            mine = strips.keep_drawn(d, ('unisex',), ('body', 'hair'), ('idle',))['bodies']['unisex']
            self.assertEqual(mine['layers'], {'body': ['idle']})
            self.assertEqual(sorted(mine['moves']), ['idle'])
            self.assertNotIn('cells', mine)
            self.assertEqual(sorted(os.listdir(os.path.join(d, 'unisex'))), ['body_idle.png', 'body_idle_z.png'])


# the index a figure's run and first person's write, as the page reads it (client/src/forge/looks.test.ts)
SAMPLE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'src', 'forge',
                      'forge-index.sample.json')
SAMPLE_FIGURE = {
    'moves': {'idle': {'frames': 1, 'cell': [81, 111], 'root': [40, 99]},
              'rifle_shot': {'frames': 2, 'cell': [90, 112], 'root': [44, 100],
                             'muzzle': [[[70, 40], [72, 41]]] * 5}},
    'strips': [('body', 'idle', None), ('body', 'rifle_shot', None), ('rifle', 'rifle_shot', ([96, 112], [47, 100]))],
    'order': {'rifle': 0.5}, 'cover': {'attire': 2}, 'under': {'body': 1}, 'hides': {'attire': ['torso', 'arm_L']}}
SAMPLE_FIRST_PERSON = {
    'moves': {'rifle_aim_reddot': {'frames': 1, 'cell': [320, 216], 'root': [0, 0], 'muzzle': [[160, 92]],
                                   'aim': [[160, 100]], 'window': [[160, 100, 9, 7]],
                                   'counter': [None]},
              'rifle_ready': {'frames': 2, 'cell': [320, 216], 'root': [0, 0],
                              'counter': [[200, 150, 214, 148, 215, 156, 201, 158], None]}},
    'strips': [('body', 'rifle_ready', None), ('rifle', 'rifle_ready', None), ('rifle', 'rifle_aim_reddot', None)]}


class PageIndex(unittest.TestCase):
    def test_the_page_s_sample_is_the_index_the_forge_writes(self):
        import fprender
        order = ['rifle_ready', 'rifle_aim_reddot', 'run']
        first = strips.merge({}, SAMPLE_FIRST_PERSON, None, order)
        run = fprender.index_run('run', {'body': (([103, 117], [-180, -99]), None)})   # the empty hands' run
        written = {'figure': strips.merge({}, SAMPLE_FIGURE, 'man', ['idle', 'rifle_shot']),
                   'firstPerson': strips.merge(first, run, None, order)}
        with open(SAMPLE) as f:
            self.assertEqual(json.load(f), json.loads(json.dumps(written)), 'the index changed: write the sample anew')


class Cache(unittest.TestCase):
    def test_sources_are_the_code_specs_and_palette_not_the_tests_nor_publishing(self):
        names = [os.path.basename(p) for p in cache.sources()]
        self.assertIn('render.py', names)
        self.assertIn('moves.json', names)
        self.assertIn('palette.json', names)
        self.assertFalse(any(n.startswith('test_') for n in names))
        self.assertNotIn('publish.py', names)

    def test_a_digest_reads_every_number_in_order_and_a_mapping_whatever_its_order(self):
        base = cache.digest({'a': 1, 'b': np.arange(3.0)}, [1.5, 'x'], None)
        self.assertEqual(base, cache.digest({'b': np.arange(3.0), 'a': 1}, (1.5, 'x'), None))
        for other in (({'a': 1, 'b': np.arange(3.0, dtype=np.float32)}, [1.5, 'x'], None),
                      ({'a': 1, 'b': np.array([0.0, 1.0, 2.5])}, [1.5, 'x'], None),
                      ({'a': 2, 'b': np.arange(3.0)}, [1.5, 'x'], None),
                      ({'a': 1, 'b': np.arange(3.0)}, ['x', 1.5], None),
                      ({'a': 1, 'b': np.arange(3.0)}, [1.5, 'x'], 0)):
            self.assertNotEqual(base, cache.digest(*other))
        with self.assertRaises(TypeError):   # an object whose fields the key would not know
            cache.digest(object())

    def test_the_core_drawing_code_is_recorded_with_the_drawing_version(self):
        self.assertEqual(cache.version()['core'], cache.core_key(),
                         'the core drawing code changed (cache.py CORE): if it draws a strip differently, raise the '
                         'drawing version (python3 tools/forge/cache.py --raise), else record it (--record)')

    def test_the_core_is_the_forges_own_code(self):
        for name in cache.CORE:
            self.assertTrue(os.path.exists(os.path.join(cache.HERE, name)), name)

    def test_raising_the_drawing_version_records_the_core_with_it(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, 'drawing.json')
            with open(path, 'w') as f:
                json.dump({'draw': 4, 'core': 'old'}, f)
            with mock.patch.object(cache, 'VERSION', path):
                self.assertEqual(cache.record(), {'draw': 4, 'core': cache.core_key()})
                cache.record(raised=True)
                self.assertEqual(cache.version(), {'draw': 5, 'core': cache.core_key()})

    def test_code_key_reads_the_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'a.py')
            keys = []
            for text in ('x = 1\n', 'x = 2\n'):
                with open(p, 'w') as f:
                    f.write(text)
                keys.append(cache.code_key([p]))
            self.assertNotEqual(*keys)

    def test_a_strip_is_fresh_only_with_its_key_and_files(self):
        with tempfile.TemporaryDirectory() as d:
            files = [os.path.join(d, n) for n in ('body_idle.png', 'body_idle_z.png')]
            m = cache.Manifest(d, 'man')
            m.put('body_idle', 'k1', ([9, 9], [4, 8]))
            m.write()
            m = cache.Manifest(d, 'man')
            self.assertIsNone(m.fresh('body_idle', lambda: 'k1', files))
            for f in files:
                open(f, 'w').close()
            self.assertEqual(m.fresh('body_idle', lambda: 'k1', files)['move'], [[9, 9], [4, 8]])
            self.assertIsNone(m.fresh('body_idle', lambda: 'k2', files))

    def test_a_strip_found_in_the_same_run_is_kept_without_asking_its_key(self):
        def unasked():
            raise AssertionError('the key was asked for')
        run = ('code', {'samples': 64})
        with tempfile.TemporaryDirectory() as d:
            files = cache.files_of(d, 'body', 'idle')
            for f in files:
                open(f, 'w').close()
            m = cache.Manifest(d, 'man', *run)
            m.put('body_idle', 'k1', ([9, 9], [4, 8]))
            m.write()
            self.assertIsNotNone(cache.Manifest(d, 'man', *run).fresh('body_idle', unasked, files))
            for other in (('code2', {'samples': 64}), ('code', {'samples': 32})):   # asked, and moved
                self.assertIsNone(cache.Manifest(d, 'man', *other).fresh('body_idle', lambda: 'k2', files))
            m = cache.Manifest(d, 'man', 'code2', {'samples': 64})
            self.assertIsNotNone(m.fresh('body_idle', lambda: 'k1', files))   # asked, and held: found in this run
            m.write()
            self.assertIsNotNone(cache.Manifest(d, 'man', 'code2', {'samples': 64}).fresh('body_idle', unasked, files))

    def test_the_hand_check_measures_again_only_the_holds_whose_make_moved(self):
        with mock.patch.object(madeof, 'fp_holds', lambda: {'blade': 'b1', 'rifle': 'r1'}):
            self.assertEqual(madeof.unchecked('an old pass')[0], ['blade', 'rifle'])
            stale, record = madeof.unchecked({'code': 'old', 'holds': {'blade': 'b1', 'rifle': 'r0'}})
        self.assertEqual(stale, ['rifle'])
        with mock.patch.object(madeof, 'fp_holds', side_effect=AssertionError('measured under the same code')):
            self.assertEqual(madeof.unchecked(record), ([], record))


class Layers(unittest.TestCase):
    def test_the_forges_own_layers(self):
        for name in ('body', 'hair_crop', 'brows'):
            self.assertIn(name, layers.LAYERS)
            self.assertTrue(layers.draws(name, 'idle'))
        self.assertTrue(layers.LAYERS['brows'].shaped)

    def test_every_hair_style_is_a_layer_hung_clear_of_the_outfits_where_it_hangs_and_twinned_where_shaved(self):
        import hair
        hairs = {n for n in layers.LAYERS if n.startswith('hair_')}
        self.assertEqual(len(hair.STYLES), 14)
        want = {f'hair_{s}' for s in hair.STYLES} | {f'hair_{s}_suited' for s in hair.HANGING}
        want |= {f'{n}_l' for n in want if n.startswith('hair_sidebraid')}
        self.assertEqual(hairs, want)
        self.assertEqual({layers.LAYERS[n].part for n in hairs}, {raster.HAIR_PART})


if __name__ == '__main__':
    unittest.main()

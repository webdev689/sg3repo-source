"""The weapons' item pictures: the level turn, the frame round a weapon, which layers are items, their keys and the
`--items` run, without Blender; with Blender, a stand-in rod drawn, laid on the palette and kept:
python3 -I -m unittest discover -s tools/forge"""
import contextlib
import io
import json
import os
import tempfile
import unittest

import numpy as np

import cache
import items
import layers
import mathx
import palette
import render
from test_output import read_png

ROD = 'PLACEHOLDER_ROD'   # a stand-in held weapon, registered by these tests alone
ROD_LOW, ROD_HIGH, ROD_HALF, TIP = -0.1, 0.5, 0.012, 0.44   # its grip end, its far end, half its girth, its tip


@contextlib.contextmanager
def registered(name, **kw):
    """Layer `name` registered while the block runs."""
    layers.add(name, lambda figure: [], **kw)
    try:
        yield
    finally:
        del layers.LAYERS[name]


class Layout(unittest.TestCase):
    def test_the_business_end_points_right_and_the_edge_down(self):
        turn = np.array(items.LEVEL)
        self.assertTrue(np.allclose(turn @ turn.T, np.eye(3)))
        self.assertAlmostEqual(float(np.linalg.det(turn)), 1.0)
        self.assertTrue(np.allclose(turn @ (0, 0, 1), (1, 0, 0)))
        self.assertTrue(np.allclose(turn @ (1, 0, 0), (0, 0, -1)))

    def test_the_frame_fits_the_weapon_with_its_margin(self):
        width, height, middle = items.framed(np.array([[-0.5, 0.0, -0.05], [0.5, 0.1, 0.05]]), 100.0)
        self.assertEqual((width, height), (104, 14))
        self.assertTrue(np.allclose(middle, (0.0, 0.05, 0.0)))

    def test_a_picture_is_cut_to_what_it_draws(self):
        work = np.zeros((6, 8, 4), np.uint8)
        work[2:4, 3:7, 3] = 255
        self.assertEqual(items.cut(work).shape, (2, 4, 4))


class Registry(unittest.TestCase):
    def test_only_layers_registered_as_items_are_drawn_large(self):
        self.assertNotIn('body', items.names())
        with registered('stand_in_item', moves=(), item=True), registered('stand_in_held', moves=()):
            self.assertIn('stand_in_item', items.names())
            self.assertNotIn('stand_in_held', items.names())
        self.assertNotIn('stand_in_item', items.names())

    def test_an_item_key_changes_with_its_layer_its_code_and_its_samples(self):
        key = items.item_key('code', {'samples': 64}, 'a')
        self.assertEqual(key, items.item_key('code', {'samples': 64}, 'a'))
        for other in (items.item_key('code', {'samples': 64}, 'b'), items.item_key('code2', {'samples': 64}, 'a'),
                      items.item_key('code', {'samples': 32}, 'a')):
            self.assertNotEqual(key, other)
        self.assertNotEqual(key, cache.strip_key('code', {'samples': 64}, items.BODY, 'a', 'idle'))

    def test_the_items_run_alone_draws_no_strip(self):
        with tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(io.StringIO()) as said:
            render.main(['--items', '--layers', 'body', '--out', out])   # no item asked for: none drawn
            self.assertEqual(sorted(os.listdir(out)), ['items'])
        self.assertIn('items: 0 kept, 0 to draw', said.getvalue())


def _rod(figure):
    """The stand-in: a square rod along the held frame's +Z, its last few centimetres another material."""
    import bpy
    obs = []
    for name, (z0, z1) in ((ROD, (ROD_LOW, TIP)), (f'{ROD}_TIP', (TIP, ROD_HIGH))):
        h = ROD_HALF
        corners = [(x, y, z) for z in (z0, z1) for x, y in ((-h, -h), (h, -h), (h, h), (-h, h))]
        faces = [(0, 3, 2, 1), (4, 5, 6, 7)] + [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)]
        me = bpy.data.meshes.new(name)
        me.from_pydata(corners, [], faces)
        me.materials.append(figure.M[name])
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        obs.append(ob)
    figure.hold('right', obs)
    return obs


@unittest.skipUnless(mathx.BLENDER, 'drawing needs Blender')
class Drawn(unittest.TestCase):
    def test_a_stand_in_rod_is_drawn_level_on_the_palette_and_kept(self):
        import materials
        materials.add(ROD, materials.Look('gunmetal', 9))
        materials.add(f'{ROD}_TIP', materials.Look('signal', 9))
        layers.add(ROD, _rod, moves=(), item=True)
        try:
            with tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(io.StringIO()) as said:
                argv = ['--items', '--layers', ROD, '--out', out, '--samples', '8']
                render.main(argv)
                picture = read_png(os.path.join(out, 'items', f'{ROD}.png'))
                render.main(argv)
        finally:
            del layers.LAYERS[ROD], materials.LOOKS[ROD], materials.LOOKS[f'{ROD}_TIP']
        self.assertIn('items: 1 kept, 0 to draw', said.getvalue())
        with open(os.path.join(cache.SPECS, f'{items.BODY}-shape.json')) as f:
            per_m = items.SIZE * 62.0 * json.load(f)['scale']
        h, w = picture.shape[:2]
        self.assertLessEqual(abs(w - (ROD_HIGH - ROD_LOW) * per_m), 3)
        self.assertLessEqual(abs(h - 2 * ROD_HALF * per_m), 3)
        self.assertEqual(palette.off_palette(picture), 0)
        self.assertTrue(set(np.unique(picture[..., 3])) <= {0, 255})
        tip = {tuple(c) for c in palette.ramps()['signal']}
        on_tip = np.array([[tuple(px[:3]) in tip and px[3] for px in row] for row in picture], bool)
        columns = np.nonzero(on_tip.any(axis=0))[0]
        self.assertGreater(len(columns), 0)
        self.assertGreaterEqual(columns.min(), w * (TIP - ROD_LOW) / (ROD_HIGH - ROD_LOW) - 3)


if __name__ == '__main__':
    unittest.main()

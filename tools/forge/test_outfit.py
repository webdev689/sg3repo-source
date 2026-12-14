"""The USC patrol attire without Blender: its looks, the parts it hides and how the index carries them, the clamp's
tilt, the geometry kit, and its first-person garments: python3 -I -m unittest discover -s tools/forge"""
import importlib.util
import math
import unittest

import numpy as np

import fparm
import fplayers
import fprender
import layers
import materials
import meridian
import modelcut
import outfitkit
import paint
import palette
import patrol
import patrolgear
import raster
import render
import strips
import suitmodel

HAS_SKIMAGE = importlib.util.find_spec('skimage') is not None
SUITS = (patrol, meridian)


class Looks(unittest.TestCase):
    def test_every_material_names_a_ramp_and_a_step_on_it(self):
        ramps = palette.ramps()
        for name in patrol.SLOTS:
            look = materials.LOOKS[name]
            self.assertIn(look.ramp, ramps, name)
            self.assertTrue(0 <= look.step < 16, name)
            self.assertIn(look.tone, (None, *strips.CHANNELS), f'{name}: the page recolours it by a channel alone')
        self.assertEqual(patrol.slot('usc_plate'), 0)
        self.assertEqual(len(set(patrol.SLOTS)), len(patrol.SLOTS))


class Hides(unittest.TestCase):
    def test_the_attire_hides_all_but_the_head_and_the_open_helmet_nothing(self):
        attire, helmet = layers.LAYERS[patrol.ATTIRE], layers.LAYERS[patrol.HELMET]
        self.assertEqual(set(attire.hides) | {'skull'}, set(raster.PIECES))
        self.assertNotIn('skull', attire.hides)
        self.assertEqual(helmet.hides, ())
        self.assertEqual(layers.LAYERS['body'].hides, ())
        self.assertEqual(fplayers.LAYERS[patrol.ATTIRE].hides, attire.hides)

    def test_the_meridian_hides_all_but_the_head_and_its_closed_helmet_the_head(self):
        attire, helmet = layers.LAYERS[meridian.ATTIRE], layers.LAYERS[meridian.HELMET]
        self.assertEqual(set(attire.hides) | {'skull'}, set(raster.PIECES))
        self.assertNotIn('skull', attire.hides)
        self.assertEqual(helmet.hides, ('skull',))
        self.assertEqual(fplayers.LAYERS[meridian.ATTIRE].hides, attire.hides)

    def test_a_layer_hiding_a_part_the_body_has_not_is_refused(self):
        with self.assertRaises(AssertionError):
            layers.add('tail_warmer', None, hides=('tail',))
        self.assertNotIn('tail_warmer', layers.LAYERS)
        with self.assertRaises(AssertionError):
            fplayers.wear('tail_warmer', (), hides=('tail',))

    def test_the_index_lists_what_each_layer_drawn_hides(self):
        own = ([3, 4], [1, 2])
        run = render.index_run('idle', {'body': (own, None), patrol.ATTIRE: (own, None), patrol.HELMET: (own, None)})
        self.assertEqual(run['hides'], {patrol.ATTIRE: list(patrol.HIDES[patrol.ATTIRE])})
        index = strips.merge({}, run, 'man', ['idle'])
        self.assertNotIn(patrol.HELMET, index['hides'])
        self.assertEqual(index['order'][patrol.ATTIRE], patrol.ORDER)
        bare = strips.merge({}, render.index_run('idle', {'body': (own, None)}), 'man', ['idle'])
        self.assertNotIn('hides', bare)

    def test_first_persons_index_lists_the_attires_hides(self):
        move = fplayers.moves()[0]
        run = fprender.index_run(move, {'body': (([3, 4], [1, 2]), None), patrol.ATTIRE: (([3, 4], [1, 2]), None)})
        self.assertEqual(run['hides'], {patrol.ATTIRE: list(patrol.HIDES[patrol.ATTIRE])})


class Suits(unittest.TestCase):
    def test_every_piece_loads_painted_in_its_suits_looks(self):
        for suit in SUITS:
            for file in sorted({f for _, f, _, _ in suit.PIECES} | {suit.HELMET_FILE}):
                p, tris, mats, w, bones, colour = suitmodel.load(suit.SUIT, file)
                self.assertTrue(set(mats) <= {*paint.PAINT[suit.SUIT], *paint.DYED.get(suit.SUIT, ())}, file)
                self.assertTrue({f'{suit.SUIT}_{m}' for m in mats} <= set(materials.LOOKS), file)
                self.assertEqual(colour.shape, p.shape, file)
                self.assertTrue(((colour >= 0) & (colour <= 1)).all(), file)
                self.assertTrue((tris >= 0).all() and (tris < len(p)).all(), file)

    def test_the_meridians_tunic_and_tails_wear_its_dyed_cloth_and_its_plates_their_cream(self):
        for file, cloth in (('crossed-tunic', True), ('tunic-tails-l', True), ('layered-cuirass', False),
                            ('meridian-helmet', False)):
            mats = set(suitmodel.load('meridian', file)[2])
            self.assertEqual(('cloth' in mats, 'cream' in mats), (cloth, not cloth), file)
        self.assertIsNone(paint._gain('meridian', 'cream'))
        self.assertLess(paint._gain('meridian', 'cloth')[1], 0.2)   # the cream's green taken down: red

    def test_a_models_mesh_names_its_file(self):
        self.assertEqual(modelcut.file_of('Knee.L'), 'knee-l')
        self.assertEqual(modelcut.file_of('Tunic Tails.R.001'), 'tunic-tails-r')
        self.assertEqual(modelcut.file_of('Helmet • Open Face'), 'helmet-open-face')

    def test_a_face_painted_across_is_cut_with_no_edge_left_half_cut(self):
        classes = paint.PAINT['usc']
        tex = np.zeros((16, 16, 3))
        tex[:, :8], tex[:, 8:] = paint.colour(classes['white'][0]), paint.colour(classes['navy'][0])
        p = np.array([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0, 0.1, 0]], float)
        wts = np.eye(4, dtype=np.float32)
        tris = np.array([[0, 1, 2], [0, 2, 3]])
        p, uv, wts, tris = modelcut.refine(p, p[:, :2] / 0.1, wts, tris, tex, modelcut.refs_of(classes))
        self.assertGreater(len(tris), 2)
        np.testing.assert_allclose(uv * 0.1, p[:, :2], atol=1e-12)   # each new point at its edge's middle
        np.testing.assert_allclose(wts.sum(1), 1.0, atol=1e-6)
        area = 0.5 * np.linalg.norm(np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]]), axis=1)
        self.assertAlmostEqual(float(area.sum()), 0.01, places=12)
        edges = {}
        for t in tris.tolist():
            for a, b in zip(t, t[1:] + t[:1]):
                edges[(min(a, b), max(a, b))] = edges.get((min(a, b), max(a, b)), 0) + 1
        self.assertLessEqual(max(edges.values()), 2)
        rim = sum(np.linalg.norm(p[a] - p[b]) for (a, b), n in edges.items() if n == 1)
        self.assertAlmostEqual(float(rim), 0.4, places=9, msg='an edge cut on one side only would lengthen the rim')
        mixed = [t for t in tris if p[t, 0].min() < 0.05 < p[t, 0].max()]
        self.assertTrue(all(np.linalg.norm(p[t] - p[np.roll(t, 1)], axis=1).max() <= modelcut.SPLIT for t in mixed))


class Clamp(unittest.TestCase):
    def test_the_jaw_leans_its_foot_out_and_back_as_the_hilt_hangs(self):
        way, opens = patrolgear._lean(*patrolgear.CLAMP_LEAN)
        np.testing.assert_allclose(way, [-0.2756, -0.1669, 0.9467], atol=1e-4)
        np.testing.assert_allclose(opens, [0.0, -0.9848, -0.1736], atol=1e-4)
        self.assertAlmostEqual(float(way @ opens), 0.0, places=9)
        up, front = patrolgear._lean(0.0, 0.0)
        np.testing.assert_allclose(up, [0, 0, 1], atol=1e-12)
        np.testing.assert_allclose(front, [0, -1, 0], atol=1e-12)


class Kit(unittest.TestCase):
    def test_a_closed_plate_is_shut_every_edge_between_two_faces(self):
        m = outfitkit.Mesh()
        th = np.linspace(0.0, 2 * math.pi, 12, endpoint=False)
        rows = [np.stack([0.1 * np.cos(th), 0.1 * np.sin(th), np.full(12, z)], axis=1) for z in (0.0, 0.1, 0.2)]
        g = outfitkit.solid(m, np.array(rows), 0.01, slot=3, closed=True)
        self.assertEqual(g.shape, (3, 12, 3))
        edges = {}
        for f in m.f:
            for a, b in zip(f, f[1:] + f[:1]):
                edges[tuple(sorted((a, b)))] = edges.get(tuple(sorted((a, b))), 0) + 1
        self.assertEqual(set(edges.values()), {2})
        inner = m.verts()[36:]
        np.testing.assert_allclose(np.hypot(inner[:, 0], inner[:, 1]), 0.09, atol=1e-9)

    def test_faces_fan_into_triangles_keeping_their_slots(self):
        m = outfitkit.Mesh()
        outfitkit.box(m, (0, 0, 0), (0.1, 0.1, 0.1), (0, -1, 0), (0, 0, 1), slot=2)
        outfitkit.dome(m, (0, 0, 0.2), 0.02, (0, -1, 0), slot=5, n=6)
        t, s = m.triangles()
        self.assertEqual(len(t), 12 + 2 * 2 * 6 + 6)
        self.assertEqual((s == 2).sum(), 12)
        self.assertTrue((t < len(m.verts())).all())

    def test_a_plate_lies_its_gap_out_from_the_bodys_outline(self):
        th = np.linspace(0.0, 2 * math.pi, 400, endpoint=False)
        z = np.repeat(np.linspace(0.9, 1.1, 21), len(th))
        ring = np.tile(th, 21)
        p = np.stack([0.15 * np.cos(ring), 0.15 * np.sin(ring), z], axis=1)
        O = outfitkit.Outline(p, np.array(['torso'] * len(p)))
        g = O.rings(['torso'], [1.0], 0.012, np.linspace(-1.0, 1.0, 9))
        np.testing.assert_allclose(np.hypot(g[0, :, 0], g[0, :, 1]), 0.162, atol=2e-3)
        np.testing.assert_allclose(g[0, :, 2], 1.0)


class FirstPerson(unittest.TestCase):
    def test_the_attire_is_worn_wherever_the_bare_arms_are_drawn(self):
        for suit in SUITS:
            for move in fplayers.moves():
                self.assertEqual(fplayers.draws(suit.ATTIRE, move), fplayers.draws('body', move), move)

    def test_every_garment_it_wears_is_made_in_a_look_of_its_own(self):
        for suit in SUITS:
            garments = fplayers.LAYERS[suit.ATTIRE].garments
            self.assertIsNotNone(fparm.GARMENTS[garments[0][0]].upper, 'the sleeve first: it gives the upper arm')
            self.assertEqual(garments[0][1], f'{suit.SUIT}_black' if suit is meridian else 'usc_navy')
            for name, mat in garments:
                self.assertIn(name, fparm.GARMENTS)
                self.assertIn(mat, patrol.SLOTS)

    def test_its_pieces_ride_the_forearm_or_the_palm(self):
        for name, _ in {g for suit in SUITS for g in fplayers.LAYERS[suit.ATTIRE].garments}:
            if name == 'glove':
                continue
            g = fparm.GARMENTS[name]
            v, t, piece = g.make(1.1, 1.0, fparm.WRIST - 0.03)
            self.assertTrue(len(t) and (t >= 0).all() and (t < len(v)).all(), name)
            self.assertEqual(len(piece), len(v))
            self.assertEqual(set(piece.tolist()), {-1} if g.cover == 'arm' else {0}, name)

    def test_a_suit_s_own_forearm_lies_along_the_first_person_forearm(self):
        import suitfp
        r = 1.293
        for suit in SUITS:
            for name, _ in fplayers.LAYERS[suit.ATTIRE].garments:
                if '_fp_' not in name:
                    continue
                v, t, _ = fparm.GARMENTS[name].make(1.29, r, fparm.WRIST - 0.04)
                share = v[:, 2] / fparm.WRIST
                self.assertTrue((share > suitfp.KEEP[0] - 1e-9).all() and (share < suitfp.KEEP[1] + 1e-9).all(), name)
                off = np.hypot(v[:, 0], v[:, 1]) / fparm.sleeve_r(np.clip(share, 0.0, 1.0), r)
                self.assertTrue(0.5 < np.median(off) < 1.6, (name, np.median(off)))

    @unittest.skipUnless(HAS_SKIMAGE, 'the hand is meshed by skimage')
    def test_the_dressed_arms_are_made_for_every_hold(self):
        import fpheld
        for name, h in fpheld.holds().items():
            move = next(iter(h['moves']))
            for suit, want in ((patrol, {'usc_navy', 'usc_orange', 'usc_glove', 'usc_plate'}),
                               (meridian, {'meridian_black', 'meridian_white', 'meridian_plum', 'meridian_gold'})):
                dressed = fpheld.arms(name, move, h['moves'][move][0], fplayers.LAYERS[suit.ATTIRE].garments)
                self.assertTrue(want <= {m for _, _, _, m in dressed}, name)


if __name__ == '__main__':
    unittest.main()

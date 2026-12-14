"""First person without Blender: the eye's geometry and raster, the holds' spec, the layers, the first-person index and
cell, and (where scikit-image is installed) the hand, the fist's grip and the arms:
python3 -I -m unittest discover -s tools/forge"""
import importlib.util
import os
import tempfile
import unittest

import numpy as np

import cache
import fpheld
import fplayers
import fpstage
import strips

HAS_SKIMAGE = importlib.util.find_spec('skimage') is not None
S = {'focal': 300.0}


class Eye(unittest.TestCase):
    def test_a_point_lands_where_it_was_unprojected(self):
        p = fpstage.unproject(250.0, 40.0, 0.6, S)
        u, v, z = fpstage.project(p[None], S)
        self.assertAlmostEqual(u[0], fpstage.OX + 250.0)
        self.assertAlmostEqual(v[0], fpstage.OY + 40.0)
        self.assertAlmostEqual(z[0], 0.6)

    def test_a_pose_lays_the_root_on_its_base_and_the_far_end_on_its_tip(self):
        pose = {'base': [200.0, 170.0], 'depth': 0.5, 'tip': [150.0, 20.0], 'roll': 30.0}
        M, short = fpstage.pose_matrix(pose, S, 0.8)
        self.assertEqual(short, 0.0)
        ends = np.array([[0.0, 0.0, 0.0, 1.0], [0.0, 0.0, 0.8, 1.0]]) @ M.T
        u, v, _ = fpstage.project(ends[:, :3], S)
        np.testing.assert_allclose(u - fpstage.OX, [200.0, 150.0], atol=1e-6)
        np.testing.assert_allclose(v - fpstage.OY, [170.0, 20.0], atol=1e-6)
        np.testing.assert_allclose(M[:3, :3] @ M[:3, :3].T, np.eye(3), atol=1e-9)
        self.assertGreater(ends[1, 1], ends[0, 1])   # the far end points away from the eye

    def test_the_raster_keeps_the_nearer_triangle_and_its_depth(self):
        near = [fpstage.unproject(u, v, 0.4, S) for u, v in ((100, 50), (140, 50), (100, 90))]
        far = [fpstage.unproject(u, v, 0.9, S) for u, v in ((90, 40), (150, 40), (90, 100))]
        u, v, z = fpstage.project(np.array(near + far), S)
        index, depth = fpstage.raster(u, v, z, np.array([[3, 4, 5], [0, 1, 2]]))
        at = (fpstage.OY + 55, fpstage.OX + 105)
        self.assertEqual(index[at], 1)
        self.assertAlmostEqual(depth[at], 0.4, places=6)
        self.assertEqual(index[fpstage.OY + 60, fpstage.OX + 92], 0)
        self.assertEqual(index[0, 0], -1)
        self.assertTrue(np.isinf(depth[0, 0]))


class Holds(unittest.TestCase):
    def test_the_planned_moves_and_their_poses(self):
        holds = fpheld.holds()
        for move in ('blade_idle', 'blade_over', 'blade_side', 'blade_thrust', 'rifle_ready', 'rifle_shot',
                     'rifle_run', 'rifle_reload'):
            self.assertIn(move, fplayers.moves())
        self.assertEqual(len(fplayers.moves()), len(set(fplayers.moves())))
        for name, h in holds.items():
            self.assertGreater(h['length'], 0.0)
            self.assertEqual(set(h['light']) - {'exposure'}, {'lamp', 'sun', 'world'})
            for move, frames in h['moves'].items():
                self.assertEqual(fpheld.hold_of(move), name)
                for p in frames:
                    self.assertTrue({'base', 'depth', 'tip', 'roll'} <= set(p), move)
                    self.assertGreater(p['depth'], fpstage.NEAR)
                    if name == 'blade':
                        self.assertTrue({'lean', 'swing'} <= set(p), move)
        self.assertTrue(set(holds['rifle']['load_moves']) <= set(holds['rifle']['moves']))
        points = holds['rifle']['points']
        self.assertAlmostEqual(np.linalg.norm(points['grip_axis']), 1.0, places=4)
        self.assertEqual(points['muzzle'], [0.0, 0.0, holds['rifle']['length']])

    def test_the_empty_hands_run_a_stride_with_the_arms_alone(self):
        import fprender
        import meridian
        import patrol
        run = fpheld.holds()[fpheld.FISTS]['moves']['run']
        self.assertEqual(fpheld.hold_of('run'), fpheld.FISTS)
        self.assertEqual(len(run), 8)
        arms = ['body', patrol.ATTIRE, meridian.ATTIRE]
        self.assertEqual([n for n in fplayers.LAYERS if fplayers.draws(n, 'run')], arms)
        self.assertEqual(fprender.index_run('run', {'body': (([9, 9], [0, 0]), None)})['moves']['run']['frames'], 8)
        self.assertEqual(fpheld.lit_at(fpheld.FISTS), fpheld.lit_at('blade'))   # lit as the arm round the blade
        np.testing.assert_allclose(run[2]['tip'], fpheld.STROKE['tip'])   # the stroke's top, the fist forward
        np.testing.assert_allclose(run[6]['tip'], np.add(fpheld.STROKE['tip'], fpheld.STROKE['travel']))
        np.testing.assert_allclose(run[1]['base'], run[3]['base'])   # rising and falling through the same place,
        self.assertAlmostEqual(run[1]['wrist'], -run[3]['wrist'])     # the wrist leading, then trailing

    def test_the_blade_s_edge_leads_each_blow(self):
        h = fpheld.holds()['blade']
        for move in ('blade_over', 'blade_over_left', 'blade_side', 'blade_side_back', 'blade_over_right'):
            frames = [fpstage.pose_matrix(p, h['shape'], h['length'])[0] for p in h['moves'][move]]
            mid = lambda M: M[:3, 3] + M[:3, 2] * h['length'] * 0.7   # noqa: E731
            lead = [float(a[:3, 0] @ (mid(b) - mid(a))) / np.linalg.norm(mid(b) - mid(a))
                    for a, b in zip(frames, frames[1:])]
            # the edge leads into the blow, which lands on the third frame; after it, the follow-through may slide
            # a little along the flat
            self.assertTrue(all(x > 0.0 for x in lead[:2]), (move, lead))
            self.assertTrue(all(x > -0.2 for x in lead), (move, lead))

    def test_the_body_layer_draws_every_move(self):
        self.assertIn('body', fplayers.LAYERS)
        for move in fplayers.moves():
            self.assertTrue(fplayers.draws('body', move))


class Output(unittest.TestCase):
    def test_a_cell_fits_its_boxes_and_holds_the_screens_corner(self):
        import fprender
        ox, oy = fprender.ROOT_PX
        cell, root = fprender.cell_of([(ox + 150, oy + 100, ox + 200, oy + 200),
                                       (ox + 120, oy + 140, ox + 170, oy + 210)])
        self.assertEqual(cell, [80, 110])
        self.assertEqual(root, [-120, -100])

    def test_the_first_person_index_lies_at_the_top(self):
        import fprender
        with tempfile.TemporaryDirectory() as d:
            fprender.write_index(d, 'blade_idle', {'body': (([30, 20], [-200, -150]), None)})
            index = strips.write_index(d, None, fprender.index_run('rifle_shot', {'body': (([9, 9], [0, 0]), None)}),
                                       fplayers.moves())
        self.assertEqual(index['screen'], list(fpstage.SCREEN))
        self.assertEqual(index['layers']['body'], ['blade_idle', 'rifle_shot'])
        self.assertEqual(index['moves']['blade_idle'], {'frames': 1, 'cell': [30, 20], 'root': [-200, -150],
                                                        'hold': 'blade'})
        self.assertNotIn('bodies', index)

    def test_a_layer_drawn_beside_kept_strips_keeps_their_cell(self):
        with tempfile.TemporaryDirectory() as d:
            m = cache.Manifest(d, 'fp')
            m.put('body_blade_idle', 'k', ([30, 20], [-200, -150]))
            self.assertIsNone(m.standing(d, 'blade_idle', {'blade': None}, ['body', 'blade']))
            for f in cache.files_of(d, 'body', 'blade_idle'):
                open(f, 'w').close()
            self.assertEqual(m.standing(d, 'blade_idle', {'blade': None}, ['body', 'blade']), [[30, 20], [-200, -150]])
            self.assertIsNone(m.standing(d, 'blade_idle', {'body': None}, ['body', 'blade']))


@unittest.skipUnless(HAS_SKIMAGE, 'the hand is meshed by scikit-image')
class Hand(unittest.TestCase):
    def test_a_pose_of_no_joints_keeps_the_mesh(self):
        import fparm
        import fphand
        H = fparm.hand(1.3)
        np.testing.assert_array_equal(fphand.pose(H.v, H.rig, {}), H.v)
        self.assertEqual(set(np.unique(H.rig['piece'])), {0, 1, 2, 3, 4})

    def test_the_bare_arm_runs_from_the_elbow_and_bends_only_past_the_wrist(self):
        import fparm
        import fphand
        A = fparm.bare(1.3)
        self.assertLess(A.v[:, 2].min(), 0.0)
        fore = A.rig['piece'] < 0
        self.assertTrue(fore.any())
        bent = fphand.pose(A.v, A.rig, {'knuckle': 60.0, 'fold': 60.0, 'thumb_in': 30.0})
        low = A.v[:, 2] < fphand.WRIST - 0.05
        np.testing.assert_array_equal(bent[low], A.v[low])

    def test_the_blade_fist_closes_on_its_grip(self):
        h = fpheld.holds()['blade']['shape']
        joints, a, d, mid = fpheld.grip(h['hand'], h['grip_r'])
        # the fist as the search closes it: a change to the hand or to the search moves it
        self.assertAlmostEqual(joints['thumb_in'], 60.9228515625, places=6)
        self.assertAlmostEqual(joints['middle_curl'], 87.63755977153778, places=6)
        np.testing.assert_allclose(mid, [-0.008878010282748197, -0.04087775999999999, 0.3841852514824296], atol=1e-9)

    def test_the_empty_fist_closes_as_the_blade_s_round_a_hilt_not_drawn(self):
        joints = fpheld._empty(fpheld.holds()[fpheld.FISTS]['shape'])
        # the fist as the search closes it: a change to the hand, the search or the hilt's radius moves it
        self.assertAlmostEqual(joints['thumb_in'], -2.99072265625, places=6)
        self.assertAlmostEqual(joints['middle_curl'], 101.30903244018555, places=6)
        self.assertEqual(fpheld.holds()[fpheld.FISTS]['contacts'], {'held': {fpheld.RIGHT: {'thumb': 'fingers'}}})

    def test_the_reload_s_left_hand_closes_round_the_cell(self):
        import fparm
        h = fpheld.holds()['rifle']
        fingers, thumb = fpheld.links(fparm.bare(h['shape']['hand']).rig)
        for f, pose in enumerate(h['moves']['rifle_reload']):
            load = np.asarray(pose.get('load', (0.0, 0.0, 0.0)))   # the cell carried with the hand
            arm = next(v for side, v, _, _ in fpheld.arms('rifle', 'rifle_reload', pose) if side == fpheld.LEFT) - load
            gap = fpheld.cell_gap(h['cell'], arm) - fparm.GLOVE * h['shape']['hand']   # at the glove's surface
            self.assertGreater(gap.min(), -0.0005, f)   # nothing of it in the cell
            for i, bones in enumerate(fingers[:3]):   # the fingertips on it, the little finger's curled past its foot
                self.assertLess(gap[bones[2]].min(), 0.0005, (f, i))
            self.assertLess(gap[thumb[2]].min(), 0.0005, f)
            under = arm[np.abs(arm[:, 1]) < 0.03]
            self.assertGreater(under[:, 0].min(), 0.075, f)   # below the well's mouth, so the cell's top seats

    def test_the_arms_are_meshes_in_the_parts_space(self):
        for move in ('blade_idle', 'rifle_reload', 'run'):
            got = fplayers.meshes('body', move, 0)
            self.assertEqual(len(got), 4 if move == 'rifle_reload' else 1)
            for part, v, t, mat in got:
                self.assertEqual(mat, 'skin')
                self.assertEqual(t.max(), len(v) - 1)
                self.assertLess(np.linalg.norm(v.mean(axis=0)), 1.0)


if __name__ == '__main__':
    unittest.main()

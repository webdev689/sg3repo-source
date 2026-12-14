"""The weapons without rendering: where they are worn and which layer shows in each move, the blade's state through
its draw, one shot a pull, the muzzle's place in the index, the aim's sight exactly at the screen's middle, and the
near cut first person's meshes take. Under Blender's Python, the models too: the rifle from its butt plate to its
muzzle, and each sight's aim point on its sight line: python3 -I -m unittest discover -s tools/forge"""
import math
import unittest

import numpy as np

import aim
import folding_blade
import fp_weapons
import fpheld
import fplayers
import fpstage
import layers
import mathx
import materials
import moves
import photon_rifle
import raster
import rifle
import rig
import sights
import strips
import weapon_moves as wm
import weapons
from mathx import Vector

AIMED = 'rifle_aim_{}', 'rifle_aim_shot_{}'


class Worn(unittest.TestCase):
    def test_the_hilt_s_jaw_is_the_outfit_s_clamp_on_each_body(self):
        for body in wm.CLAMP:
            joint, at, way, flat = wm.hip(body)
            jaw = Vector(at) + Vector(way) * wm.CLAMP_AT
            np.testing.assert_allclose(tuple(jaw - rig.rest(joint)), wm.CLAMP[body], atol=2e-4)
            self.assertAlmostEqual(Vector(way).length, 1.0, places=3)
            self.assertAlmostEqual(Vector(way).dot(Vector(flat)), 0.0, places=3)

    def test_the_rifle_leans_about_its_muzzle(self):
        def muzzle(hold):
            return Vector(hold[1]) + Vector(hold[2]) * wm.MUZZLE_RUN
        np.testing.assert_allclose(tuple(muzzle(wm.back())), tuple(muzzle(wm.SLING)), atol=2e-4)
        self.assertGreater(wm.back()[1][1], wm.SLING[1][1])   # the grip off the back


class Shown(unittest.TestCase):
    def test_the_draws_go_from_where_the_weapon_is_worn_to_the_hand(self):
        for move, states in (('blade_draw', ('hip', 'drawn')), ('blade_holster', ('drawn', 'hip')),
                             ('rifle_draw', ('back', 'hand')), ('rifle_holster', ('hand', 'back'))):
            key = move.split('_')[0]
            got = [moves.pose(move, f, 0, 0.0)[1][key] for f in range(moves.MOVES[move].frames)]
            self.assertEqual((got[0], got[-1]), states, move)
        unfold = [moves.pose('blade_draw', f, 0, 0.0)[1]['fold'][0] for f in range(wm.DRAW_FRAMES)]
        self.assertEqual(unfold, sorted(unfold))

    def test_each_sight_is_drawn_where_the_rifle_is(self):
        for name in sights.NAMES:
            for move in moves.MOVES:
                self.assertEqual(layers.draws(f'sight_{name}', move), layers.draws('rifle', move), move)
                self.assertEqual(layers.draws(f'sight_{name}_back', move), layers.draws('rifle_back', move), move)
            self.assertTrue(layers.LAYERS[f'rifle_{name}'].item)
        self.assertTrue(layers.LAYERS['blade'].item)
        self.assertTrue(all(layers.draws('blade_hip', m) for m in moves.MOVES if not layers.draws('blade', m)
                            or m in wm.MOVES))

    def test_each_layer_shows_its_weapon_in_the_moves_it_is_drawn_in(self):
        gear = {m: [moves.pose(m, f, 0, 0.0)[1] for f in range(moves.MOVES[m].frames)] for m in moves.MOVES}
        for layer in weapons.PLACE:
            for move in [m for m in moves.MOVES if layers.draws(layer, m)]:
                self.assertTrue(any(weapons.shows(layer, g) for g in gear[move]), (layer, move))
        for move in ('blade_draw', 'blade_holster'):
            for g in gear[move]:
                self.assertEqual(sum(weapons.shows(n, g) for n in ('blade', 'blade_folded', 'blade_hip')), 1, move)
        for move in ('rifle_draw', 'rifle_holster'):
            for g in gear[move]:
                self.assertEqual(sum(weapons.shows(n, g) for n in ('rifle', 'rifle_back')), 1, move)

    def test_the_element_lies_on_the_edge_alone(self):
        for s in np.linspace(0.0, folding_blade.length() - 0.08, 9):
            blade = folding_blade._section(s, folding_blade._scale_at(s))
            spine, edge = min(x for x, _ in blade), max(x for x, _ in blade)
            for part in ('edge', 'keen'):
                line = folding_blade._edge_section(s, part)
                self.assertGreater(min(x for x, _ in line), (spine + edge) / 2, (s, part))   # the edge's half only
                self.assertLess(max(x for x, _ in line), edge + 0.0025, (s, part))   # no light round the blade
                self.assertLess(max(y for _, y in line), max(y for _, y in blade) + 0.001, (s, part))
            # a pixel wide at game size (62 px a metre), down each flat
            self.assertGreater(edge - min(x for x, _ in folding_blade._edge_section(s, 'edge')), 0.009)


class Shot(unittest.TestCase):
    def test_a_pull_fires_once_in_third_person(self):
        for move in ('rifle_shot', 'rifle_shot_walk'):
            flashes = [f for f in range(moves.MOVES[move].frames) if 'flash' in moves.pose(move, f, 0, 0.0)[1]]
            self.assertEqual(flashes, list(rifle.FIRES), move)
        self.assertEqual(rifle.FIRES, (2,))

    def test_a_pull_fires_once_in_first_person(self):
        flashes = [p['flash'] for p in fpheld.holds()['rifle']['moves']['rifle_shot']]
        self.assertEqual(flashes.count(1.0), 1)

    def test_the_muzzle_in_the_index_is_where_the_flash_leaves(self):
        k, root = 62.0, (100.0, 150.0)
        got = weapons.muzzle_cells('rifle_shot', root, k, 0.0)
        self.assertEqual((len(got), len(got[0])), (len(moves.VIEW_YAW), moves.MOVES['rifle_shot'].frames))
        _, gear = moves.pose('rifle_shot', 2, 0, 0.0)
        at = gear['flash'].translation - mathx.Matrix(gear['right']).to_3x3() @ Vector((0.0, 0.0, 0.06))
        np.testing.assert_allclose(got[0][2], (root[0] + at.x * k, root[1] - at.z * k), atol=0.01)


class Aim(unittest.TestCase):
    hold = fpheld.holds()['rifle']
    rifle_moves = hold['moves']

    def test_each_sight_has_its_aim_moves(self):
        for name in sights.NAMES:
            n = aim.names(name)
            for kind, frames in aim.FRAMES.items():
                self.assertEqual(len(self.hold['moves'][n[kind]]), frames)
            flashes = [p['flash'] for p in self.hold['moves'][n['aim_shot']]]
            self.assertEqual(flashes, [0.0, 1.0, 0.0])

    def test_aimed_the_sight_stands_at_the_screen_s_middle(self):
        for name in sights.NAMES:
            for move in (m.format(name) for m in AIMED):
                self.assertEqual(aim.marks(move)['aim'][0], [fpstage.CX, fpstage.CY], move)
            self.assertNotEqual(aim.marks(f'rifle_aim_in_{name}')['aim'][0], [fpstage.CX, fpstage.CY])

    def test_aimed_the_rifle_points_ahead_its_belly_down(self):
        for name in sights.NAMES:
            p = self.hold['moves'][f'rifle_aim_{name}'][0]
            M, short = fpstage.pose_matrix(p, self.hold['shape'], self.hold['length'])
            self.assertAlmostEqual(short, 0.0)
            np.testing.assert_allclose(M[:3, 2], (0.0, 1.0, 0.0), atol=1e-9)
            np.testing.assert_allclose(M[:3, 0], (0.0, 0.0, -1.0), atol=1e-9)

    def test_the_red_dot_has_its_window_and_the_optic_its_lens(self):
        f = self.hold['shape']['focal']
        dot, optic = aim.marks('rifle_aim_reddot'), aim.marks('rifle_aim_optic')
        depth = sights.SIGHTS['reddot']['relief']
        rx, ry = sights.SIGHTS['reddot']['window']
        np.testing.assert_allclose(dot['window'][0], (160, 100, f * rx / depth, f * ry / depth), atol=0.01)
        lens = f * sights.LENS_R / sights.SIGHTS['optic']['relief']
        np.testing.assert_allclose(optic['lens'][0], (160, 100, lens), atol=0.01)
        self.assertNotIn('lens', dot)
        self.assertNotIn('window', aim.marks('rifle_aim_iron'))
        self.assertNotIn('aim', aim.marks('rifle_ready'))

    def test_every_rifle_move_has_its_muzzle_and_counter(self):
        for move, frames in self.rifle_moves.items():
            self.assertEqual(len(fplayers.marks(move)['muzzle']), len(frames), move)
            self.assertEqual(len(fplayers.marks(move)['counter']), len(frames), move)
        self.assertTrue(all(fplayers.marks('rifle_ready')['counter']))
        self.assertEqual(fplayers.marks('rifle_aim_reddot')['counter'], [None])   # behind the eye, aimed
        self.assertEqual(fplayers.marks('blade_idle'), {})

    def test_a_sight_draws_in_its_own_aim_moves_and_every_other_rifle_move(self):
        for name in sights.NAMES:
            for move in self.rifle_moves:
                own = aim.sight_of(move)
                self.assertEqual(fplayers.draws(f'sight_{name}', move), own in (None, name), move)
                self.assertTrue(fplayers.draws('rifle', move))

    def test_the_aim_is_the_rifle_s_hold_lit_as_the_hip_is(self):
        aimed = [m for m in self.rifle_moves if aim.sight_of(m)]
        self.assertEqual(len(aimed), len(sights.NAMES) * len(aim.FRAMES))
        self.assertEqual({fpheld.hold_of(m) for m in aimed}, {'rifle'})
        self.assertEqual({n for n, h in fpheld.holds().items() if any(map(aim.sight_of, h['moves']))}, {'rifle'})
        self.assertTrue(all(fplayers.draws('body', m) for m in aimed))

    def test_the_weapons_draws_end_where_they_are_held(self):
        h = fpheld.holds()
        self.assertEqual(h['rifle']['moves']['rifle_draw'][-1], h['rifle']['moves']['rifle_ready'][0])
        self.assertEqual(h['rifle']['moves']['rifle_holster'], h['rifle']['moves']['rifle_draw'][::-1])
        draw = h['blade']['moves']['blade_draw']
        self.assertEqual(fp_weapons._base(draw[-1]), h['blade']['moves']['blade_idle'][0])
        self.assertEqual((draw[0]['fold'], draw[-1]['fold']), ([0.0, 0.0], [1.0, 1.0]))


class Hard(unittest.TestCase):
    def test_a_box_keeps_its_faces_flat_and_a_round_its_curve(self):
        box = np.array([(x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)], float)
        quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        t = np.array([(a, b, c) for a, b, c, _ in quads] + [(a, c, d) for a, _, c, d in quads])
        v, split = fp_weapons._hard(box, t)
        self.assertEqual(len(v), 24)   # a corner to each of its three faces
        np.testing.assert_allclose(v[split], box[t])
        n = 24
        tube = np.array([(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n), z) for z in (0, 1)
                         for i in range(n)])
        t = np.array([f for i in range(n) for f in ((i, (i + 1) % n, n + i), ((i + 1) % n, n + (i + 1) % n, n + i))])
        self.assertEqual(len(fp_weapons._hard(tube, t)[0]), 2 * n)   # its sides still shared: round


class Finish(unittest.TestCase):
    def test_a_gun_s_metal_takes_the_steel_its_matte_parts_the_stock_its_lights_and_glass_none(self):
        for name, look in materials.LOOKS.items():
            if name.startswith(('rifle_', 'sight_')) and not look.hole:
                want = (None if look.glow or name in ('rifle_screen', sights.LENS) else 'bore' if name == 'rifle_vent'
                        else 'steel' if look.metal > 0.2 else 'stock')
                self.assertEqual(look.finish, want, name)
                self.assertTrue(look.finish is None or look.finish in materials.FINISH, name)


class Unseen(unittest.TestCase):
    def test_a_held_part_is_shaded_by_the_arms_a_sight_by_the_rifle_too_the_arms_by_what_they_hold(self):
        import fprender
        import meridian
        import patrol
        arms = ['body', patrol.ATTIRE, meridian.ATTIRE]
        self.assertEqual(fprender.unseen('rifle', 'rifle_ready'), arms)
        self.assertEqual(fprender.unseen('sight_iron', 'rifle_aim_iron'), arms + ['rifle'])
        self.assertEqual(fprender.unseen('body', 'rifle_ready'), ['rifle'])   # three sights drawn: the page shows one
        self.assertEqual(fprender.unseen(patrol.ATTIRE, 'rifle_aim_iron'), ['rifle', 'sight_iron'])
        self.assertEqual(fprender.unseen('body', 'blade_idle'), ['blade'])


class Near(unittest.TestCase):
    def test_a_mesh_is_cut_where_it_passes_the_eye(self):
        v = np.array([[0.0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]])
        t = np.array([[0, 1, 2], [1, 3, 2]])
        V, T = fpstage.clip(v, t, 0.5 - v[:, 0], 0.0)   # nearer than the cut past x = 0.5

        def turned(V, T):
            return np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])[:, 2]
        self.assertAlmostEqual(turned(V, T).sum() / 2, 0.5)
        self.assertTrue((turned(V, T) > 0).all())
        self.assertLessEqual(V[np.unique(T)][:, 0].max(), 0.5 + 1e-12)
        same = fpstage.clip(v, t, np.ones(4), 0.0)
        self.assertIs(same[1], t)


class Tone(unittest.TestCase):
    def test_the_lit_blade_s_element_alone_carries_the_element_tone(self):
        ids, tone = materials.ids(), materials.tone_of()
        self.assertEqual(strips.TONES['element'], 3)
        light = {ids[n] for n in folding_blade.ELEMENT}
        self.assertEqual({k for k, t in tone.items() if t == 3}, light)
        hilt = {name: mat for name, _, _, _, mat in folding_blade._hilt_pieces()}
        self.assertEqual({n for n, mat in hilt.items() if mat in folding_blade.ELEMENT}, {'blade.emitter'})
        self.assertEqual({folding_blade.M[k] for k in ('edge', 'keen')} - set(folding_blade.ELEMENT), set())
        self.assertEqual(strips.part_byte(raster.HELD_PART, 3) >> 4, 3)


@unittest.skipUnless(mathx.BLENDER, 'the models are built in Blender')
class Models(unittest.TestCase):
    def test_the_rifle_runs_from_its_butt_plate_to_its_muzzle(self):
        parts = photon_rifle.build()
        z = [(ob.matrix_world @ v.co).z for ob in parts['body'] for v in ob.data.vertices]
        self.assertAlmostEqual(min(z), photon_rifle.BUTT_Y, places=3)
        self.assertAlmostEqual(max(z), photon_rifle.MUZZLE_Y, places=3)

    def test_each_sight_stands_on_the_rail_and_aims_along_its_line(self):
        for name in sights.NAMES:
            obs = sights.build(name)
            v = np.array([tuple(ob.matrix_world @ p.co) for ob in obs if 'clamp' not in ob.name
                          for p in ob.data.vertices])
            self.assertAlmostEqual(v[:, 0].max(), -photon_rifle.RAIL_TOP, places=4)   # its foot on the teeth
            v = np.array([tuple(ob.matrix_world @ p.co) for ob in obs for p in ob.data.vertices])
            self.assertAlmostEqual(v[:, 0].max(), -sights.CLAMP_FOOT if name == 'optic' else -photon_rifle.RAIL_TOP,
                                   places=4)   # the optic's clamp down the teeth's sides
            x, y, z = sights.aim_point(name)
            self.assertTrue(math.isclose(-z, sights.in_frame((x, y, z))[0]))
        dot = [ob for ob in sights.build('iron') if ob.name.startswith('sight.post_dot')]
        xs = [(ob.matrix_world @ p.co).x for ob in dot for p in ob.data.vertices]
        self.assertAlmostEqual((min(xs) + max(xs)) / 2, -sights.SIGHTS['iron']['line'], places=4)   # the post's dot

    def test_first_person_splits_a_plate_at_its_edges_and_leaves_a_turned_body_whole(self):
        import weaponkit as wk
        plate = wk.box('t.plate', (0, 0, 0), (0.01, 0.01, 0.01), 'rifle_receiver')
        turned = wk.ring('t.turned', 0.0, 0.05, 0.01, 0.0, 'rifle_receiver', n=12, smooth=True)
        self.assertEqual(len(fp_weapons._arrays(plate)[0][0]), 24)   # a corner to each of its three faces
        self.assertEqual(len(fp_weapons._arrays(turned)[0][0]), 24)   # its ends shared with its sides: round

    def test_the_hold_s_cell_is_the_rifle_s(self):
        import weaponkit as wk
        cell = fpheld.holds()['rifle']['cell']
        obs = photon_rifle.cell()
        wk.transform(obs, photon_rifle.FRAME)
        boxes = []
        for ob in obs:
            v = np.array([tuple(ob.matrix_world @ p.co) for p in ob.data.vertices]) + aim.grip()
            self.assertLess(fpheld.cell_gap(cell, v).max(), 1e-4, ob.name)   # every corner on or in the hold's cell
            boxes.append(np.concatenate([v.min(axis=0), v.max(axis=0)]))
        for x0, x1, y, z, hy, hz, _ in cell:   # and each of its pieces one of the model's
            self.assertTrue(any(np.allclose(b, [x0, y - hy, z - hz, x1, y + hy, z + hz], atol=1e-4) for b in boxes))

    def test_the_hip_hold_runs_on_into_the_room_below_the_screen(self):
        import fprender
        below = slice(fpstage.OY + fpstage.H, fpstage.RH)
        self.assertGreater(fpstage.RH, below.start)
        index = [fprender.rastered(fprender.placed(layer, 'rifle_ready', 0)[1])[0] for layer in ('rifle', 'body')]
        self.assertTrue(any((k[below] >= 0).any() for k in index))

    def test_the_counter_s_corners_land_on_its_glass(self):
        import fprender
        seen = 0
        for move in [m for m in fplayers.moves() if fplayers.draws('rifle', m)]:
            for f, quad in enumerate(aim.marks(move)['counter']):
                if quad is None:
                    continue
                got = fprender.placed('rifle', move, f)[1]
                index, _, which = fprender.rastered(got)
                glass = np.array([g[4] == photon_rifle.M['screen'] for g in got])
                xy = np.array(quad).reshape(4, 2)
                a = np.roll(xy, 1, axis=0) - xy
                b = np.roll(xy, -1, axis=0) - xy
                a /= np.linalg.norm(a, axis=1)[:, None]
                b /= np.linalg.norm(b, axis=1)[:, None]
                sin = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
                for x, y in xy + (a + b) / sin[:, None]:   # a pixel in from both of the corner's edges
                    x, y = fpstage.OX + x, fpstage.OY + y
                    if 0 <= x < fpstage.RW and 0 <= y < fpstage.RH:
                        k = index[int(y), int(x)]
                        self.assertTrue(k >= 0 and glass[which[k]], (move, f, round(x), round(y)))
                seen += 1
        self.assertGreater(seen, 0)


@unittest.skipUnless(mathx.BLENDER, 'drawing needs Blender')
class Unshown(unittest.TestCase):
    def test_what_shades_a_layer_unseen_changes_its_light_alone(self):
        import os
        import tempfile

        import bpy
        import fprender
        bpy.ops.wm.read_factory_settings(use_empty=True)
        fpstage.setup(1, 2)
        changed = False
        with tempfile.TemporaryDirectory() as tmp:
            eye = fprender.Eye(os.path.join(tmp, 'frame.png'))
            eye.use('rifle')
            for layer in ('body', 'rifle'):
                lit, alone = (eye.frame(layer, 'rifle_ready', 0, shaded) for shaded in (True, False))
                self.assertEqual((lit[0].shape, lit[2:4]), (alone[0].shape, alone[2:4]), layer)   # its box
                np.testing.assert_array_equal(lit[0][..., 3], alone[0][..., 3], layer)
                np.testing.assert_array_equal(lit[1], alone[1], layer)
                np.testing.assert_array_equal(lit[4], alone[4], layer)
                changed |= bool((lit[0] != alone[0]).any())
        self.assertTrue(changed)   # a shadow cast or a reflection seen


if __name__ == '__main__':
    unittest.main()

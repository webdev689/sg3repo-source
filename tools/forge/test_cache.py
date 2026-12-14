"""The render cache's keys under Blender's Python (madeof.py), on stand-ins of a few boxes so nothing waits on the body:
a change to what a hand holds keys again only the strips and the item that show it, a change to one move's pose only
that move's strips, a change to the stage, its light, the grade or the drawing version every one; what is laid afresh
each frame again with any joint and with the code that lays it; the same for first person; and a run with nothing
changed draws nothing, its code changed or not.
python -I -m unittest discover -s tools/forge -p test_cache.py"""
import argparse
import contextlib
import io
import os
import tempfile
import unittest
from unittest import mock

import numpy as np

import cache
import mathx

SKIN, HELD, HUNG, LAID = 'stand_in_skin', 'stand_in_held', 'stand_in_hung', 'stand_in_laid'
SIZE = [0.03]   # the held box's half side: its shape
LAID_BY = [__file__]   # the code that lays the laid box afresh each frame, as hair that hangs is
MOVES = {SKIN: ('idle', 'walk', 'rifle_ready'), HELD: ('rifle_ready', 'rifle_walk'), HUNG: ('idle', 'walk'),
         LAID: ('idle', 'walk')}
FP_HELD, FP_OTHER = 'stand_in_fp_held', 'stand_in_fp_other'
FP_MOVES = ('blade_idle', 'blade_over')
FACES = [(0, 3, 2, 1), (4, 5, 6, 7)] + [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)]


def _corners(half, at=(0.0, 0.0, 0.0)):
    return [(at[0] + x * half, at[1] + y * half, at[2] + z * half)
            for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def _box(name, half, at=(0.0, 0.0, 0.0)):
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata(_corners(half, at), [], FACES)
    return me


def _stand_in(body):
    """A figure of a box on the right forearm, skinned to it and the hand: the mannequin's own, but for its build."""
    import mannequin
    import materials
    from body import Skinned
    from rig import rest

    class StandIn(mannequin.Figure):
        def __init__(self, body):
            self.body, self.M = body, {'skin': materials.principled('skin')}
            weights = np.tile([0.5, 0.5], (8, 1))
            me = _box(SKIN, 0.04, rest('farm_R'))
            self.skins = [Skinned(SKIN, me, self.M['skin'], ['farm_R', 'hand_R'], weights)]
            self.parts, self.hands, self.covers, self.placing, self.is_shaped = [], {}, [], [], False
            self.remade = {}
            self.held = {'right': [], 'left': [], 'flash': []}
    return StandIn(body)


def _rigid(figure, name, half):
    import bpy
    me = _box(name, half)
    me.materials.append(figure.M['skin'])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _held(figure):
    ob = _rigid(figure, HELD, SIZE[0])
    figure.hold('right', [ob])
    return [ob]


def _hung(figure):
    ob = _rigid(figure, HUNG, 0.05)
    figure.hang(ob, 'chest')
    return [ob]


def _laid(figure):
    ob = _rigid(figure, LAID, 0.02)
    figure.remade[ob] = (tuple(LAID_BY), None)
    return [ob]


def _fp_box(half):
    """A first-person held box in its part's space: [(vertices, triangles, material)]."""
    tris = [(q[0], q[i], q[i + 1]) for q in FACES for i in (1, 2)]
    return [(np.array(_corners(half)), np.array(tris), 'skin')]


@contextlib.contextmanager
def stand_in():
    """The stand-in figure's three layers registered, the held and the hung ones also as items, and first person's
    two held boxes; taken away again."""
    import fplayers
    import layers
    layers.add_figure('stand_in', _stand_in)
    for name, make in ((SKIN, lambda f: [f.skin.ob]), (HELD, _held), (HUNG, _hung), (LAID, _laid)):
        layers.add(name, make, figure='stand_in', moves=MOVES[name], item=name in (HELD, HUNG))
    fplayers.hold(FP_HELD, ('blade',), lambda hold, move, frame, pose: _fp_box(SIZE[0]), FP_MOVES)
    fplayers.hold(FP_OTHER, ('blade',), lambda hold, move, frame, pose: _fp_box(0.03), FP_MOVES)
    try:
        yield
    finally:
        for name in MOVES:
            del layers.LAYERS[name]
        del layers.FIGURES['stand_in'], fplayers.LAYERS[FP_HELD], fplayers.LAYERS[FP_OTHER]


def keys():
    """Every stand-in strip's and item's key, built afresh."""
    import madeof
    made = madeof.Figure('unisex', tuple(MOVES), 64)
    got = {(layer, move): made.strip(layer, move) for layer, moves in MOVES.items() for move in moves}
    return {**got, **{(layer, 'item'): made.item(layer) for layer in (HELD, HUNG)}}


def fp_keys():
    """Every first-person stand-in strip's key."""
    import madeof
    eye = madeof.Eye(64)
    return {(layer, move): eye.strip(layer, move) for layer in (FP_HELD, FP_OTHER) for move in FP_MOVES}


def moved(before, after):
    return {k for k in before if before[k] != after[k]}


@contextlib.contextmanager
def regraded(k):
    """The grade's file `k` (0 its code, 1 the palette) a byte longer while the block runs."""
    import madeof
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, os.path.basename(madeof.GRADE[k]))
        with open(madeof.GRADE[k], 'rb') as f, open(path, 'wb') as out:
            out.write(f.read() + b'\n')
        with mock.patch.object(madeof, 'GRADE', tuple(path if i == k else g for i, g in enumerate(madeof.GRADE))):
            yield


def everywhere():
    """The changes every picture is drawn under, by name: the grade's code, the palette and the drawing version."""
    version = {**cache.version()}
    version['draw'] += 1
    raised = mock.patch.object(cache, 'version', lambda: version)
    return {'grade': regraded(0), 'palette': regraded(1), 'version': raised}


@unittest.skipUnless(mathx.BLENDER, 'a key reads what Blender builds')
class Keys(unittest.TestCase):
    def setUp(self):
        self.enterContext(stand_in())
        self.before = keys()

    def test_the_same_build_keys_the_same(self):
        self.assertEqual(keys(), self.before)

    def test_a_change_to_the_held_things_shape_keys_again_only_the_strips_and_the_item_that_show_it(self):
        SIZE[0] += 0.001
        try:
            after = keys()
        finally:
            SIZE[0] -= 0.001
        self.assertEqual(moved(self.before, after), {(HELD, m) for m in MOVES[HELD] + ('item',)})

    def test_a_change_to_one_moves_pose_keys_again_only_that_move(self):
        import moves
        walk = moves.MOVES['walk']

        def raised(frame, view, yaw):
            pose, gear = walk.play(frame, view, yaw)
            if frame == 1:
                pose.root_loc.z += 0.01
            return pose, gear
        with mock.patch.dict(moves.MOVES, {'walk': walk._replace(play=raised)}):
            after = keys()
        self.assertEqual(moved(self.before, after), {(SKIN, 'walk'), (HUNG, 'walk'), (LAID, 'walk')})

    def test_what_is_laid_afresh_each_frame_keys_again_with_any_joint_and_with_the_code_that_lays_it(self):
        import moves
        walk = moves.MOVES['walk']

        def nodded(frame, view, yaw):
            pose, gear = walk.play(frame, view, yaw)
            x, y, z = pose.rot.get('head', (0, 0, 0))
            pose.rot['head'] = (x + 5.0, y, z)   # no skin, part or held thing of the stand-in rides the head
            return pose, gear
        with mock.patch.dict(moves.MOVES, {'walk': walk._replace(play=nodded)}):
            self.assertEqual(moved(self.before, keys()), {(LAID, 'walk')})
        with tempfile.TemporaryDirectory() as d:
            changed = os.path.join(d, 'lays.py')
            with open(changed, 'w') as f:
                f.write('# laid otherwise\n')
            LAID_BY[0] = changed
            try:
                after = keys()
            finally:
                LAID_BY[0] = __file__
        self.assertEqual(moved(self.before, after), {(LAID, m) for m in MOVES[LAID]})

    def test_a_change_to_the_stage_its_light_the_grade_or_the_drawing_version_keys_every_picture_again(self):
        import stage
        light = {**stage.LIGHT, 'key': stage.LIGHT['key'][:3] + [stage.LIGHT['key'][3] * 1.1]}
        changes = {'light': mock.patch.object(stage, 'LIGHT', light),
                   'stage': mock.patch.object(stage, 'WORLD_COLOUR', (0.08, 0.07, 0.08, 1)), **everywhere()}
        for name, change in changes.items():
            with self.subTest(name), change:
                self.assertEqual(moved(self.before, keys()), set(self.before))


@unittest.skipUnless(mathx.BLENDER, 'a key reads the materials Blender makes')
class FirstPersonKeys(unittest.TestCase):
    def setUp(self):
        self.enterContext(stand_in())
        self.before = fp_keys()

    def test_a_change_to_the_held_things_shape_keys_again_only_its_strips(self):
        SIZE[0] += 0.001
        try:
            after = fp_keys()
        finally:
            SIZE[0] -= 0.001
        self.assertEqual(moved(self.before, after), {(FP_HELD, m) for m in FP_MOVES})

    def test_a_change_to_one_moves_pose_keys_again_only_that_move(self):
        import fpheld
        pose = fpheld.holds()['blade']['moves']['blade_over'][2]
        with mock.patch.dict(pose, {'base': [pose['base'][0] + 4.0, pose['base'][1]]}):
            after = fp_keys()
        self.assertEqual(moved(self.before, after), {(n, 'blade_over') for n in (FP_HELD, FP_OTHER)})

    def test_a_change_to_the_holds_light_the_stage_the_grade_or_the_drawing_version_keys_every_strip_again(self):
        import fpheld
        import fpstage
        h = fpheld.holds()['blade']
        changes = {'light': mock.patch.dict(h, {'light': {**h['light'], 'world': h['light']['world'] * 1.1}}),
                   'stage': mock.patch.object(fpstage, 'ROOM', fpstage.ROOM[:3] + (fpstage.ROOM[3] + 1,)),
                   **everywhere()}
        for name, change in changes.items():
            with self.subTest(name), change:
                self.assertEqual(moved(self.before, fp_keys()), set(self.before))


def _args(out, **kw):
    return argparse.Namespace(**{'body': 'unisex', 'moves': '', 'layers': '', 'all': False, 'fp': False, 'items': False,
                                 'out': out, 'samples': 1, 'threads': 1, 'force': False,
                                 'frame': os.path.join(out, 'frame.png'), **kw})


@unittest.skipUnless(mathx.BLENDER, 'drawing needs Blender')
class Run(unittest.TestCase):
    def test_a_run_with_nothing_changed_draws_nothing(self):
        import render
        with stand_in(), tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(io.StringIO()):
            args = _args(out, moves='idle', layers=f'{SKIN},{HUNG}')
            self.assertEqual(render.draw_bodies(args), 2 * 8)   # a frame in each of eight views, of each layer
            with mock.patch('madeof.Figure._build', side_effect=AssertionError('built under the same code')):
                self.assertEqual(render.draw_bodies(args), 0)
            with mock.patch.object(cache, 'code_key', lambda files=None: 'other code'):
                self.assertEqual(render.draw_bodies(args), 0)   # the code moved: every key asked, none changed

    def test_a_first_person_run_with_nothing_changed_draws_nothing(self):
        import fprender
        with stand_in(), tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(io.StringIO()):
            args = _args(out, moves='blade_idle', layers=FP_HELD, fp=True)
            self.assertEqual(fprender.run(args), 1)
            with mock.patch('madeof.Eye.strip', side_effect=AssertionError('keyed under the same code')):
                self.assertEqual(fprender.run(args), 0)
            with mock.patch.object(cache, 'code_key', lambda files=None: 'other code'):
                self.assertEqual(fprender.run(args), 0)


if __name__ == '__main__':
    unittest.main()

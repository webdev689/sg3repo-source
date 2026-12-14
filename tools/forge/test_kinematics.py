"""The rig, its plain-Python maths and the moves, without Blender: python3 -I -m unittest discover -s tools/forge"""
import math
import unittest

import mathx
import moves
import posing
import rig
from mathx import Euler, Matrix, Quaternion, Vector

TOL = 2e-3   # Blender's own maths is single precision: a pose differs from this module's by about 5e-4
# a few joints of a few frames, as the moves give them (hand_R, head, the held frame)
GOLDEN = {
    ('idle', 0, 0): ((-0.3406, -0.0143, 0.928), (0.0015, -0.0712, 1.5705), None),
    ('walk', 2, 1): ((-0.1895, 0.3266, 0.9139), (-0.087, -0.0982, 1.4984), None),
    ('run', 1, 2): ((-0.1808, 0.3719, 0.9964), (-0.4417, 0.0497, 1.2702), (-0.2248, 0.3882, 0.9379)),
    ('jump', 1, 3): ((0.3348, 0.5634, 1.1446), (-0.1426, 0.1066, 1.4642), (0.3661, 0.5556, 1.0769)),
    ('mantle', 2, 0): ((-0.4942, -0.2344, 1.071), (0.1607, -0.5212, 0.898), None),
    ('roll', 3, 4): ((0.3349, -0.0799, 0.4806), (0.0742, -0.2675, 0.2303), None),
    ('death', 5, 2): ((1.3535, 0.861, 0.1112), (1.0918, 0.2615, 0.2744), (1.3781, 0.8925, 0.03)),
    ('blade_walk', 3, 1): ((-0.3494, 0.1229, 0.9368), (-0.087, -0.0982, 1.5396), (-0.3606, 0.1344, 0.8635)),
    ('blade_over', 4, 0): ((-0.0616, -0.9235, 1.0434), (0.1228, -0.2412, 1.1944), (-0.0199, -0.9789, 1.0149)),
    ('blade_thrust_walk', 6, 2): ((-0.4378, 0.1785, 1.2432), (-0.3122, 0.0709, 1.3889), (-0.4586, 0.1695, 1.1718)),
    ('blade_attack', 3, 1): ((-0.2928, -0.2058, 1.4469), (0.0625, 0.1883, 1.4986), (-0.2501, -0.2701, 1.4469)),
    ('rifle_shot', 2, 0): ((-0.19, -0.2453, 1.3842), (-0.0811, -0.1219, 1.5135), (-0.1842, -0.3183, 1.368)),
    ('rifle_reload', 5, 3): ((-0.0283, 0.2888, 1.064), (-0.0875, 0.1279, 1.536), (-0.099, 0.2828, 1.0882)),
    ('rifle_run', 1, 4): ((0.1665, 0.2914, 0.9031), (0.0442, 0.4303, 1.2853), (0.128, 0.3532, 0.9211)),
}
# the plan's moves the forge itself draws; the draws and holsters come with the weapons
PLANNED = ('idle', 'walk', 'run', 'crouch', 'crouch_walk', 'jump', 'fall', 'land', 'mantle', 'vault', 'roll', 'hurt',
           'death', 'dead', 'blade_idle', 'blade_walk', 'blade_run', 'blade_over', 'blade_side', 'blade_thrust',
           'blade_attack', 'rifle_ready', 'rifle_walk', 'rifle_run', 'rifle_shot', 'rifle_reload')


def close(a, b, tol=TOL):
    return all(abs(x - y) <= tol for x, y in zip(a, b))


@unittest.skipIf(mathx.BLENDER, "the plain-Python twin is tried where Blender's own is not")
class Maths(unittest.TestCase):
    def test_plain_python_when_no_blender(self):
        self.assertFalse(mathx.BLENDER)

    def test_euler_matrix_is_z_y_x(self):
        e = Euler((math.radians(30), math.radians(-20), math.radians(50)), 'XYZ')
        m = Matrix.Rotation(math.radians(50), 3, 'Z') @ Matrix.Rotation(math.radians(-20), 3, 'Y') \
            @ Matrix.Rotation(math.radians(30), 3, 'X')
        for i in range(3):
            self.assertTrue(close(e.to_matrix()[i], m[i], 1e-12))

    def test_quaternion_and_matrix_agree(self):
        q = Quaternion(Vector((1, 2, 3)).normalized(), 0.7)
        v = Vector((0.3, -0.2, 0.9))
        self.assertTrue(close(q @ v, q.to_matrix() @ v, 1e-12))
        self.assertTrue(close(q.to_matrix().to_quaternion() @ v, q @ v, 1e-12))

    def test_inverse(self):
        m = Matrix.Translation((1, 2, 3)) @ Matrix.Rotation(0.4, 4, 'Y')
        p = Vector((0.5, -1.0, 2.0))
        self.assertTrue(close(m.inverted() @ (m @ p), p, 1e-12))

    def test_slerp_halfway(self):
        a, b = Quaternion(), Quaternion((0, 0, 1), math.pi / 2)
        mid = a.slerp(b, 0.5) @ Vector((1, 0, 0))
        self.assertTrue(close(mid, (math.sqrt(0.5), math.sqrt(0.5), 0), 1e-9))


class Rig(unittest.TestCase):
    def test_rest_pose_puts_joints_at_rest(self):
        W = rig.Pose().world()
        for j in rig.JOINTS:
            self.assertTrue(close(W[j].translation, rig.rest(j), 1e-9), j)

    def test_long_arms(self):
        self.assertAlmostEqual(rig.ARM_LEN, 1.14)
        self.assertAlmostEqual(rig.SHOULDER_Z, 1.45)

    def test_arm_solve_reaches_its_target(self):
        for side, x in (('L', 1), ('R', -1)):
            p = rig.Pose()
            target = rig.Pose().world()[f'uarm_{side}'].translation + Vector((0.2 * x, -0.25, -0.2))
            rig.solve_arm(p, side, target, Vector((x, 0.3, -0.5)))
            self.assertTrue(close(p.world()[f'hand_{side}'].translation, target, 1e-6), side)


class Moves(unittest.TestCase):
    def test_every_planned_move_is_registered(self):
        for name in PLANNED:
            self.assertIn(name, moves.MOVES)

    def test_golden_frames(self):
        for (name, frame, view), (hand, head, held) in GOLDEN.items():
            p, gear = moves.pose(name, frame, view, moves.VIEW_YAW[view])
            W = p.world()
            self.assertTrue(close(W['hand_R'].translation, hand), (name, frame, view, 'hand'))
            self.assertTrue(close(W['head'].translation, head), (name, frame, view, 'head'))
            r = gear.get('right')
            self.assertEqual(r is None, held is None, name)
            if held:
                self.assertTrue(close((r[0][3], r[1][3], r[2][3]), held), (name, frame, view, 'held'))

    def test_empty_handed_stand_and_walk_are_the_carry_s_pose_but_the_free_right_arm(self):
        right = {'clav_R'}
        for j in rig.ORDER:   # the right arm: its collarbone and all below it
            if rig.JOINTS[j][0] in right:
                right.add(j)
        for empty, carried, frames in (('idle', 'blade_idle', 1), ('walk', 'blade_walk', 4)):
            for frame in range(frames):
                for view in range(len(moves.VIEW_YAW)):
                    a, gear = moves.pose(empty, frame, view, moves.VIEW_YAW[view])
                    b, _ = moves.pose(carried, frame, view, moves.VIEW_YAW[view])
                    A, B = a.world(), b.world()
                    self.assertTrue(all(close(A[j].translation, B[j].translation) for j in A if j not in right),
                                    (empty, frame, view))
                    self.assertEqual(gear, {'fist': {'L': False, 'R': False},
                                            'key': (empty, frame, view, moves.VIEW_YAW[view])}, empty)

    def test_the_stand_is_one_pose_turned_to_every_view(self):
        def body(view):
            p, _ = moves.pose('idle', 0, view, moves.VIEW_YAW[view])
            R = posing.root_matrix(p).inverted()
            return {j: R @ M.translation for j, M in p.world().items()}
        front = body(0)
        for view in range(1, len(moves.VIEW_YAW)):
            self.assertTrue(all(close(at, front[j]) for j, at in body(view).items()), view)

    def test_standing_moves_touch_the_ground(self):
        for name in ('idle', 'walk', 'blade_idle', 'blade_walk', 'rifle_ready', 'rifle_walk', 'crouch'):
            for frame in range(moves.MOVES[name].frames):
                p, _ = moves.pose(name, frame, 0, 0.0)
                self.assertAlmostEqual(posing.lowest(p, arms=False), 0.0, delta=0.01, msg=(name, frame))

    def test_every_frame_poses_with_its_gear(self):
        for name, mv in moves.MOVES.items():
            for frame in range(mv.frames):
                p, gear = moves.pose(name, frame, 2, moves.VIEW_YAW[2])
                self.assertEqual(set(gear['fist']), {'L', 'R'}, name)
                for key in ('right', 'left', 'flash'):
                    if gear.get(key) is not None:
                        self.assertEqual(len(gear[key][0]), 4, (name, key))

    def test_a_view_turns_the_body(self):
        a, _ = moves.pose('walk', 0, 0, 0.0)
        b, _ = moves.pose('walk', 0, 2, -90.0)
        self.assertAlmostEqual(b.yaw - a.yaw, -90.0, delta=1e-9)


if __name__ == '__main__':
    unittest.main()

"""The hair's shapes that need no Blender: the cap a style covers and what hangs clears."""
import importlib.util
import math
import unittest

import numpy as np

import hair
import hairhang


def head(n=4000, seed=1):
    """Points over a ball round the cranium, its upper half's."""
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(n, 3))
    d[:, 2] = np.abs(d[:, 2])
    return np.array(hair.CRANIUM) + 0.1 * d / np.linalg.norm(d, axis=1, keepdims=True)


class Cap(unittest.TestCase):
    def test_a_style_shaved_on_one_side_is_twinned_shaved_on_the_other(self):
        p = head()
        mirror = p * np.array([-1.0, 1.0, 1.0])
        on, push = hair.cap_of(p, 'sidebraid')
        twin, twin_push = hair.cap_of(mirror, 'sidebraid', twin=True)
        np.testing.assert_array_equal(on, twin)
        np.testing.assert_allclose(push, twin_push)
        self.assertFalse(np.array_equal(on, hair.cap_of(mirror, 'sidebraid')[0]), 'the shave is on one side')

    def test_a_crest_covers_its_strip_alone_and_stands_highest_down_its_middle(self):
        p = head()
        on, push = hair.cap_of(p, 'crest')
        half = hair.STYLE['crest']['shave'][1]
        self.assertTrue(on.any())
        self.assertTrue((np.abs(p[on, 0]) < half).all())
        top = on & (p[:, 2] > 1.75)
        middle, edge = top & (np.abs(p[:, 0]) < 0.006), top & (np.abs(p[:, 0]) > 0.03)
        self.assertGreater(push[middle].mean(), push[edge].mean())

    def test_every_hanging_style_hangs_something(self):
        for style in hair.HANGING:
            self.assertTrue({'fall', 'tails'} & set(hair.STYLE[style]), style)


class Hang(unittest.TestCase):
    @unittest.skipUnless(importlib.util.find_spec('scipy'), 'the hull needs scipy')
    def test_the_hull_is_left_where_a_ray_crosses_its_edge_and_never_from_outside(self):
        square = np.array([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]])
        ways = np.array([0.0, math.pi / 2, math.pi / 4])
        np.testing.assert_allclose(hairhang.hull_reach(square, np.zeros(2), ways), [0.5, 0.5, math.sqrt(0.5)])
        np.testing.assert_allclose(hairhang.hull_reach(square, np.array([2.0, 0.0]), np.array([0.0])), [0.0])
        self.assertEqual(hairhang.hull_reach(square[:2], np.zeros(2), ways).tolist(), [0.0, 0.0, 0.0])


if __name__ == '__main__':
    unittest.main()

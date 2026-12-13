"""The hand check under Blender's Python (handaudit.py): in every frame first person draws a weapon in, no hand passes
into a weapon and none lies off a contact its hold declares, and every such frame is measured; and the render refuses
to draw a hold whose hand is planted in its weapon. Slow (minutes):
python -I -m unittest discover -s tools/forge -p test_hands.py"""
import os
import tempfile
import unittest

import numpy as np

import mathx


@unittest.skipUnless(mathx.BLENDER, 'the weapons are measured as Blender meshes')
class Hands(unittest.TestCase):
    def test_first_person_hands_pass_in_every_frame_it_draws_a_weapon_in(self):
        import handaudit
        found, seen = handaudit.fp_audit()
        self.assertEqual(handaudit.report(found), ['0 findings'])
        self.assertEqual(handaudit.fp_drawn() - seen, set(), 'frames drawn but not measured')

    def test_the_render_refuses_a_hold_whose_hand_is_planted_in_its_weapon(self):
        import fpheld
        import render
        joints, Rot, at = fpheld._pistol(fpheld.holds()['rifle']['shape'])
        fpheld._GRIPS['pistol'] = (joints, Rot, at + np.array([-0.01, 0.0, 0.0]))   # a centimetre into the grip
        try:
            with tempfile.TemporaryDirectory() as out:
                with self.assertRaises(SystemExit):
                    render.main(['--fp', '--out', out])
                self.assertEqual(os.listdir(out), ['hands.json'])
        finally:
            fpheld._GRIPS.pop('pistol')


if __name__ == '__main__':
    unittest.main()

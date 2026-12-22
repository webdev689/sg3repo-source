"""Tests of derive_opening.py on lines shaped as the opening kit's title source."""

import unittest

if __package__:
    from . import derive_opening
else:
    import derive_opening

TITLE = """ words(p,"PRESS TO START",193,y+1,1,3,C(0x070811),op);
 words(p,"PRESS TO START",192,y,1,3,C(0xfff5d7),op*pulse);
  int x=192+s*(66+ir(1.2f*cosf((t-72)*tau/2.4f)));
"""


class DeriveOpeningTests(unittest.TestCase):
    def test_the_prompt_loses_a_word_and_its_marks_close_in(self):
        out = derive_opening.reworded(TITLE)
        self.assertEqual(out.count('"PRESS START"'), 2)
        self.assertNotIn("PRESS TO START", out)
        self.assertIn("s*(54+", out)

    def test_another_title_is_refused(self):
        with self.assertRaisesRegex(ValueError, "does not hold"):
            derive_opening.reworded(TITLE.replace("PRESS TO START", "PRESS ANY KEY"))


if __name__ == "__main__":
    unittest.main()

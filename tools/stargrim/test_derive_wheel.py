"""The wheel is still the live mesh. Its 49 hand silhouettes meet it in the cabin's own projection."""
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import derive_wheel as wheel


class WheelTests(unittest.TestCase):
    def test_every_grip_is_drawn_and_matches_the_shared_palette(self):
        art = wheel.sheets(wheel.SHEETS)
        self.assertEqual(set(art), {"skin", "steel"})
        tones = json.loads((HERE / "hand_cels.json").read_text(encoding="utf-8"))["tones"][2].split()
        self.assertEqual([rgb[:3].hex() for rgb in art["skin"][2][1:]], tones)
        for name, (width, height, colours, pixels) in art.items():
            self.assertEqual((width, height), (7*192, 7*144))
            self.assertEqual(len(pixels), width*height)
            self.assertLess(max(pixels), len(colours))
            self.assertEqual(colours[0][-1], 0)
            strips = set()
            for i in range(49):
                start = 144*width*(i//7) + 192*(i%7)
                strip = b"".join(pixels[offset:offset+192]
                                 for offset in range(start, start+144*width, width))
                self.assertGreater(len(strip)-strip.count(0), 100, (name, i))
                self.assertFalse(any(strip[:40*192]), (name, i))
                strips.add(strip)
            self.assertEqual(len(strips), 49)


if __name__ == "__main__":
    unittest.main()

"""The throws' pictures are whole, change when the rules need them to, and never show an arm cut off."""

from pathlib import Path
import re
import unittest

try:
    from . import derive_throws as throws
except ImportError:
    import derive_throws as throws

RULES = Path(__file__).resolve().parents[2] / "crates/mission/src"
# From the crosshair: the foot of a square screen, the tallest the game takes, and the side of one twice as wide as
# 16:9.
FOOT, SIDE = 96, 192


def moment(file, name):
    """A time of the rules, in milliseconds."""
    return round(1000 * float(re.search(rf"const {name}: f64 = ([.\d]+);", (RULES / file).read_text(encoding="utf-8"))[1]))


class ThrowTests(unittest.TestCase):
    def setUp(self):
        self.table = throws.table()
        self.sheets = throws.sheets(throws.SHEETS)
        self.hands = [(throw, hand, self.table[throw][hand]) for throw in ("frag", "beacon") for hand in ("skin", "steel")]

    def drawn(self, hand, piece):
        """Which texels of a piece are drawn, a row at a time."""
        wide, _, colours, pixels = self.sheets[hand]
        _, _, w, h, u, v = piece
        return [[colours[c][3] > 0 for c in pixels[(v + row) * wide + u:][:w]] for row in range(h)]

    def test_each_picture_is_on_its_sheet_and_they_come_in_order(self):
        for throw, hand, cels in self.hands:
            wide, high, _, pixels = self.sheets[hand]
            self.assertEqual(len(pixels), wide * high)
            starts = [start for start, *_ in cels]
            self.assertEqual(starts, sorted(set(starts)), (throw, hand))
            self.assertEqual(cels[-1][1:], [], "it ends with nothing in view")
            for _, *pieces in cels:
                for _, _, w, h, u, v in pieces:
                    self.assertTrue(u + w <= wide and v + h <= high)

    def test_the_hand_opens_as_the_rules_let_go_and_the_raised_beacon_is_a_picture_of_its_own(self):
        moments = {"frag": [moment("tables.rs", "FRAG_RELEASE_AT")],
                   "beacon": [moment("support.rs", "HELD_UP"), moment("support.rs", "RELEASE_AT")]}
        for throw, _, cels in self.hands:
            self.assertLessEqual(set(moments[throw]), {start for start, *_ in cels})

    def test_every_arm_runs_off_the_foot_of_every_screen(self):
        for throw, hand, cels in self.hands:
            for start, *pieces in cels:
                for piece in pieces:
                    x, y, w, h, *_ = piece
                    rows = self.drawn(hand, piece)
                    self.assertEqual(y + h, FOOT, (throw, hand, start))
                    self.assertTrue(any(rows[-1]), (throw, hand, start))
                    for side, column in ((x, 0), (x + w, -1)):
                        self.assertTrue(abs(side) < SIDE or not any(row[column] for row in rows[:-FOOT // 2]),
                                        (throw, hand, start))

    def test_what_is_thrown_leaves_the_hand_as_the_rules_let_go(self):
        # The amber of the frag's band and the beacon's tabs, which no hand has.
        amber = {"frag": "f5b34a", "beacon": "bd6a18"}
        for throw, hand, cels in self.hands:
            wide, _, colours, pixels = self.sheets[hand]
            band = [c[:3].hex() for c in colours].index(amber[throw])
            gone = moment("tables.rs", "FRAG_RELEASE_AT") if throw == "frag" else moment("support.rs", "RELEASE_AT")
            holds = [start for start, *pieces in cels
                     if any(band in pixels[(v + row) * wide + u:][:w] for _, _, w, h, u, v in pieces for row in range(h))]
            self.assertTrue(holds and max(holds) < gone, (throw, hand, holds))

    def test_a_change_of_skin_leaves_the_grenade_and_the_beacon_alone(self):
        self.assertEqual(len(self.table["tones"]), 6)
        ramp = [bytes.fromhex(c) for c in self.table["tones"][2].split()]
        self.assertEqual(len(set(ramp)), 16)
        drawn = {c[:3] for c in self.sheets["steel"][2]}
        self.assertFalse(drawn & set(ramp), "what the steel hand holds has a colour of skin")


if __name__ == "__main__":
    unittest.main()

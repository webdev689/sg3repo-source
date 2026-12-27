"""The free hands' pictures are whole, change when the rules need them to, and never show an arm cut off."""

from pathlib import Path
import re
import unittest

try:
    from . import derive_hands as hands
except ImportError:
    import derive_hands as hands

RULES = Path(__file__).resolve().parents[2] / "crates/mission/src"
# From the crosshair: the foot of a square screen, the tallest the game takes, and the side of one twice as wide as
# 16:9, past which nothing is drawn.
FOOT, SIDE = 96, 192


def moment(file, name):
    """A time of the rules, in milliseconds."""
    return round(1000 * float(re.search(rf"const {name}: f64 = ([.\d]+);", (RULES / file).read_text(encoding="utf-8"))[1]))


THROWS = "frag", "beacon"
ACTS = *THROWS, "climb", "mantle", "arm", "tap"


class HandTests(unittest.TestCase):
    def setUp(self):
        self.table = hands.table()
        self.sheets = hands.sheets(hands.SHEETS)

    def cels(self, acts):
        return [(act, hand, self.table[act][hand]) for act in acts for hand in ("skin", "steel")]

    def drawn(self, hand, piece):
        """Which texels of a piece are drawn, a row at a time."""
        wide, _, colours, pixels = self.sheets[hand]
        _, _, w, h, u, v = piece
        return [[colours[c][3] > 0 for c in pixels[(v + row) * wide + u:][:w]] for row in range(h)]

    def test_each_picture_is_on_its_sheet_and_they_come_in_order(self):
        for act, hand, cels in self.cels(ACTS):
            wide, high, _, pixels = self.sheets[hand]
            self.assertEqual(len(pixels), wide * high)
            starts = [start for start, *_ in cels]
            self.assertEqual(starts, sorted(set(starts)), (act, hand))
            self.assertEqual(bool(cels[-1][1:]), act == "arm", "only the watch arm stays in view")
            for _, *pieces in cels:
                for _, _, w, h, u, v in pieces:
                    self.assertTrue(u + w <= wide and v + h <= high)

    def test_the_hand_opens_as_the_rules_let_go_and_the_beacon_is_held_as_high_as_it_goes(self):
        opens = {"frag": moment("tables.rs", "FRAG_RELEASE_AT"), "beacon": moment("support.rs", "RELEASE_AT")}
        for throw, hand, cels in self.cels(THROWS):
            self.assertIn(opens[throw], [start for start, *_ in cels])
            if throw == "beacon":
                before = [cel for cel in cels if cel[0] <= moment("support.rs", "HELD_UP")]
                held, pressed = before[-1], cels[len(before)]
                self.assertAlmostEqual(held[1][1], pressed[1][1], delta=1, msg=(throw, hand))

    def test_every_arm_runs_off_the_foot_or_the_side_of_every_screen(self):
        for act, hand, cels in self.cels(ACTS):
            for start, *pieces in cels:
                for piece in pieces:
                    x, y, w, h, *_ = piece
                    rows = self.drawn(hand, piece)
                    off = [y + h == FOOT and any(rows[-1]), x == -SIDE and any(row[0] for row in rows),
                           x + w == SIDE and any(row[-1] for row in rows)]
                    self.assertTrue(any(off), (act, hand, start))

    def test_the_view_is_thrown_with_each_picture_and_is_level_before_and_after(self):
        for throw, _, cels in self.cels(THROWS):
            lean = self.table[throw]["lean"]
            self.assertEqual(len(lean), len(cels))
            self.assertEqual((set(lean[0]), set(lean[-1])), ({0}, {0}))
            self.assertTrue(any(roll for roll, *_ in lean))

    def test_each_climb_says_where_the_edge_was_and_each_arm_where_the_glass_is(self):
        for act, key in (("climb", "sill"), ("mantle", "sill"), ("arm", "glass")):
            for _, _, cels in self.cels([act]):
                self.assertEqual(len(self.table[act][key]), len(cels))

    def test_what_is_thrown_leaves_the_hand_as_the_rules_let_go(self):
        # The amber of the frag's band and the beacon's tabs, which no hand has.
        amber = {"frag": "f5b34a", "beacon": "bd6a18"}
        for throw, hand, cels in self.cels(THROWS):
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

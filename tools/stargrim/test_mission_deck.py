"""Offline checks for the deck's blocks written into Rust."""

import unittest

if __package__:
    from . import mission_deck
else:
    import mission_deck

KEEL = 'let a=1\nconst DECK={"ext":false,"blocks":[{"x":-5.781,"z":-16,"w":0.449,"d":1e-3}]};\n'


class DeckTests(unittest.TestCase):
    def test_each_number_keeps_its_own_text(self):
        self.assertEqual(mission_deck.blocks(KEEL), [["-5.781", "-16.0", "0.449", "1e-3"]])

    def test_the_file_counts_its_blocks(self):
        text = mission_deck.rust(KEEL)
        self.assertIn("[[f64; 4]; 1] = [\n    [-5.781, -16.0, 0.449, 1e-3],\n];\n", text)

    def test_a_keel_without_a_deck_or_with_odd_blocks_is_refused(self):
        for keel in ("const HULL={}", 'const DECK={"blocks":[{"x":1,"z":2,"w":3}]}', 'const DECK={"blocks":[]}'):
            with self.assertRaises(ValueError, msg=keel):
                mission_deck.blocks(keel)

    def test_the_committed_file_holds_as_many_blocks_as_it_declares(self):
        text = mission_deck.OUT.read_text(encoding="utf-8")
        declared = int(text.split("; 4]; ", 1)[1].split("]", 1)[0])
        self.assertEqual(text.count("\n    ["), declared)


if __name__ == "__main__":
    unittest.main()

"""The music the game composes is built at deployment, the same bytes on every machine, in whole bars that repeat."""
from array import array
from pathlib import Path
import sys
import tempfile
import unittest
import wave

if __package__:
    from . import art
else:
    import art

# Each piece's bars, and how many seconds one lasts.
BARS = {
    "vessel": (12, 3.2),
    "mend": (8, 2.4),
    "depart": (8, 2.4),
    "chase": (16, 2.4),
    "tank": (16, 2.4),
    "axis": (27, 2.4),
    "elegy": (14, 3.2),
    "terms": (12, 3.2),
}


class ComposedTest(unittest.TestCase):
    def test_the_deploy_composes_each_piece_in_whole_bars_that_repeat(self):
        files = [row for row in art.table(art.TABLE.read_text()) if row[0].startswith("music/")]
        self.assertEqual({row[0] for row in files}, {f"music/{name}" for name in BARS})
        self.assertFalse(art.studio_kit.held(files))
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            stage = root / "stage"
            # The stage refuses bytes other than the table's.
            art.stage_files(files, root, stage, kit=root / "unused.zip")
            for name, path, *_ in files:
                with self.subTest(name):
                    self.check(stage / path, *BARS[name.removeprefix("music/")])

    def check(self, path, bars, seconds):
        with wave.open(str(path)) as piece:
            self.assertEqual((piece.getnchannels(), piece.getsampwidth(), piece.getframerate()), (2, 2, 24000))
            self.assertEqual(piece.getnframes(), round(bars * seconds * 24000))
            pcm = array("h", piece.readframes(piece.getnframes()))
        if sys.byteorder == "big":
            pcm.byteswap()
        for side in (pcm[0::2], pcm[1::2]):
            self.assertLess(max(map(abs, side)), 0.7 * 32768)
            around = [*side[-25:], *side[:25]]
            steps = [abs(after - before) for before, after in zip(around, around[1:])]
            # The join is a step like those beside it.
            join = steps.pop(24)
            self.assertLess(join, 1.5 * max(steps))


if __name__ == "__main__":
    unittest.main()

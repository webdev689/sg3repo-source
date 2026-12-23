"""The vessel's theme is built at deployment, the same bytes on every machine, and repeats without a seam."""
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


class VesselThemeTest(unittest.TestCase):
    def test_the_deploy_composes_twelve_whole_bars_that_repeat(self):
        files = [row for row in art.table(art.TABLE.read_text()) if row[0] == "music/vessel"]
        self.assertEqual(len(files), 1)
        self.assertFalse(art.studio_kit.held(files))
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            stage = root / "stage"
            # The stage refuses bytes other than the table's.
            art.stage_files(files, root, stage, kit=root / "unused.zip")
            with wave.open(str(stage / files[0][1])) as theme:
                self.assertEqual((theme.getnchannels(), theme.getsampwidth(), theme.getframerate()), (2, 2, 24000))
                self.assertEqual(theme.getnframes(), round(12 * 3.2 * 24000))
                pcm = array("h", theme.readframes(theme.getnframes()))
        if sys.byteorder == "big":
            pcm.byteswap()
        for side in (pcm[0::2], pcm[1::2]):
            self.assertLess(max(map(abs, side)), 0.7 * 32768)
            steps = [abs(after - before) for before, after in zip(side, side[1:])]
            # The join is a step like those beside it.
            self.assertLess(abs(side[0] - side[-1]), 1.5 * max(steps[-1], steps[0]))

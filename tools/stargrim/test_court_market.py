import importlib.util
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import art
import court_market

SHA = "a" * 64
FIRST = "\n".join(["export const ART = {", *(
    f"  'raum/{name}': ['firstlights/{name}.ogg', '{SHA}', 9]," for name in ("arrival", "court")), "} as const"]) + "\n"


class CourtMarketTests(unittest.TestCase):
    def test_the_table_takes_both_files_in_place_and_then_needs_no_more(self):
        self.assertTrue(court_market.needed(FIRST))
        made = {f"raum/{name}": (f"freesound/{name}.ogg", "b" * 64, 7) for name in ("court", "arrival")}
        new = court_market.table_with(FIRST, made)
        self.assertEqual([row[1:] for row in art.table(new)],
                         [("freesound/arrival.ogg", "b" * 64, 7), ("freesound/court.ogg", "b" * 64, 7)])
        self.assertFalse(court_market.needed(new))
        with self.assertRaises(SystemExit):
            court_market.table_with(FIRST, {"raum/gone": ("freesound/gone.ogg", "b" * 64, 7)})

    # The checks' machine has no numpy; the freesound workflow, which mixes the crowd, runs this first.
    @unittest.skipUnless(importlib.util.find_spec("numpy"), "needs numpy")
    def test_the_murmur_is_found_taken_out_and_replaced_as_loud(self):
        import numpy as np

        noise, rate = np.random.default_rng(7), 800
        court_market.RATE, usual = rate, court_market.RATE
        self.addCleanup(setattr, court_market, "RATE", usual)
        music = 0.1 * noise.standard_normal((96 * rate, 2))
        bed = noise.standard_normal((round(25.6 * rate), 2))
        fade = np.linspace(0, np.pi / 2, round(1.6 * rate))[:, None]
        faded = bed.copy()
        faded[:len(fade)] *= np.sin(fade)
        faded[-len(fade):] *= np.cos(fade)
        murmur = np.zeros_like(music)
        for turn, level in enumerate((0.97, 0.83, 1, 0.88)):
            laid = np.zeros_like(music)
            laid[:len(bed)] = level * (faded if turn % 2 == 0 else faded[:, ::-1])
            murmur += np.roll(laid, round((24 * turn - 3.3) * rate), axis=0)
        arrival = np.zeros((57 * rate, 2))
        court, landing = court_market.remixed(music + murmur, arrival, bed, noise.standard_normal((20 * rate, 2)))
        crowd = court - music
        loud = [float((sound**2).mean()) for sound in (crowd, murmur)]
        self.assertAlmostEqual(loud[0] / loud[1], 1, delta=0.03)
        # Nothing of the old murmur is left, five whole laps make the loop, and the landing ends as the court does.
        self.assertLess(abs(float((crowd * murmur).mean())) / loud[1], 0.03)
        self.assertLess(float(((crowd - np.roll(crowd, round(19.2 * rate), axis=0))**2).mean()) / loud[0], 0.03)
        np.testing.assert_allclose(landing[-300:], (crowd - murmur)[-300:])
        self.assertFalse(landing[:53 * rate].any())
        with self.assertRaises(SystemExit):
            court_market.remixed(music, arrival, bed, noise.standard_normal((20 * rate, 2)))


if __name__ == "__main__":
    unittest.main()

"""Tests of derive_score.py on a score of a few bytes, written as ChatGPT's packager writes it."""

import base64
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_score  # noqa: E402  pylint: disable=wrong-import-position


def b64(data):
    return base64.b64encode(data).decode()


MUSIC = {"title": [{"b64": b64(b"ID3title"), "dur": 19.2}],
         "hunt": [{"b64": b64(b"ID3hunt"), "dur": 38.4}, {"b64": b64(b"ID3pulse"), "dur": 38.4}]}
EFFECTS = {"gun": [1, b64(bytes([128, 0, 255]))], "throw": [2, b64(bytes([1, 2, 3, 4]))]}
ROOMS = {"vault": {"b64": b64(b"ID3vault"), "dur": 19.2}}
SCORE = "\n".join([
    "/* Stargrim. */", ";(() => {", "'use strict'",
    "const music=" + json.dumps(MUSIC, separators=(",", ":")),
    "const effects=" + json.dumps(EFFECTS, separators=(",", ":")),
    "const ambients=" + json.dumps(ROOMS, separators=(",", ":")),
    "// These compact tables also drive the offline capture mix.", "})()",
])


class DeriveScoreTests(unittest.TestCase):
    def test_the_loops_come_out_as_the_mp3_files_they_are(self):
        files = derive_score.files_of(SCORE)
        self.assertEqual(files["title.mp3"], b"ID3title")
        self.assertEqual(files["hunt.mp3"], b"ID3hunt")
        self.assertEqual(files["hunt-2.mp3"], b"ID3pulse")
        self.assertEqual(files["room-vault.mp3"], b"ID3vault")

    def test_the_effects_are_packed_in_the_banks_order_with_their_index(self):
        files = derive_score.files_of(SCORE)
        self.assertEqual(files["effects.bin"], bytes([128, 0, 255, 1, 2, 3, 4]))
        self.assertEqual(json.loads(files["effects.json"]), {"gun": [1, 0, 3], "throw": [2, 3, 4]})
        self.assertEqual(sorted(files), ["effects.bin", "effects.json", "hunt-2.mp3", "hunt.mp3", "room-vault.mp3",
                                         "title.mp3"])

    def test_refuses_an_effect_of_broken_frames(self):
        broken = SCORE.replace(json.dumps(EFFECTS, separators=(",", ":")), json.dumps({"x": [2, b64(b"abc")]}))
        with self.assertRaises(ValueError):
            derive_score.files_of(broken)

    def test_refuses_a_score_without_its_banks(self):
        with self.assertRaises(ValueError):
            derive_score.files_of("const music={}")

    def test_the_bulwarks_new_effects_follow_the_missions_in_its_order(self):
        added = {name: [1, b64(bytes([index]))] for index, name in enumerate(derive_score.BULWARK_EFFECTS)}
        bulwark = SCORE.replace(json.dumps(EFFECTS, separators=(",", ":")),
                                json.dumps({"gun": [1, b64(b"other")], **added}, separators=(",", ":")))
        files = derive_score.files_of(SCORE, bulwark)
        self.assertEqual(files["effects.bin"], bytes([128, 0, 255, 1, 2, 3, 4, 0, 1, 2, 3]))
        index = json.loads(files["effects.json"])
        self.assertEqual(list(index), ["gun", "throw", *derive_score.BULWARK_EFFECTS])
        self.assertEqual(index["gun"], [1, 0, 3], "the mission's own effect stays its own")
        self.assertEqual(index["bwHatch"], [1, 10, 1])

    def test_reads_the_staged_score(self):
        with tempfile.TemporaryDirectory() as folder:
            added = {name: [1, b64(b"x")] for name in derive_score.BULWARK_EFFECTS}
            for source, effects in [(derive_score.SCORE, EFFECTS), (derive_score.BULWARK, added)]:
                path = Path(folder) / source
                path.parent.mkdir(parents=True)
                path.write_text(SCORE.replace(json.dumps(EFFECTS, separators=(",", ":")),
                                              json.dumps(effects, separators=(",", ":"))), encoding="utf-8")
            self.assertEqual(derive_score.derive(Path(folder))["title.mp3"], b"ID3title")


if __name__ == "__main__":
    unittest.main()

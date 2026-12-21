"""Guard the v6 exploration loops and their published source."""

import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import art, derive_v6
else:
    import art
    import derive_v6


class V6ScoreTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.stage = Path(folder.name)
        self.source = self.stage / derive_v6.SOURCE
        self.source.parent.mkdir(parents=True)
        self.bank = {
            "signal": [{"dur": 19.2, "b64": "c2lnbmFs"}],
            "wreck": [{"dur": 19.2, "b64": "d3JlY2s="}],
            "title": [{"dur": 19.2, "b64": "dGl0bGU="}],
        }

    def extract(self):
        self.source.write_text("const music=" + json.dumps(self.bank) + "\nconst effects={}\n", encoding="utf-8")
        return derive_v6.derive(self.stage)

    def test_extracts_only_the_two_exploration_cues_verbatim(self):
        self.assertEqual(self.extract(), {"signal.mp3": b"signal", "wreck.mp3": b"wreck"})

    def test_refuses_missing_or_extra_layers_invalid_data_and_wrong_loop_lengths(self):
        for value in ([], self.bank["signal"] * 2, [{"dur": 19.2, "b64": "!bad"}], [{"dur": 38.4, "b64": "YWJj"}]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.bank["signal"] = value
                self.extract()
        self.source.write_text("const effects={}\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "music bank"):
            derive_v6.derive(self.stage)

    def test_deploy_uses_the_mission_pack_and_the_v6_manifest_prints(self):
        table = art.table(art.TABLE.read_text(encoding="utf-8"))
        rows = [row for row in table if row[0].startswith("v6/")]
        self.assertFalse(art.studio_kit.held(rows))
        self.assertEqual(art.derive.modules()["v6"].PACKS, ("mission",))
        # Hollow-Orbit-v6/base-v5/offline/manifest.json, mission/score/{signal,wreck}.
        self.assertEqual({key: (path, sha) for key, path, sha, _ in rows}, {
            "v6/signal": ("derived/v6/signal.mp3", "0ce3193e4f58ac380080c730f61ea924d35123ee58984cb2164ce1bbb13662a5"),
            "v6/wreck": ("derived/v6/wreck.mp3", "67c68d694cc439a996715539a58165f5536a6a7d8014f71305adf1c98033066b"),
        })


if __name__ == "__main__":
    unittest.main()

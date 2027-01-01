"""Guard the first album's loops and their published source."""

import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import art, derive_album
else:
    import art
    import derive_album


class AlbumTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.stage = Path(folder.name)
        self.source = self.stage / derive_album.SOURCE
        self.source.parent.mkdir(parents=True)
        self.bank = {cue: [{"dur": seconds, "b64": "bXVzaWM="}] for cue, seconds in derive_album.TRACKS.items()}
        for cue in derive_album.FIGHTS:
            self.bank[cue].append({"dur": 38.4, "b64": "ZHJ1bXM="})
        self.bank["unused"] = [{"dur": 19.2, "b64": "YWJj"}]

    def extract(self):
        self.source.write_text("const music=" + json.dumps(self.bank) + "\nconst effects={}\n", encoding="utf-8")
        return derive_album.derive(self.stage)

    def test_extracts_each_track_and_each_fights_drums_verbatim(self):
        self.assertEqual(self.extract(), {
            **{f"{cue}.mp3": b"music" for cue in derive_album.TRACKS},
            **{f"{cue}.drums.mp3": b"drums" for cue in derive_album.FIGHTS},
        })

    def test_refuses_missing_or_extra_layers_invalid_data_and_wrong_loop_lengths(self):
        [good] = self.bank["signal"]
        for value in ([], [good, good], [{"dur": 19.2, "b64": "!bad"}], [{"dur": 38.4, "b64": "YWJj"}], [7]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.bank["signal"] = value
                self.extract()
        self.bank["signal"] = [good]
        self.bank["siege"].pop()
        with self.assertRaisesRegex(ValueError, "2 recordings for siege"):
            self.extract()
        self.source.write_text("const effects={}\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "music bank"):
            derive_album.derive(self.stage)

    def test_the_game_plays_all_of_it_from_the_mission_pack(self):
        table = art.table(art.TABLE.read_text(encoding="utf-8"))
        rows = [row for row in table if row[0].startswith("album/")]
        self.assertFalse(art.studio_kit.held(rows))
        self.assertEqual(art.derive.modules()["album"].PACKS, ("mission",))
        names = [*derive_album.TRACKS, *(f"{cue}.drums" for cue in derive_album.FIGHTS)]
        self.assertEqual({key: path for key, path, *_ in rows},
                         {f"album/{name}": f"derived/album/{name}.mp3" for name in names})
        # The opening film's own score, from the opening's pack.
        self.assertEqual({key: path for key, path, *_ in table}["opening/score"], "opening-pixel/score.ogg")


if __name__ == "__main__":
    unittest.main()

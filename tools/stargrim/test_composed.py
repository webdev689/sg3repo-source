"""Keep the reference arrangements reproducible and the release masters on the game's musical clock."""
from array import array
import hashlib
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave
from zipfile import ZipFile

if __package__:
    from . import art, derive_finale, derive_vessel
else:
    import art
    import derive_finale
    import derive_vessel

# Each piece's bars, and how many seconds one lasts.
BARS = {
    "vessel": (36, 3.2),
    "mend": (8, 2.4),
    "depart": (8, 2.4),
    "chase": (16, 2.4),
    "tank": (16, 2.4),
    "axis": (27, 2.4),
    "elegy": (14, 3.2),
    "terms": (12, 3.2),
}

# The instruments and arrangements in source still reproduce the first cut, including the short vessel theme.
REFERENCE = {
    "mend": "286c908702885d1bf42f723c18e69e4ff60dce1797ab987f3e82707588ff9ac8",
    "depart": "6397303d48a1e90b4a6e81ab91d2aed22a5f740afe4eaed66fc2ea4d722b173d",
    "chase": "6609dc4aa0ead4b2e049c50917fb309ff054b80bc178d1c859e8b390c572878d",
    "tank": "899e4284a8de055fe5e391322a2b1264f2ca94a27256d3e844d96a5630e44533",
    "axis": "cf52f9155cd1d17738a637cff37091009b3fb02968faf3f611f81e4e29602f0e",
    "elegy": "a3fd9a09c52dcc217c792344ac4da68248968de5b7bcfee81918ceac0b486a9c",
    "terms": "b56fe990d34f12700201e8fea1e5897411686eb65764bf448b67ec35eb1fa698",
    "vessel": "320b74a697534ab0f4c18cfe522be378e2c18f5aab098781ccc58e52f18c7ab9",
}
GROUNDS = ("spore", "frost", "ocean", "storm", "desert", "crystal", "cinder")
PACK = "score-r5"


def masters():
    return [row for row in art.table(art.TABLE.read_text(encoding="utf-8"))
            if row[0].startswith(("music/", "air/", "axis/")) or row[1].startswith(PACK + "/")]


class ComposedTest(unittest.TestCase):
    def test_the_reference_scores_compose_each_piece_in_whole_bars_that_repeat(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pieces = {Path(file).stem: pcm for file, pcm in derive_finale.derive(root).items()}
            pieces["vessel"] = derive_vessel.derive(root)["theme.wav"]
            self.assertEqual(set(pieces), set(REFERENCE))
            for name, pcm in pieces.items():
                with self.subTest(name):
                    self.assertEqual(hashlib.sha256(pcm).hexdigest(), REFERENCE[name])
                    path = root / (name + ".wav")
                    path.write_bytes(pcm)
                    bars, seconds = (12, 3.2) if name == "vessel" else BARS[name]
                    self.check(path, bars, seconds)

    def test_the_live_masters_have_their_own_pack_and_exact_frame_counts(self):
        files = masters()
        self.assertFalse(art.studio_kit.held(files))
        self.assertIn(PACK, art.intake.read_rows("packs.tsv", "key"))
        self.assertEqual(len({sha for _, _, sha, _ in files}), len(files))
        expected = {f"music/{name}": (f"finale/{name}.wav", bars * seconds)
                    for name, (bars, seconds) in BARS.items()}
        expected["music/vessel"] = ("vessel/theme.wav", 36 * 3.2)
        expected["axis/pressure"] = ("finale/pressure.wav", 3.68)
        expected["axis/front"] = ("finale/front.wav", 2.88)
        # HeldSounds overlaps the last 120 ms with the start of each twenty-second bed.
        expected.update({f"air/{ground}": (f"planets/{ground}.wav", 20.12) for ground in GROUNDS})
        self.assertEqual({key: (path, size) for key, path, _, size in files}, {
            key: (f"{PACK}/{path}", 44 + 4 * round(seconds * 24000))
            for key, (path, seconds) in expected.items()
        })

    def test_the_deploy_can_stage_one_missing_recording_and_rejects_a_bad_copy_offline(self):
        key, path, *_ = next(row for row in masters() if row[0] == "music/vessel")
        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "fetch", side_effect=AssertionError):
            root = Path(folder)
            stage = root / "stage"
            item = art.intake.read_rows("packs.tsv", "key")[PACK].copy()
            bundle = root / item["file"]
            data = b"one recording"
            member = path.removeprefix(PACK + "/")
            with ZipFile(bundle, "w") as archive:
                archive.writestr(member, data)
                archive.writestr("finale/pressure.wav", b"another recording")
            item.update(entry=member, bytes=str(bundle.stat().st_size),
                        sha256=hashlib.sha256(bundle.read_bytes()).hexdigest())
            tables = {"packs.tsv": {PACK: item}, "delivery.tsv": {item["volume"]: item}}
            rows = [(key, path, hashlib.sha256(data).hexdigest(), len(data))]
            with patch.object(art.intake, "read_rows", side_effect=lambda name, field: tables[name]):
                art.stage_files(rows, root, stage, kit=root / "unused.zip")
                self.assertEqual([p for p in stage.rglob("*") if p.is_file()], [stage / path])
                self.assertEqual((stage / path).read_bytes(), data)
                with self.assertRaisesRegex(ValueError, "verification"):
                    art.stage_files([(key, path, "0" * 64, len(data))], root, root / "bad", kit=root / "unused.zip")
                self.assertFalse((root / "bad").exists())

    @unittest.skipUnless(os.environ.get("STARGRIM_SCORE_CACHE"), "Set STARGRIM_SCORE_CACHE to the release pack folder")
    def test_the_cached_release_stages_every_master_and_the_music_loops(self):
        files = masters()
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder) / "stage"
            art.stage_files(files, Path(os.environ["STARGRIM_SCORE_CACHE"]), stage, kit=stage / "unused.zip")
            self.assertEqual(art.check(files, stage), [])
            for name, path, *_ in files:
                with self.subTest(name):
                    if name.startswith("music/"):
                        self.check(stage / path, *BARS[name.removeprefix("music/")])
                    else:
                        with wave.open(str(stage / path)) as take:
                            self.assertEqual(take.getparams()[:3], (2, 2, 24000))
                            self.assertEqual(take.getnframes() * 4 + 44, (stage / path).stat().st_size)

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

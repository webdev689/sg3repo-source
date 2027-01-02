"""Offline checks for the approved SFX bank and its staged delivery."""

from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import art, derive_sfx
else:
    import art
    import derive_sfx


class SoundBankTests(unittest.TestCase):
    def setUp(self):
        stage = tempfile.TemporaryDirectory()
        self.addCleanup(stage.cleanup)
        self.root = Path(stage.name)
        (self.root / "mp3").mkdir()
        self.rows = {"069": {"status": "keep_current", "audio": None, "take": None, "review_keys": ["awakening"]}}
        for number, key, take, round_no, data in (
            ("076", ["bwDeath", "bwDeathR"], "B", 1, b"collapse"),
            ("059", ["flickerIdle"], "B", 2, b"glass"),
        ):
            path = f"mp3/{number}{take}-" + ("R2.mp3" if round_no == 2 else "fall.mp3")
            (self.root / path).write_bytes(data)
            file = {"path": path, "bytes": len(data), "sha256": sha256(data).hexdigest()}
            self.rows[number] = {"status": "approved", "take": take, "selection_round": round_no,
                                 "review_keys": key, "audio": {"files": {"mp3": file}}}

    def test_each_whole_take_is_packed_once_in_id_order_and_only_the_selected_keys_play_it(self):
        data = derive_sfx.bank(self.root, self.rows)
        start = 4 + int.from_bytes(data[:4], "little")
        self.assertEqual(data[start:], b"glasscollapse")
        index = json.loads(data[4:start])
        self.assertEqual(index, {"version": 1, "cues": {"flickerIdle": [0, 5], "bwDeath": [5, 8],
                                                        "bwDeathR": [5, 8]}})
        self.assertEqual(data, derive_sfx.bank(self.root, dict(reversed(self.rows.items()))))

    def test_wrong_recording_round_or_file_is_rejected(self):
        row = self.rows["059"]
        for path in ("mp3/059A-R2.mp3", "mp3/059B-original.mp3", "mp3/059B-../../unsafe.mp3"):
            row["audio"]["files"]["mp3"]["path"] = path
            with self.assertRaisesRegex(ValueError, "Wrong take"):
                derive_sfx.bank(self.root, self.rows)

    def test_changed_mp3_is_rejected(self):
        (self.root / "mp3/059B-R2.mp3").write_bytes(b"other")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            derive_sfx.bank(self.root, self.rows)

    def test_duplicate_cue_is_rejected(self):
        self.rows["076"]["review_keys"].append("flickerIdle")
        with self.assertRaisesRegex(ValueError, "duplicate cue"):
            derive_sfx.bank(self.root, self.rows)

    def test_unresolved_or_missing_selections_cannot_ship(self):
        self.rows["069"]["status"] = "redo_pending"
        with self.assertRaisesRegex(ValueError, "Unresolved"):
            derive_sfx.bank(self.root, self.rows)
        source = self.root / "sfx-01"
        source.mkdir()
        incomplete = {"review": "SFX 01", "stage": "final", "pending_count": 0, "cues": self.rows}
        (source / "Manifest.json").write_text(json.dumps(incomplete), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "completed rounds"):
            derive_sfx.derive(self.root)

    def test_the_art_loader_gets_the_bank_from_its_own_verified_package(self):
        rows = [r for r in art.table(art.TABLE.read_text(encoding="utf-8")) if r[0] == "sfx-01/bank"]
        self.assertEqual([r[1] for r in rows], ["derived/sfx/bank.bin"])
        self.assertFalse(art.studio_kit.held(rows))
        self.assertEqual(art.derive.modules()["sfx"].PACKS, ("sfx-01",))
        pack = art.intake.read_rows("packs.tsv", "key")["sfx-01"]
        self.assertEqual(pack["entry"], "Manifest.json")
        volume = art.intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        self.assertEqual(pack["file"], "Stargrim-SFX-01-Final.zip")
        for key in ("file", "bytes", "sha256"):
            self.assertEqual(pack[key], volume[key])


if __name__ == "__main__":
    unittest.main()

"""The Mastiff's offline builds are local sources. Only its pinned sound bank may leave staging."""

from base64 import b64encode
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

if __package__:
    from . import art
else:
    import art


class MastiffVoiceTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cache = Path(temp.name)
        self.stage = self.cache / "stage"
        self.source = self.cache / "Stargrim-Mastiff-R3.html"
        self.bank = b"\0a cue\xff"
        self.block = (b'<script type="application/octet-stream" id="mastiff-sound">\n'
                      + b64encode(self.bank) + b"\n</script>")
        table = self.cache / "art.ts"
        table.write_text("  'mission/mastiff/voice': ['derived/mastiff_voice/cues.bin', "
                         f"'{sha256(self.bank).hexdigest()}', {len(self.bank)}],")
        self.rows = art.table(table.read_text())
        pin = patch.object(art.derive.modules()["mastiff_voice"].art, "TABLE", table)
        pin.start()
        self.addCleanup(pin.stop)

    def test_only_the_bank_is_staged_without_the_studio_or_a_download(self):
        self.source.write_bytes(b"<script>throw Error()</script>" + self.block)
        self.assertFalse(art.studio_kit.held(self.rows))
        with patch.object(art.intake, "locate") as locate, patch.object(art.studio_kit, "cached") as cached:
            art.stage_files(self.rows, self.cache, self.stage)
            locate.assert_not_called()
            cached.assert_not_called()
        bank = self.stage / "derived/mastiff_voice/cues.bin"
        self.assertEqual([path for path in self.stage.rglob("*") if path.is_file()], [bank])
        self.assertEqual(bank.read_bytes(), self.bank)
        self.assertEqual(art.check(self.rows, self.stage), [])

    def test_the_balance_build_stages_the_same_bank(self):
        (self.cache / "Stargrim-Mastiff-R4.html").write_bytes(self.block)
        art.stage_files(self.rows, self.cache, self.stage)
        self.assertEqual((self.stage / "derived/mastiff_voice/cues.bin").read_bytes(), self.bank)

    def test_no_source_is_needed_for_an_already_served_bank(self):
        with patch.object(art, "served", return_value=True), patch.object(art, "stage_files") as stage:
            art.put(self.rows, "https://art.test", "bucket", self.cache, self.stage)
            stage.assert_not_called()

    def test_a_missing_malformed_or_changed_source_publishes_nothing(self):
        with self.assertRaisesRegex(ValueError, "Stargrim-Mastiff-R4.bin"):
            art.stage_files(self.rows, self.cache, self.stage, kit=self.cache / "local.zip")
        for data in [b"", self.block * 2, self.block[:-9], self.block.replace(b64encode(self.bank), b"???"),
                     self.block.replace(b64encode(self.bank), b64encode(self.bank.upper()))]:
            self.source.write_bytes(data)
            with self.assertRaises(ValueError):
                art.stage_files(self.rows, self.cache, self.stage)
            self.assertFalse(self.stage.exists())

    def test_a_cold_install_fetches_only_the_pinned_bank_then_reuses_it_offline(self):
        voice = art.derive.modules()["mastiff_voice"]
        tables = {}
        for filename, field, key in (("packs.tsv", "key", "mastiff"), ("delivery.tsv", "volume", "16")):
            row = art.intake.read_rows(filename, field)[key]
            self.assertEqual(row["file"], voice.BANK)
            tables[filename] = {key: dict(row, bytes=str(len(self.bank)), sha256=sha256(self.bank).hexdigest())}
        with (patch.object(art.intake, "read_rows", side_effect=lambda f, _: tables[f]),
              patch.object(art.intake, "urlopen", return_value=BytesIO(self.bank)) as read):
            art.stage_files(self.rows, self.cache, self.stage)
            self.assertEqual((self.stage / "derived/mastiff_voice/cues.bin").read_bytes(), self.bank)
            self.assertEqual(voice.derive(self.cache), {"cues.bin": self.bank})
            read.assert_called_once()
            self.assertRegex(read.call_args.args[0], r"/[0-9a-f]{40}/mastiff/Stargrim-Mastiff-R4\.bin$")

    def test_a_bad_raw_bank_does_not_fall_back_to_a_build_or_the_network(self):
        voice = art.derive.modules()["mastiff_voice"]
        self.source.write_bytes(self.block)
        bank = self.cache / voice.BANK
        bank.write_bytes(self.bank.upper())
        with patch.object(voice.art.intake, "fetch") as fetch:
            with self.assertRaisesRegex(ValueError, "does not match"):
                art.stage_files(self.rows, self.cache, self.stage)
            fetch.assert_not_called()
        self.assertFalse(self.stage.exists())

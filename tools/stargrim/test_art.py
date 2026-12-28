"""Offline checks for the art's table and the putting of what the bucket lacks."""

import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

if __package__:
    from . import art
else:
    import art

FILM = b"film bytes"
SHA = hashlib.sha256(FILM).hexdigest()
ROW = f"  'opening/film': ['opening/work/flight.webm', '{SHA}', {len(FILM)}],"


class ArtTests(unittest.TestCase):
    def test_the_table_reads_each_line_as_a_file(self):
        self.assertEqual(art.table(f"export const ART = {{\n{ROW}\n}};"),
                         [("opening/film", "opening/work/flight.webm", SHA, len(FILM))])

    def test_the_real_table_reads(self):
        files = art.table(art.TABLE.read_text(encoding="utf-8") + art.GUNS.read_text(encoding="utf-8"))
        guns = [row for row in files if row[0].startswith("guns/")]
        self.assertEqual(len(guns), 363)
        self.assertFalse(art.studio_kit.held(guns), "they come from a pack of their own")

    def test_a_line_that_names_a_file_but_does_not_read_is_refused(self):
        for line in (ROW.replace(SHA, SHA[:63]), ROW.replace(",", ", ", 1), ROW.replace("work/", "../"),
                     ROW.replace("'opening/film'", "film"), ROW.replace("'opening/film'", '"opening/film"')):
            with self.assertRaises(ValueError, msg=line):
                art.table(line)

    def test_a_name_twice_is_refused(self):
        with self.assertRaises(ValueError):
            art.table(f"{ROW}\n{ROW}")

    def test_the_bucket_name_is_the_hash_and_the_ending(self):
        self.assertEqual(art.key("opening/work/flight.webm", SHA), SHA + ".webm")

    def test_check_finds_a_file_missing_or_changed(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            files = art.table(ROW)
            self.assertEqual(art.check(files, stage), ["opening/film"])
            (stage / "opening/work").mkdir(parents=True)
            (stage / "opening/work/flight.webm").write_bytes(FILM)
            self.assertEqual(art.check(files, stage), [])
            (stage / "opening/work/flight.webm").write_bytes(FILM.upper())
            self.assertEqual(art.check(files, stage), ["opening/film"])

    def test_served_names_itself(self):
        with patch.object(art, "urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.status = 200
            self.assertTrue(art.served("https://art.example/a.ogg"))
        self.assertEqual(urlopen.call_args.args[0].get_header("User-agent"), "stargrim-art")

    def test_put_puts_only_what_is_not_served(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            (stage / "opening/work").mkdir(parents=True)
            (stage / "opening/work/flight.webm").write_bytes(FILM)
            files = art.table(ROW)
            with patch.object(art, "served", return_value=True), patch.object(art.subprocess, "run") as run:
                art.put(files, "https://art.test", "bucket", stage, stage)
            run.assert_not_called()
            with patch.object(art.subprocess, "run") as run:
                with patch.object(art, "served", side_effect=lambda _: run.called):
                    art.put(files, "https://art.test", "bucket", stage, stage)
            run.assert_called_once()
            self.assertIn(f"bucket/{SHA}.webm", run.call_args.args[0])

    def test_staging_never_sees_the_cloudflare_keys(self):
        seen = {}

        def stage_files(files, cache, target):
            seen["token"] = os.environ.get("CLOUDFLARE_API_TOKEN")
            (target / "opening/work").mkdir(parents=True)
            (target / "opening/work/flight.webm").write_bytes(FILM)

        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp) / "stage"
            with patch.dict(os.environ, {"CLOUDFLARE_API_TOKEN": "token"}), \
                    patch.object(art, "stage_files", side_effect=stage_files), \
                    patch.object(art.subprocess, "run") as run:
                with patch.object(art, "served", side_effect=lambda _: run.called):
                    art.put(art.table(ROW), "https://art.test", "bucket", Path(tmp), stage)
                self.assertEqual(os.environ["CLOUDFLARE_API_TOKEN"], "token")
        self.assertIsNone(seen["token"])
        run.assert_called_once()

    def test_a_file_put_but_still_not_served_fails_the_deploy(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            (stage / "opening/work").mkdir(parents=True)
            (stage / "opening/work/flight.webm").write_bytes(FILM)
            with patch.object(art, "served", return_value=False), patch.object(art.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, f"does not serve {SHA}.webm after putting it"):
                    art.put(art.table(ROW), "https://art.test", "bucket", stage, stage)
            run.assert_called_once()

    def test_a_pick_the_bucket_lacks_names_its_remedy_and_puts_nothing(self):
        pick = f"  'freesound/hum': ['freesound/hum.wav', '{SHA}', {len(FILM)}],"
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(art, "served", return_value=False), patch.object(art.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "freesound/hum: drop each from tools/freesound/picks.json"):
                    art.put(art.table(pick), "https://art.test", "bucket", Path(tmp), Path(tmp))
                with self.assertRaisesRegex(ValueError, "raum/court"):
                    art.put(art.table(pick.replace("freesound/hum'", "raum/court'")), "https://art.test", "bucket",
                            Path(tmp), Path(tmp))
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()

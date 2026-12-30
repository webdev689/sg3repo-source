"""Exercise the deployment atlas, both chapter lists and the media checks without fetching the packs."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

if __package__:
    from . import check_site
else:
    import check_site

ROOT = Path(__file__).resolve().parents[2]


class SiteTests(unittest.TestCase):
    def test_bake_ground_only(self):
        script = Path(__file__).with_name("atlas.mjs.in")
        output = subprocess.check_output(["node", "--input-type=module"], input=script.read_bytes(), cwd=ROOT)
        worlds = json.loads(output)
        self.assertEqual(len({w["name"] for w in worlds}), 36)
        self.assertEqual(sum(len(w.get("regions", [])) for w in worlds), 164)
        for world in worlds:
            self.assertNotIn("holder", world)
            if "regions" in world:
                self.assertTrue(world["climate"])
            else:
                self.assertNotIn("climate", world)
        self.assertEqual(next(w["climate"] for w in worlds if w["name"] == "Nacre"), "rain")
        for world in worlds:
            self.assertEqual("regions" in world, world["kind"] not in {"Gas giant", "Home"})
            self.assertEqual("points" in world, world["name"] != "Raum")

    def test_expedition_logs(self):
        # Only the first entry appears in the preview. Rolls and recordings belong in the game.
        script = """
import { records } from './client/src/platform/lastShiftRecords.ts';
import { siteNames } from './client/src/mission/operations/expeditionPlan.ts';
console.log(JSON.stringify(Object.keys(records).map(key => [siteNames[key], ...records[key].log])));
"""
        logs = json.loads(subprocess.check_output(["node", "--input-type=module"], input=script.encode(), cwd=ROOT))
        page = (ROOT / "site/index.html").read_text(encoding="utf-8")
        shown = re.findall(r'<figure data-site="([^"]+)"[^>]*>\s*<figcaption class="micro">([^<]+)</figcaption>'
                           r'\s*<blockquote>([^<]+)</blockquote>', page)
        self.assertCountEqual(shown, [tuple(entry) for entry in logs])

    def test_same_chapters(self):
        script = (ROOT / "site/gameplay.js").read_text(encoding="utf-8")
        scenes = script.split("const scenes = [", 1)[1].split("];", 1)[0]
        website = re.findall(r"\[(\d+), '([^']+)'", scenes)
        launcher = (ROOT / "site/launcher/index.html").read_text(encoding="utf-8")
        self.assertEqual(len(website), 6)
        self.assertEqual(website, re.findall(r'<button data-at="(\d+)">([^<]+)</button>', launcher))

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "static"
        self.root.mkdir()
        self.stream = Path(temp.name) / "beyond-sol-r4.mp4"
        self.stream.write_bytes(b"R4")
        movie = patch.dict(check_site.MOVIE, bytes=2, sha256=hashlib.sha256(b"R4").hexdigest())
        movie.start()
        self.addCleanup(movie.stop)
        for name in ["film", "sound", "launcher"]:
            (self.root / name).mkdir()
        for name in ["film/hold-the-signal.jpg", "film/hold-the-signal.mp4", "sound/hold-the-signal.mp3",
                     "launcher/bulletins.js"]:
            (self.root / name).write_bytes(b"test")
        (self.root / "film/hold-the-signal.vtt").write_text("WEBVTT\n\n00:00.000 --> 00:01.000\nTest")
        (self.root / "index.html").write_text('<script src="field.js"></script>2 regions across 2 planets')
        (self.root / "field.js").write_text("test")
        (self.root / "launcher/index.html").write_text('<script src="../field.js"></script>')
        for poster in ("beyond-sol-r4", "beyond-sol-wide-r4"):
            (self.root / f"film/{poster}.jpg").write_bytes(b"poster")
        (self.root / "film/beyond-sol-r4.vtt").write_text("WEBVTT\n" + "\n00:00.000 --> 00:01.000\nTest\n" * 64)
        for key in ("ship", "harbor", "search", "ice"):
            (self.root / f"film/{key}-r1.mp4").write_bytes(b"film")
            (self.root / f"film/{key}-r1.jpg").write_bytes(b"poster")
            (self.root / f"film/{key}-r1.vtt").write_text("WEBVTT\n\n00:00.000 --> 00:01.000\nFilm")
        for key in ("crew", "defense", "front", "support", "return", "crimson", "jovian", "saturn", "dorset"):
            (self.root / f"film/{key}-r1.jpg").write_bytes(b"still")
        (self.root / "film/planets.json").write_text('[{"regions": ["a"]}, {"regions": ["b"]}]')
        kit = self.root / "Stargrim-Press-Kit.zip"
        with ZipFile(kit, "w") as archive:
            archive.writestr("Stargrim/Art/hold-the-signal.jpg", b"test")
        jpg = "film/hold-the-signal.jpg"
        catalog = {"groups": {"Art": [["Art", jpg, 4, jpg]]}, "size": kit.stat().st_size, "count": 1}
        catalog["groups"]["Video & motion"] = [["Beyond Sol", "film/beyond-sol-r4.mp4", 2, "film/beyond-sol-r4.jpg"]]
        (self.root / "files.json").write_text(json.dumps(catalog))

    def test_stream_must_be_original_and_separate(self):
        self.stream.write_bytes(b"R3")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            check_site.check(self.root, self.stream)
        self.stream.write_bytes(b"R4")
        (self.root / "film/beyond-sol-r4.mp4").write_bytes(b"R4")
        with self.assertRaisesRegex(ValueError, "outside"):
            check_site.check(self.root, self.stream)

    def test_missing_stream(self):
        self.stream.unlink()
        with self.assertRaisesRegex(ValueError, "Stage Beyond Sol"):
            check_site.check(self.root, self.stream)

    def test_missing_devlog_cues(self):
        (self.root / "film/beyond-sol-r4.vtt").write_text("WEBVTT")
        with self.assertRaisesRegex(ValueError, "captions for Beyond Sol"):
            check_site.check(self.root, self.stream)

    def test_staged(self):
        check_site.check(self.root, self.stream)

    def test_asset_mismatch(self):
        path = self.root / "film/hold-the-signal.jpg"
        path.write_bytes(b"fake")
        with self.assertRaisesRegex(ValueError, "differs"):
            check_site.check(self.root, self.stream)
        path.write_bytes(b"wrong")
        with self.assertRaisesRegex(ValueError, "size"):
            check_site.check(self.root, self.stream)

    def test_missing_music(self):
        (self.root / "sound/hold-the-signal.mp3").unlink()
        with self.assertRaisesRegex(ValueError, "Missing"):
            check_site.check(self.root, self.stream)

    def test_missing_chapter_still(self):
        (self.root / "film/return-r1.jpg").unlink()
        with self.assertRaisesRegex(ValueError, "return-r1"):
            check_site.check(self.root, self.stream)

    def test_missing_captions(self):
        (self.root / "film/ice-r1.vtt").write_text("WEBVTT")
        with self.assertRaisesRegex(ValueError, "Missing captions for ice"):
            check_site.check(self.root, self.stream)

    def test_launcher_disconnected(self):
        (self.root / "launcher/index.html").write_text('<script src="other.js"></script>')
        with self.assertRaisesRegex(ValueError, "Launcher is missing"):
            check_site.check(self.root, self.stream)

    def test_outdated_copy(self):
        (self.root / "index.html").write_text('<script src="field.js"></script>12 regions across 2 planets')
        with self.assertRaisesRegex(ValueError, "disagree"):
            check_site.check(self.root, self.stream)


if __name__ == "__main__":
    unittest.main()

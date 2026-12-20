"""The game needs only the approved kit's runtime files. The standalone player's code must stay in the ZIP."""

import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

if __package__:
    from . import art, studio_kit
else:
    import art
    import studio_kit


def sha(data):
    return hashlib.sha256(data).hexdigest()


class PublishedKitTests(unittest.TestCase):
    def test_the_published_kit_matches_the_runtime_pin(self):
        intake = studio_kit.intake
        pack = intake.read_rows("packs.tsv", "key")["audio-v15"]
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        for field, expected in studio_kit.KIT.items():
            self.assertEqual(pack[field], expected)
            self.assertEqual(volume[field], expected)


class StudioTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cache = Path(temp.name)
        self.stage = self.cache / "stage"
        self.kit = self.cache / "build.zip"
        assets = [
            ("studio/index", "studio/index.json", b"index"),
            ("studio/hull.ductLeft", "studio/hull.ductLeft.flac", b"sound"),
            ("pause/items", "derived/pause/items.png", b"pixels"),
        ]
        with ZipFile(self.kit, "w") as archive:
            for _, path, data in assets:
                archive.writestr("studio/art/" + path, data)
            archive.writestr("studio/offline/build.cjs", b"omitted")
            archive.writestr("studio/art/unused.bin", b"omitted")
        self.files = art.table("\n".join(
            f"  '{name}': ['{path}', '{sha(data)}', {len(data)}]," for name, path, data in assets
        ))
        self.info = {"file": self.kit.name, "bytes": str(self.kit.stat().st_size), "sha256": sha(self.kit.read_bytes())}
        pin = patch.dict(studio_kit.KIT, self.info)
        pin.start()
        self.addCleanup(pin.stop)

    def test_only_the_runtime_files_are_staged(self):
        studio_kit.stage(self.files, self.kit, self.stage)
        staged = [p.relative_to(self.stage).as_posix() for p in self.stage.rglob("*") if p.is_file()]
        self.assertCountEqual(staged, [entry[1] for entry in self.files])
        self.assertEqual(art.check(self.files, self.stage), [])
        (self.stage / "derived/pause/items.png").write_bytes(b"broken")
        self.assertEqual(art.check(self.files, self.stage), ["pause/items"])
        with self.assertRaisesRegex(ValueError, "already exists"):
            studio_kit.stage(self.files, self.kit, self.stage)
        self.assertEqual((self.stage / "derived/pause/items.png").read_bytes(), b"broken")

    def test_wrong_outer_digest_or_asset_fails_before_publication(self):
        for path in ("derived/pause/items.png", "absent.bin"):
            with self.assertRaises(ValueError):
                studio_kit.stage([*self.files[:-1], ("bad", path, sha(b"wrong!"), 6)], self.kit, self.stage)
            self.assertFalse(self.stage.exists())
        self.kit.write_bytes(self.kit.read_bytes() + b"changed")
        with self.assertRaisesRegex(ValueError, "Oversized"):
            studio_kit.stage(self.files, self.kit, self.stage)
        self.assertFalse(self.stage.exists())

    def test_only_relative_asset_paths_are_read(self):
        for path in ("/tmp/a.bin", "../a.bin", "a/./b.bin", "a//b.bin"):
            with self.assertRaises(ValueError):
                art.table(f"  'studio/test': ['{path}', '{sha(b'')}', 0],")
        with self.assertRaisesRegex(ValueError, "outside"):
            studio_kit.stage(self.files, self.kit, art.ROOT / "temporary-stage")

    def served_once_put(self, run):
        """The art serves all but the picture, and the picture too once it is put."""
        return patch.object(art, "served", side_effect=lambda url: not url.endswith(".png") or run.called)

    def test_cached_kit_stages_when_only_one_derivative_is_missing(self):
        with patch.object(art.subprocess, "run") as run, self.served_once_put(run):
            art.put(self.files, "https://art.test", "bucket", self.cache, self.stage)
        run.assert_called_once()
        self.assertIn(f"bucket/{sha(b'pixels')}.png", run.call_args.args[0])
        staged = [p.relative_to(self.stage).as_posix() for p in self.stage.rglob("*") if p.is_file()]
        self.assertEqual(staged, ["derived/pause/items.png"])

    def test_the_kit_stages_all_but_the_v3_mix_and_the_opening_score(self):
        table = [*self.files, ("audio-v3/index", "derived/score/index.json", "0" * 64, 1),
                 ("opening/score", "opening/work/score.ogg", "0" * 64, 1)]
        self.assertEqual(studio_kit.held(table), self.files)

    def test_a_shared_asset_has_one_bucket_object(self):
        studio_kit.stage(self.files, self.kit, self.stage)
        alias = ("another/name", *self.files[-1][1:])
        with patch.object(art.subprocess, "run") as run, self.served_once_put(run):
            art.put([*self.files, alias], "https://art.test", "bucket", self.cache, self.stage)
        run.assert_called_once()

    def test_only_a_registered_release_can_be_fetched(self):
        self.kit.unlink()
        intake = studio_kit.intake
        with patch.object(intake, "fetch") as fetch, patch.object(intake, "read_rows", return_value={}) as records:
            with self.assertRaisesRegex(ValueError, "Supply"):
                studio_kit.cached(self.cache)
            fetch.assert_not_called()
            records.return_value = {"v": self.info}
            studio_kit.cached(self.cache)
            fetch.assert_called_once_with(self.cache, self.info)


if __name__ == "__main__":
    unittest.main()

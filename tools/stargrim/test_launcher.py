"""Offline tests of the launcher handoff. The checker never runs on unverified input."""

import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

if __package__:
    from . import launcher
else:
    import launcher


class LauncherTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.kit, self.target = root / "kit.zip", root / "preview"
        with ZipFile(self.kit, "w") as bundle:
            bundle.writestr("dist/art/test.png", "fixture")
            bundle.writestr("dist/index.html", "old shell")
            bundle.writestr("check.mjs", "fixture")
        data = self.kit.read_bytes()
        digest = patch.dict(launcher.KIT, bytes=str(len(data)), sha256=hashlib.sha256(data).hexdigest())
        digest.start()
        self.addCleanup(digest.stop)
        process = patch.object(launcher.subprocess, "run")
        self.run_checker = process.start()
        self.addCleanup(process.stop)

    def test_stage(self):
        launcher.stage(self.kit, self.target)
        self.assertEqual(self.run_checker.call_args.args[0], ["node", "check.mjs", "--sync"])
        self.assertEqual((self.target / "field.js").read_bytes(), (launcher.SOURCE.parent / "field.js").read_bytes())
        dist = self.target / "launcher"
        self.assertEqual((dist / "art/test.png").read_text(), "fixture")
        self.assertEqual((dist / "index.html").read_bytes(), (launcher.SOURCE / "index.html").read_bytes())
        self.assertTrue((dist / "connection.js").is_file())
        self.assertFalse((dist / "check.mjs").exists())

    def test_changed_archive(self):
        data = self.kit.read_bytes()
        self.kit.write_bytes(data[:-1] + bytes([data[-1] ^ 1]))
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            launcher.stage(self.kit, self.target)
        self.run_checker.assert_not_called()
        self.assertFalse(self.target.exists())

    def test_existing_folder(self):
        self.target.mkdir()
        with self.assertRaisesRegex(ValueError, "fresh"):
            launcher.stage(self.kit, self.target)
        self.run_checker.assert_not_called()

    def test_checkout(self):
        with self.assertRaisesRegex(ValueError, "outside"):
            launcher.stage(self.kit, launcher.ROOT / "generated" / "launcher-preview")
        self.run_checker.assert_not_called()

    def test_partial_build_stays_private(self):
        self.run_checker.side_effect = subprocess.CalledProcessError(1, "node")
        with self.assertRaises(subprocess.CalledProcessError):
            launcher.stage(self.kit, self.target)
        self.assertFalse(self.target.exists())


if __name__ == "__main__":
    unittest.main()

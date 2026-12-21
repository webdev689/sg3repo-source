"""Tests of derive.py: each deriver's files land under its own folder, unchanged files are left alone."""

from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive  # noqa: E402  pylint: disable=wrong-import-position


class DeriveTests(unittest.TestCase):
    def test_writes_each_file_under_its_deriver(self):
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder)
            makers = {"one": lambda _stage: {"a.bin": b"1", "deep/b.png": b"2"}, "two": lambda _stage: {"c.json": b"{}"}}
            with patch.object(derive, "derivers", return_value=makers):
                derive.derive(stage)
            self.assertEqual((stage / "derived/one/a.bin").read_bytes(), b"1")
            self.assertEqual((stage / "derived/one/deep/b.png").read_bytes(), b"2")
            self.assertEqual((stage / "derived/two/c.json").read_bytes(), b"{}")

    def test_only_derives_those_named(self):
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder)
            makers = {"one": lambda _stage: {"a.bin": b"1"}, "two": lambda _stage: {"c.json": b"{}"}}
            with patch.object(derive, "derivers", return_value=makers):
                derive.derive(stage, {"two"})
            self.assertFalse((stage / "derived/one").exists())
            self.assertTrue((stage / "derived/two/c.json").is_file())

    def test_refuses_a_name_no_deriver_has(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch.object(derive, "derivers", return_value={"one": lambda _stage: {}}):
                with self.assertRaises(SystemExit):
                    derive.derive(Path(folder), ["oen"])

    def test_refuses_a_file_outside_its_folder(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaises(ValueError):
                derive.write(Path(folder), "one", {"../escape.bin": b"x"})

    def test_leaves_an_unchanged_file_alone(self):
        with tempfile.TemporaryDirectory() as folder:
            stage = Path(folder)
            derive.write(stage, "one", {"a.bin": b"1"})
            target = stage / "derived/one/a.bin"
            before = target.stat().st_mtime_ns
            derive.write(stage, "one", {"a.bin": b"1"})
            self.assertEqual(target.stat().st_mtime_ns, before)


if __name__ == "__main__":
    unittest.main()

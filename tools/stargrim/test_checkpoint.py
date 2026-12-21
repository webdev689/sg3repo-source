"""An isolated release, including art outside Git. No network, cloud credentials or live branches."""

from contextlib import chdir
import hashlib
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import checkpoint as cp
else:
    import checkpoint as cp

HASH = hashlib.sha256(b"art").hexdigest()
ICON = f"  'field/icon': ['icon.png', '{HASH}', 3],"
ROW = f"1\tpouch.html\t3\t{HASH}\n"


class CheckpointTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "build"
        self.repo.mkdir()
        self.enterContext(chdir(self.repo))
        cp.git("init", "-q", "-b", "review")
        cp.git("config", "user.name", "Release test")
        cp.git("config", "user.email", "release@example.invalid")
        Path(cp.ART).parent.mkdir(parents=True)
        Path(cp.PACKS).parent.mkdir(parents=True)
        Path(cp.ART).write_text(ICON + "\n")
        Path(cp.PACKS).write_text("key\tvolume\tfile\tbytes\tsha256\ngear\t" + ROW)
        Path(cp.DELIVERY).write_text("volume\tfile\tbytes\tsha256\n" + ROW)
        Path(".gitignore").write_text("*.local\ntarget/\n")
        Path("frame.ts").write_text("original")
        self.commit("Base")
        self.plan = dict(id="field", base=cp.git("rev-parse", "HEAD"), files=["new pose.ts"],
                         requires=["frame.ts"], remove=[], packs=[], art=[])
        Path("new pose.ts").write_text("sprite")
        self.commit("Add pose")

    def commit(self, name):
        cp.git("add", "-A")
        cp.git("-c", "commit.gpgSign=false", "commit", "-qm", name)

    def test_clean_clone_rechecks_remote_and_detects_moved_branch(self):
        receipt = cp.snapshot(self.plan)
        copy = self.root / "copy"
        cp.git("clone", "-q", "--no-local", str(self.repo), str(copy))
        with chdir(copy):
            self.assertEqual(cp.verify(receipt, remote="review"), receipt)
            with self.assertRaisesRegex(ValueError, "differ"):
                cp.verify(dict(receipt, tree="0" * 40))
        Path("new pose.ts").write_text("newer")
        self.commit("Another revision")
        with chdir(copy), self.assertRaisesRegex(ValueError, "origin branch"):
            cp.verify(receipt, remote="review")

    def test_omitted_or_extra_work_cannot_pass(self):
        for change, message in [
            (dict(files=[]), "outside the plan"),
            (dict(files=["new pose.ts", "frame.ts"]), "absent from the diff"),
            (dict(requires=["missing.ts"]), "missing from the commit"),
            (dict(remove=["snapshot"]), "removals differ"),
            (dict(art=["missing"]), "Missing art keys"),
            (dict(packs=["missing"]), "Missing pack keys"),
        ]:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, message):
                cp.snapshot({**self.plan, **change})

    def test_dirty_index_untracked_and_ignored(self):
        for name in ["unsaved.ts", "item.local"]:
            Path(name).touch()
            with self.assertRaisesRegex(ValueError, name):
                cp.snapshot(self.plan)
            Path(name).unlink()
        Path("target").mkdir()
        Path("target/build").touch()
        cp.snapshot(self.plan)
        Path("frame.ts").write_text("pending")
        for staged in (False, True):
            if staged:
                cp.git("add", "frame.ts")
            with self.assertRaisesRegex(ValueError, "frame.ts"):
                cp.snapshot(self.plan)

    def test_rename_records_both_sides(self):
        Path("frame.ts").rename("renamed.ts")
        self.commit("Move")
        plan = dict(self.plan, remove=["frame.ts"], requires=[], files=["new pose.ts", "renamed.ts"])
        self.assertEqual(cp.snapshot(plan)["changed"], ["frame.ts", "new pose.ts", "renamed.ts"])

    def test_new_art_is_checked_even_without_explicit_keys(self):
        Path(cp.ART).write_text(ICON + "\n" + ICON.replace("field/icon", "field/other") + "\n")
        self.commit("Second use")
        self.plan["files"].append(cp.ART)
        with self.assertRaisesRegex(ValueError, "stage"):
            cp.snapshot(self.plan)
        (self.root / "icon.png").write_bytes(b"art")
        receipt = cp.snapshot(self.plan, stage=self.root)
        self.assertEqual(list(receipt["art"]), ["field/other"])
        (self.root / "icon.png").write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError, "field/other"):
            cp.verify(receipt, stage=self.root)

    def test_missing_or_corrupt_existing_pack_blocks_handoff(self):
        self.plan["packs"].append("gear")
        with self.assertRaises(FileNotFoundError):
            cp.snapshot(self.plan, cache=self.root)
        source = self.root / "pouch.html"
        source.write_bytes(b"art")
        receipt = cp.snapshot(self.plan, cache=self.root)
        self.assertEqual(receipt["packs"]["pack/gear"]["sha256"], HASH)
        source.write_bytes(b"old")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            cp.verify(receipt, cache=self.root)

    def test_delivery_and_pack_must_agree(self):
        self.plan["files"].append(cp.PACKS)
        Path(cp.PACKS).write_text(Path(cp.PACKS).read_text().replace(HASH, "0" * 64))
        self.commit("Conflicting source")
        with self.assertRaisesRegex(ValueError, "Conflicting delivery"):
            cp.snapshot(self.plan, cache=self.root)

    def test_changed_volume_needs_bytes_and_old_commit_cannot_be_verified(self):
        receipt = cp.snapshot(self.plan)
        with Path(cp.DELIVERY).open("a") as fp:
            fp.write(f"2\tsecond.zip\t3\t{HASH}\n")
        self.commit("Extra delivery")
        with self.assertRaisesRegex(ValueError, "outside the plan"):
            cp.verify(receipt)
        plan = dict(self.plan, files=["new pose.ts", cp.DELIVERY])
        with self.assertRaisesRegex(ValueError, "cache"):
            cp.snapshot(plan)
        (self.root / "second.zip").write_bytes(b"art")
        self.assertIn("volume/2", cp.snapshot(plan, cache=self.root)["packs"])

    def test_refuses_unpinned_base_and_no_diff(self):
        with self.assertRaisesRegex(ValueError, "base SHA"):
            cp.snapshot(dict(self.plan, base="HEAD"))
        with self.assertRaisesRegex(ValueError, "No changes"):
            cp.snapshot(dict(self.plan, base=cp.git("rev-parse", "HEAD")))

"""Offline checks for the reference pack intake."""

import hashlib
import io
from contextlib import ExitStack, redirect_stdout
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from zipfile import ZipFile, ZipInfo

if __package__:
    from . import intake
else:
    import intake


def archive(*members):
    data = io.BytesIO()
    with ZipFile(data, "w") as out:
        for name, content in members:
            out.writestr(name, content)
    return data.getvalue()


def record(name, data):
    return {"file": name, "bytes": str(len(data)), "sha256": hashlib.sha256(data).hexdigest()}


class IntakeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.cache, self.scratch, self.output = root / "cache", root / "temp", root / "output"
        self.cache.mkdir()
        self.scratch.mkdir()
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(redirect_stdout(io.StringIO()))
        blocked = patch.object(intake, "urlopen", side_effect=AssertionError("Unexpected fetch"))
        self.request = stack.enter_context(blocked)
        stack.enter_context(patch.object(intake.time, "sleep"))
        self.entry = "kit/Read me.md"
        self.content = archive((self.entry, b"guide"))
        self.item = record("example.zip", self.content)
        self.item.update(volume="1", entry=self.entry, purpose="Example")
        self.selection = {"sample": self.item}
        self.wrapped = archive((self.item["file"], self.content))
        self.delivery = record("Volume 1.zip", self.wrapped)
        self.raw = self.cache / self.item["file"]
        self.bundle = self.cache / self.delivery["file"]

    def locate(self, download=False):
        return intake.locate(self.cache, self.scratch, self.selection, {"1": self.delivery}, download)

    def test_supplied_pack_bypasses_fetch_and_stages(self):
        self.raw.write_bytes(self.content)
        found = self.locate(True)
        self.assertEqual(found, {"sample": self.raw})
        intake.stage(self.output, self.selection, found, False)
        self.assertEqual((self.output / "sample" / self.entry).read_bytes(), b"guide")
        self.assertIn("(sample/kit/Read%20me.md)", (self.output / "START.md").read_text(encoding="utf-8"))
        self.request.assert_not_called()

    def test_bad_local_pack_stays_untouched(self):
        for damage in [self.content[:-1], self.content + b"x", b"x" + self.content[1:]]:
            with self.subTest(size=len(damage)):
                self.raw.write_bytes(damage)
                with self.assertRaises(ValueError):
                    self.locate(True)
                self.assertEqual(self.raw.read_bytes(), damage)
        self.request.assert_not_called()

    def test_cached_volume_checks_outer_hash_first(self):
        self.bundle.write_bytes(b"x" + self.wrapped[1:])
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.locate(True)
        self.assertEqual(list(self.scratch.iterdir()), [])
        self.request.assert_not_called()

    def test_valid_volume_still_checks_inner_hash(self):
        bad = archive((self.raw.name, b"x" + self.content[1:]))
        self.bundle.write_bytes(bad)
        self.delivery = record(self.bundle.name, bad)
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.locate()

    def test_fetch_uses_pinned_release_and_reuses_cached_volume(self):
        self.request.side_effect = [io.BytesIO(self.wrapped)]
        self.assertEqual(self.locate(True)["sample"].read_bytes(), self.content)
        self.assertEqual(self.bundle.read_bytes(), self.wrapped)
        with tempfile.TemporaryDirectory() as other:
            self.scratch = Path(other)
            self.assertEqual(self.locate(True)["sample"].read_bytes(), self.content)
        self.request.assert_called_once_with(intake.RELEASE + "Volume%201.zip", timeout=120)

    def test_a_volume_held_elsewhere_is_fetched_from_there(self):
        self.request.side_effect = [io.BytesIO(self.wrapped)]
        with patch.dict(intake.ELSEWHERE, {self.delivery["file"]: "https://example.test/files/1/"}):
            self.locate(True)
        self.request.assert_called_once_with("https://example.test/files/1/Volume%201.zip", timeout=120)
        volumes = {row["file"] for row in intake.read_rows("delivery.tsv", "volume").values()}
        self.assertLessEqual(set(intake.ELSEWHERE), volumes)

    def test_ordnance_films_fetch_one_pinned_archive_and_work_offline_afterwards(self):
        pack = intake.read_rows("packs.tsv", "key")["ordnance-film"]
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        name = pack["file"]
        for field in ("file", "bytes", "sha256"):
            self.assertEqual(pack[field], volume[field])
        data = archive((pack["entry"], b"preview"))
        item = dict(pack, **record(name, data))
        self.request.side_effect = [io.BytesIO(data)]
        for fetch in (True, False):
            paths = intake.locate(self.cache, self.scratch, {"ordnance-film": item},
                                  {pack["volume"]: item}, fetch)
            self.assertEqual(paths["ordnance-film"].read_bytes(), data)
        self.request.assert_called_once()
        url = self.request.call_args.args[0]
        self.assertTrue(url.endswith("/ordnance/" + name))
        self.assertRegex(url, r"^https://raw\.githubusercontent\.com/webdev689/sg3repo-source/[a-f0-9]{40}/")

    def test_the_three_mastiff_previews_share_an_independent_verified_volume(self):
        packs = intake.read_rows("packs.tsv", "key")
        pack = packs["mastiff-film"]
        self.assertNotEqual(pack["volume"], packs["ordnance-film"]["volume"])
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        for field in ("file", "bytes", "sha256"):
            self.assertEqual(pack[field], volume[field])
        names = ["mastiffAuto.webm", "mastiffCannon.webm", "mastiffLauncher.webm"]
        self.assertIn(pack["entry"], names)
        data = archive(*[(name, name.encode()) for name in names])
        item = dict(pack, **record(pack["file"], data))
        self.request.side_effect = [io.BytesIO(data)]
        for fetch in (True, False):
            paths = intake.locate(self.cache, self.scratch, {"mastiff-film": item}, {pack["volume"]: item}, fetch)
            self.assertEqual(paths["mastiff-film"].read_bytes(), data)
        self.request.assert_called_once()
        url = self.request.call_args.args[0]
        self.assertTrue(url.endswith("/ordnance/" + pack["file"]))
        self.assertRegex(url, r"^https://raw\.githubusercontent\.com/webdev689/sg3repo-source/[a-f0-9]{40}/")

    def test_weapon_audio_stages_from_a_pinned_volume_and_reuses_the_cache(self):
        key = "weapon-audio-r1"
        pack = intake.read_rows("packs.tsv", "key")[key]
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        name = pack["file"]
        for field in ("file", "bytes", "sha256"):
            self.assertEqual(pack[field], volume[field])
        self.assertEqual(pack["entry"], "README.md")
        source, parts = intake.SPLIT[name]
        self.assertRegex(
            source, r"^https://raw\.githubusercontent\.com/webdev689/sg3repo-source/[a-f0-9]{40}/weapon-audio/$"
        )
        data = archive((pack["entry"], b"guide"), ("index.json", b"{}"))
        item = dict(pack, **record(name, data))
        self.request.side_effect = [io.BytesIO(data[i * len(data) // parts:(i + 1) * len(data) // parts])
                                    for i in range(parts)]
        for fetch in (True, False):
            paths = intake.locate(self.cache, self.scratch, {key: item}, {pack["volume"]: item}, fetch)
            self.assertEqual(paths[key].read_bytes(), data)
        self.assertEqual(self.request.call_count, parts)
        intake.stage(self.output, {key: item}, paths, False)
        self.assertEqual((self.output / key / "README.md").read_bytes(), b"guide")
        self.assertEqual((self.output / key / "index.json").read_bytes(), b"{}")

    def test_sfx_01_uses_the_approved_volume_from_a_pinned_media_commit(self):
        pack = intake.read_rows("packs.tsv", "key")["sfx-01"]
        self.assertEqual(pack["volume"], "26")
        self.assertEqual(pack["entry"], "Manifest.json")
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        for field in ("file", "bytes", "sha256"):
            self.assertEqual(pack[field], volume[field])
        source, parts = intake.SPLIT[pack["file"]]
        self.assertRegex(source, r"^https://raw\.githubusercontent\.com/webdev689/sg3repo-source/[a-f0-9]{40}/sfx-01/$")
        self.assertEqual(parts, 7)

    def test_a_split_pack_is_put_together_from_its_pinned_parts_and_shares_its_cache(self):
        for name, (source, parts) in intake.SPLIT.items():
            with self.subTest(name=name):
                whole = bytes(range(parts))
                row = record(name, whole)
                self.request.reset_mock()
                self.request.side_effect = [io.BytesIO(bytes([n])) for n in whole]
                self.assertEqual(intake.fetch(self.cache, row).read_bytes(), whole)
                self.assertEqual(intake.fetch(self.cache, row).read_bytes(), whole)
                self.assertEqual([c.args[0] for c in self.request.call_args_list],
                                 [f"{source}{name}.{n:02d}" for n in range(1, parts + 1)])

    def test_a_split_pack_with_a_short_long_or_wrong_part_is_refused_before_caching(self):
        for name, (_, parts) in intake.SPLIT.items():
            whole = [bytes([n]) for n in range(parts)]
            row = record(name, b"".join(whole))
            for case, last in (("short", b""), ("long", whole[-1] + b"x"), ("wrong", b"x")):
                with self.subTest(name=name, case=case):
                    self.request.side_effect = [io.BytesIO(part) for part in [*whole[:-1], last] * 4]
                    with self.assertRaises(ValueError):
                        intake.fetch(self.cache, row)
                    self.assertEqual(list(self.cache.iterdir()), [])

    def test_failed_download_is_never_cached(self):
        self.request.side_effect = [io.BytesIO(self.wrapped[:-1]) for _ in range(4)]
        with self.assertRaises(ValueError):
            self.locate(True)
        self.assertEqual(self.request.call_count, 4)
        self.assertEqual(list(self.cache.iterdir()), [])

    def test_a_download_cut_off_is_fetched_again(self):
        self.request.side_effect = [ConnectionResetError(), io.BytesIO(self.wrapped[:-1]), io.BytesIO(self.wrapped)]
        self.assertEqual(self.locate(True)["sample"].read_bytes(), self.content)
        self.assertEqual(self.bundle.read_bytes(), self.wrapped)

    def test_a_source_too_busy_three_times_is_waited_for(self):
        busy = HTTPError("https://example.test", 503, "Backend.max_conn reached", None, None)
        self.request.side_effect = [busy, busy, busy, io.BytesIO(self.wrapped)]
        self.assertEqual(self.locate(True)["sample"].read_bytes(), self.content)
        self.assertGreaterEqual(sum(call.args[0] for call in intake.time.sleep.call_args_list), 60)

    def test_missing_pack_requires_explicit_fetch(self):
        with self.assertRaisesRegex(ValueError, "Missing"):
            self.locate()
        self.request.assert_not_called()

    def test_refuses_unsafe_entries_and_discards_partial_stage(self):
        link = ZipInfo("kit/link")
        link.create_system = 3
        link.external_attr = 0o120777 << 16
        for member in ["../escape", "/absolute", "kit/../../escape", "C:/root", r"kit\file", link]:
            with self.subTest(member=member):
                self.raw.write_bytes(archive((self.entry, b"guide"), (member, b"target")))
                with self.assertRaises(ValueError):
                    intake.stage(self.output, self.selection, {"sample": self.raw}, False)
                self.assertFalse(self.output.exists())

    def test_existing_stage_is_not_replaced(self):
        self.raw.write_bytes(self.content)
        self.output.mkdir()
        sentinel = self.output / "START.md"
        sentinel.write_bytes(b"my notes")
        with self.assertRaises(ValueError):
            intake.stage(self.output, self.selection, self.locate(), False)
        self.assertEqual(sentinel.read_bytes(), b"my notes")

    def test_no_publication_when_entry_is_missing(self):
        self.raw.write_bytes(archive(("other", b"unexpected")))
        with self.assertRaisesRegex(ValueError, "Missing entry"):
            intake.stage(self.output, self.selection, {"sample": self.raw}, False)
        self.assertFalse(self.output.exists())

    def test_pack_and_delivery_tables_agree(self):
        packs = intake.read_rows("packs.tsv", "key")
        volumes = intake.read_rows("delivery.tsv", "volume")
        self.assertEqual({p["volume"] for p in packs.values()}, set(volumes))
        self.assertEqual(len({p["file"] for p in packs.values()}), len(packs))
        self.assertEqual(len({v["file"] for v in volumes.values()}), len(volumes))
        self.assertEqual(intake.safe_name(packs["mission"]["entry"]).parts[0], intake.MISSION)
        for key, row in packs.items():
            with self.subTest(pack=key):
                self.assertEqual(intake.safe_name(key).name, key)
                intake.safe_name(row["entry"])
                volume = volumes[row["volume"]]
                if volume["file"] == row["file"]:
                    self.assertEqual(volume["sha256"], row["sha256"])
                    self.assertEqual(volume["bytes"], row["bytes"])
                else:
                    self.assertEqual(Path(volume["file"]).suffix, ".zip")
                self.assertTrue(row["purpose"].strip())


if __name__ == "__main__":
    unittest.main()

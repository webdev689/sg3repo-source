"""Validate the client-facing streams of falls without staging the private rig."""

from hashlib import sha256
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest
from unittest import mock
import zlib

if __package__:
    from . import derive
else:
    import derive


class AftermathTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kit = derive.modules()["aftermath"]

    def test_one_span_can_move_and_then_disappear(self):
        empty = bytes(4)
        ink = bytes.fromhex("981a24ff52627380")
        cells = (empty + ink + empty, ink + empty * 2, empty * 4)
        raw = zlib.decompress(self.kit.pack(map(self.kit.spans, cells), extra=b"rig2"))
        self.assertEqual(struct.unpack_from("<4sII4s", raw), (b"DOR2", 3, 4, b"rig2"))
        self.assertEqual(struct.unpack_from("<4I", raw, 16), (0, 1, 2, 2))
        self.assertEqual(struct.unpack_from("<HHIHHI", raw, 32), (1, 2, 0, 0, 2, 0))
        self.assertEqual(raw[48:], ink)

    def test_anchors_follow_the_room_pose_table(self):
        samples = self.kit.anchors()
        self.assertEqual(len(samples), 4 * 8 * 29 * 22)
        self.assertEqual(samples[:6], bytes((128, 42, 128, 55, 128, 62)))

    def test_every_faction_falls_with_and_without_blood(self):
        def ranked(job):
            _, faction, gore, clip, take = job
            mark = struct.pack("<BBBB", len(faction), take, gore, 255)
            return [[[(ord(clip), mark)]], [[(0, mark)]]]

        class Pool:
            """The jobs one after another, in this process."""
            __enter__ = lambda self: self
            __exit__ = lambda *_: None
            map = staticmethod(map)

        with mock.patch.multiple(self.kit, SHORT=("a",), LONG=("z",), ProcessPoolExecutor=Pool, ranked=ranked,
                                 masks=lambda _: b"", anchors=lambda: b"rig2", checked=lambda _: None), \
                mock.patch.object(self.kit.soldier_kit, "looks", lambda _faction: [1]):
            files = self.kit.derive(Path("stage"))
        kinds = [f"{part}{kind}" for part in ("", "-ranks") for kind in ("", "-clean")]
        factions = [faction.lower() for faction in self.kit.soldier_kit.FACTIONS]
        self.assertEqual(sorted(files), sorted(f"{name}{kind}.bin" for name in factions for kind in kinds))

        def cells(name):
            return struct.unpack_from("<4sII", zlib.decompress(files[name]))
        for name in factions:
            self.assertEqual(cells(f"{name}.bin"), (b"DOR2", 2, 4))
            self.assertNotEqual(files[f"{name}.bin"], files[f"{name}-clean.bin"])
            # Dorset's look in its later takes, and the kit's own soldier in them.
            self.assertEqual(cells(f"{name}-ranks.bin")[1], 2 + 2 * 2 if name == "dorset" else 2)

    def test_a_look_holds_only_what_it_changes_and_marks_what_it_removes(self):
        red, blue, gone = bytes.fromhex("981a24ff"), bytes.fromhex("102080ff"), bytes(4)
        base = red + red + gone + red + red
        look = red + blue + gone + gone + red
        self.assertEqual(self.kit.dressed(base, look), [(1, blue), (3, self.kit.CLEAR)])
        self.assertEqual(self.kit.dressed(base, base), [])

    def test_ranks_are_the_later_takes_of_the_first_soldier_then_each_look_in_every_take(self):
        jobs = [(clip, take) for take in (0, 1, 2) for clip in (("a", "b") if take else ("a", "b", "z"))]
        falls = [((clip, take), [[f"{who}{clip}{take}"] for who in "012"]) for clip, take in jobs]
        own = [f"0{clip}{take}" for clip, take in jobs if take]
        worn = [f"{look}{clip}{take}" for look in "12" for clip, take in jobs]
        self.assertEqual(list(self.kit.ranks(falls, 2)), own + worn)

    def test_changed_painter_is_refused_before_execution(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "arms.cjs"
            digest = sha256(b"original").hexdigest()
            path.write_bytes(b"original")
            self.assertEqual(self.kit.soldier_kit.checked(path, digest), b"original")
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Unexpected soldier source"):
                self.kit.soldier_kit.checked(path, digest)


if __name__ == "__main__":
    unittest.main()

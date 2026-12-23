"""Validate the client-facing Dorset stream without staging the private rig."""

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

    def test_the_falls_are_drawn_again_without_blood(self):
        drawn = []

        def frames(_stage, gore=True):
            drawn.append(gore)
            yield bytes(4) if gore else bytes.fromhex("52627380")

        def ranks(_stage, gore, _pool):
            yield [(0, bytes(4) if gore else bytes.fromhex("52627380"))]

        with mock.patch.multiple(self.kit, frames=frames, ranks=ranks, masks=lambda _stage: b""):
            files = self.kit.derive(Path("stage"))
        self.assertEqual(drawn, [True, False])
        names = ["dorset-clean.bin", "dorset-ranks-clean.bin", "dorset-ranks.bin", "dorset.bin"]
        self.assertEqual(sorted(files), names)
        self.assertNotEqual(files["dorset.bin"], files["dorset-clean.bin"])
        self.assertNotEqual(files["dorset-ranks.bin"], files["dorset-ranks-clean.bin"])

    def test_a_look_holds_only_what_it_changes_and_marks_what_it_removes(self):
        red, blue, gone = bytes.fromhex("981a24ff"), bytes.fromhex("102080ff"), bytes(4)
        base = red + red + gone + red + red
        look = red + blue + gone + gone + red
        self.assertEqual(self.kit.dressed(base, look), [(1, blue), (3, self.kit.CLEAR)])
        self.assertEqual(self.kit.dressed(base, base), [])

    def test_ranks_are_the_later_takes_of_the_kit_then_each_look_in_every_take(self):
        def frames(_stage, clips, _gore, look, take):
            for clip in clips:
                yield struct.pack("<HBB", 1 + 100 * take + 10 * (look or 0) + ord(clip), 0, 255)

        jobs = mock.Mock(map=lambda work, jobs: map(work, jobs))
        short, long = ("a", "b"), ("z",)
        with mock.patch.multiple(self.kit, SHORT=short, LONG=long), \
                mock.patch.multiple(self.kit.dorset_drop, frames=frames, looks=lambda: [1, 2]):
            cells = [struct.unpack("<HBB", run[1])[0] for cell in self.kit.ranks("stage", True, jobs) for run in cell]
        own = [1 + 100 * take + ord(clip) for take in (1, 2) for clip in short]
        worn = [
            1 + 100 * take + 10 * look + ord(clip)
            for look in (1, 2) for take in (0, 1, 2) for clip in (short if take else short + long)
        ]
        self.assertEqual(cells, own + worn)

    def test_changed_painter_is_refused_before_execution(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "arms.cjs"
            digest = sha256(b"original").hexdigest()
            path.write_bytes(b"original")
            self.assertEqual(self.kit.dorset_drop.checked(path, digest), b"original")
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Unexpected Dorset source"):
                self.kit.dorset_drop.checked(path, digest)


if __name__ == "__main__":
    unittest.main()

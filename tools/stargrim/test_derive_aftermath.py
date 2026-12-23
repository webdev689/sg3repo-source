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
        raw = zlib.decompress(self.kit.pack(cells, extra=b"rig2"))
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

        with mock.patch.multiple(self.kit, frames=frames, masks=lambda _stage: b""):
            files = self.kit.derive(Path("stage"))
        self.assertEqual((sorted(files), drawn), (["dorset-clean.bin", "dorset.bin"], [True, False]))
        self.assertNotEqual(files["dorset.bin"], files["dorset-clean.bin"])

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

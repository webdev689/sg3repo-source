"""The v13 exterior keeps the light and UV bake, turret joints and four independent wheel batches, and the cabin is all
that it leaves out."""

import gzip
import json
from pathlib import Path
import struct
import tempfile
import unittest

if __package__:
    from . import derive_panther as panther
else:
    import derive_panther as panther


class PantherTests(unittest.TestCase):
    def setUp(self):
        # Three body triangles, of which the first is the cabin, the next has
        # a corner outside it and the last is the dash's speed. One vertex
        # shared between glass and body must survive.
        points = [(0, 9000, 0), (0, 9500, 500), (750, 10500, 0), (9400, 9500, 200),
                  (3800, 16500, -14500)]
        self.rows = [struct.pack("<3h2H4B3bx", *p, 1234, 50123, 90, 110, 130, i, -1, 2, -3)
                     for i, p in enumerate(points)]
        self.rows += [struct.pack("<3h2H4B3bx", x, 9000, 0, u, v, 9, 9, 9, 1, 0, 0, 1)
                      for x, u, v in ((0, 34950, 25474), (100, 46201, 25474), (100, 46201, 28670))]
        source = b"".join(self.rows)
        indices = [0, 1, 2, 2, 1, 3, 5, 6, 7, 3, 4, 1]
        self.parts = ("Turret", "TurretBarrel", "WheelFL", "WheelFR", "WheelRL", "WheelRR")
        offsets = {"body": [0, 9], "glass": [9, 3]}
        self.inside = ("Steering", "LooseFL", "LooseFR", "LooseRL", "LooseRR")
        for i, name in enumerate(self.parts + self.inside):
            offsets[name] = [len(indices), 3]
            indices.extend([1, 2, 3] if i % 2 == 0 else [4, 3, 2])
        self.meta = {"split": len(source), "offsets": offsets}
        self.data = source + struct.pack(f"<{len(indices)}I", *indices)

    def test_reindex_merge_glazing_and_preserve_joint_order(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root) / "vehicle/valley/assets/truck"
            folder.mkdir(parents=True)
            (folder / "panther.json").write_text(json.dumps(self.meta))
            (folder / "panther.gz").write_bytes(gzip.compress(self.data))
            (folder / "crew.gz").write_bytes(b"crew")
            (folder / "dash.gz").write_bytes(b"dash")
            result = panther.derive(Path(root))
        self.assertEqual(set(result), {"exterior.bin", "cabin.bin", "crew.bin", "speed.bin"})
        self.assertEqual((result["crew.bin"], result["speed.bin"]), (b"crew", b"dash"))
        data = result["exterior.bin"]
        self.assertEqual(struct.unpack_from("<4s8I", data), (b"PN13", 4, 6, 3, 3, 3, 3, 3, 3))
        self.assertEqual(data[36:92], b"".join(self.rows[i][:14] for i in (2, 1, 3, 4)))
        self.assertEqual(struct.unpack("<24H", data[92:]), (0, 1, 2, 2, 3, 1) + (1, 0, 2, 3, 2, 0) * 3)
        self.assertEqual(data, panther.pack(self.data, self.meta))

    def test_the_cabin_is_what_the_exterior_leaves_out(self):
        data = panther.pack_cabin(self.data, self.meta)
        self.assertEqual(struct.unpack_from("<4s9I", data), (b"PC13", 8, 3, 3, 3, 3, 3, 3, 3, 3))
        # The cabin's own face comes first, then the glass, and the speed's last.
        self.assertEqual(data[40:82], b"".join(self.rows[i][:14] for i in (0, 1, 2)))
        self.assertEqual(data[40 + 5 * 14:40 + 8 * 14], b"".join(self.rows[i][:14] for i in (5, 6, 7)))
        self.assertEqual(struct.unpack("<3H", data[-6:]), (5, 6, 7))

    def test_a_panther_with_no_cabin(self):
        self.meta["offsets"]["body"] = [3, 3]
        with self.assertRaisesRegex(ValueError, "No Panther cabin"):
            panther.pack_cabin(self.data, self.meta)

    def test_truncated_or_misaligned_mesh(self):
        for split in (0, 1, len(self.data) + 100):
            with self.subTest(split=split), self.assertRaisesRegex(ValueError, "layout"):
                panther.pack(self.data, {**self.meta, "split": split})
        with self.assertRaisesRegex(ValueError, "layout"):
            panther.pack(self.data[:-1], self.meta)

    def test_out_of_range_or_partial_batch(self):
        for batch in ([-1, 3], [0, 0], [0, 2], [99, 3]):
            self.meta["offsets"]["TurretBarrel"] = batch
            with self.subTest(batch=batch), self.assertRaisesRegex(ValueError, "batch TurretBarrel"):
                panther.pack(self.data, self.meta)

    def test_indices_cannot_reach_into_the_index_buffer(self):
        with self.assertRaisesRegex(ValueError, "vertex"):
            panther.pack_cabin(self.data[:-4] + struct.pack("<I", len(self.rows)), self.meta)


if __name__ == "__main__":
    unittest.main()

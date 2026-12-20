"""The v13 exterior keeps the light and UV bake, turret joints and four independent wheel batches."""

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
        # Two body triangles share an edge. Only the first is wholly inside
        # the cabin. One vertex shared between glass and body must survive.
        points = [(0, 9000, 0), (0, 9500, 500), (750, 10500, 0), (9400, 9500, 200),
                  (3800, 16500, -14500)]
        self.rows = [struct.pack("<3h2H4B3bx", *p, 1234, 50123, 90, 110, 130, i, -1, 2, -3)
                     for i, p in enumerate(points)]
        source = b"".join(self.rows)
        indices = [0, 1, 2, 2, 1, 3, 3, 4, 1]
        self.parts = ("Turret", "TurretBarrel", "WheelFL", "WheelFR", "WheelRL", "WheelRR")
        offsets = {"body": [0, 6], "glass": [6, 3]}
        for i, name in enumerate(self.parts):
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
            result = panther.derive(Path(root))
        self.assertEqual(set(result), {"exterior.bin"})
        data = result["exterior.bin"]
        self.assertEqual(struct.unpack_from("<4s8I", data), (b"PN13", 4, 6, 3, 3, 3, 3, 3, 3))
        self.assertEqual(data[36:92], b"".join(self.rows[i][:14] for i in (2, 1, 3, 4)))
        self.assertEqual(struct.unpack("<24H", data[92:]), (0, 1, 2, 2, 3, 1) + (1, 0, 2, 3, 2, 0) * 3)
        self.assertEqual(data, panther.pack(self.data, self.meta))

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
            panther.pack(self.data[:-4] + struct.pack("<I", len(self.rows)), self.meta)


if __name__ == "__main__":
    unittest.main()

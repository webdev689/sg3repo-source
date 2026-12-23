"""Dorset's standing soldiers have the same directional rows and pivot as their falls."""

from hashlib import sha256
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_soldier as soldier  # noqa: E402  pylint: disable=wrong-import-position
import dorset_drop  # noqa: E402  pylint: disable=wrong-import-position


# A one-pixel marker at the boot pivot identifies its pose in the resulting pack.
RIG = b"""
const strips = {Raise: {frames: 2}, Reload: {frames: 3}};
module.exports = {
  catalog: {items: {Longwatch: {clips: strips}}},
  character(id, look) {
    if (id !== 'Longwatch' || look.helmet !== 5 || look.tone !== 1) throw Error('Wrong kit');
    return (name,frame,d) => ({anchor: [[40+d, frame]], marker: [strips[name].frames,frame,d,255]});
  },
  rgba({marker}) {
    const pixels = new Uint8Array(96*80*4);
    pixels.set(marker, (72*96+48)*4);
    return pixels;
  },
};
"""
LOOK = {"look": "eclipse", "class": "Scout", "gun": "Longwatch", "helmet": 5, "tone": 1, "hair": 0}


class DeriveSoldierTests(unittest.TestCase):
    def test_changed_kit_is_rejected_before_launch(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / dorset_drop.SOURCE
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.object(soldier.subprocess, "check_output") as render:
                with self.assertRaisesRegex(ValueError, "Unexpected Dorset source"):
                    soldier.derive(Path(tmp))
                render.assert_not_called()

    def test_native_foot_pivot_and_barrel_in_every_cell_and_direction(self):
        clips = {"Raise": 2, "Reload": 3}
        swing = bytes(soldier.BLADE * 8 * soldier.CELL)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / dorset_drop.SOURCE
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.object(dorset_drop, "SHA256", sha256(RIG).hexdigest()), \
                    patch.object(dorset_drop, "looks", return_value=[LOOK]), \
                    patch.multiple(soldier, FRAMES=clips, blades=lambda *_: swing):
                result = soldier.derive(Path(tmp))
        self.assertEqual(set(result), {"dorset.bin"})
        raw = zlib.decompress(result["dorset.bin"])
        cells = (5 + soldier.BLADE) * 8
        self.assertEqual(struct.unpack_from("<4sII", raw), (b"DOR2", cells, 2 * cells))
        index = 12 + 2 * cells
        refs = index + 4 * (cells + 1)
        ink = refs + 8 * 5 * 8
        cell = 0
        for count in clips.values():
            for frame in range(count):
                for direction in range(8):
                    self.assertEqual(tuple(raw[12 + 2 * cell:14 + 2 * cell]), (40 + direction, frame))
                    first, = struct.unpack_from("<I", raw, index + 4 * cell)
                    pixel, length, colour = struct.unpack_from("<HHI", raw, refs + 8 * first)
                    self.assertEqual((pixel, length), (72 * 96 + 48, 1))
                    marker = raw[ink + 4 * colour:ink + 4 * colour + 4]
                    self.assertEqual(marker, bytes((count, frame, direction, 255)))
                    cell += 1

    def test_every_look_names_a_class_and_a_gun_the_page_fields(self):
        looks = dorset_drop.looks()
        guns = {"Light": "Sentry", "Heavy": "Bulwark", "Scout": "Longwatch"}
        self.assertEqual({look["class"]: look["gun"] for look in looks}, guns)
        self.assertTrue(all(guns[look["class"]] == look["gun"] for look in looks))
        self.assertEqual(len({look["helmet"] for look in looks}), len(looks))


if __name__ == "__main__":
    unittest.main()

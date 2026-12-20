"""Dorset's six standing clips have the same directional rows and pivot as its falls."""

from hashlib import sha256
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_soldier as sentry  # noqa: E402  pylint: disable=wrong-import-position


# A one-pixel marker at the boot pivot identifies its pose in the resulting PNG.
RIG = b"""
const clips = {Raise: {frames: 2}, Reload: {frames: 3}};
module.exports = {
  catalog: {items: {Sentry: {clips}}},
  character(id, look) {
    if (id !== 'Sentry' || look.helmet !== 4 || look.tone !== 1) throw Error('Wrong kit');
    return (name,frame,d) => [clips[name].frames,frame,d,255];
  },
  rgba(marker) {
    const pixels = new Uint8Array(96*80*4);
    pixels.set(marker, (72*96+48)*4);
    return pixels;
  },
};
"""


class DeriveSoldierTests(unittest.TestCase):
    def test_changed_kit_is_rejected_before_launch(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / sentry.SOURCE
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.object(sentry.subprocess, 'check_output') as render:
                with self.assertRaisesRegex(ValueError, "original Bastion"):
                    sentry.derive(Path(tmp))
                render.assert_not_called()

    def test_native_foot_pivot_in_every_cell_and_direction(self):
        clips = {"Raise": 2, "Reload": 3}
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / sentry.SOURCE
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.multiple(sentry, SHA256=sha256(RIG).hexdigest(), FRAMES=clips):
                result = sentry.derive(Path(tmp))
        self.assertEqual(set(result), {"Raise.png", "Reload.png"})
        for name, count in clips.items():
            image = result[name + ".png"]
            self.assertTrue(image.startswith(sentry.PNG))
            self.assertEqual(struct.unpack_from(">II", image, 16), (768, 80 * count))
            size, = struct.unpack_from(">I", image, 33)
            pixels = zlib.decompress(image[41:41 + size])
            for frame in range(count):
                row = (frame * 80 + 72) * (768 * 4 + 1)
                for direction in range(8):
                    i = row + 1 + (96 * direction + 48) * 4
                    self.assertEqual(pixels[i:i + 4], bytes((count, frame, direction, 255)))

"""Standing soldiers have the same directional rows and pivot as their falls, whichever faction they are of."""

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
import soldier_kit  # noqa: E402  pylint: disable=wrong-import-position


# A one-pixel marker at the boot pivot identifies its pose in the resulting pack.
RIG = b"""
const strips = {Raise: {ms: [20,20]}, Reload: {ms: [30,30,60]}};
module.exports = {
  catalog: {items: {Longwatch: {clips: strips}}},
  character(id, look) {
    if (id !== 'Longwatch' || look.helmet !== 5 || look.tone !== 1) throw Error('Wrong kit');
    return (name,frame,d) => ({anchor: [[40+d, frame]], marker: [strips[name].ms.length,frame,d,255]});
  },
  rgba({marker}) {
    const pixels = new Uint8Array(96*80*4);
    pixels.set(marker, (72*96+48)*4);
    return pixels;
  },
};
"""
LOOK = {"faction": "Dorset", "look": "eclipse", "class": "Scout", "gun": "Longwatch", "helmet": 5, "tone": 1, "hair": 0}


class DeriveSoldierTests(unittest.TestCase):
    def draw(self, faction, clips, clock):
        """The one look's pack: where its barrel is and its marker, in every cell."""
        swing = bytes(soldier.BLADE * 8 * soldier.CELL)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / soldier_kit.SOURCE.format(faction)
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.dict(soldier_kit.SHA256, {faction: sha256(RIG).hexdigest()}), \
                    patch.object(soldier_kit, "looks", return_value=[{**LOOK, "faction": faction}]), \
                    patch.multiple(soldier, FRAMES=clips, blades=lambda *_: swing):
                raw = zlib.decompress(soldier.soldiers((Path(tmp), faction, {"Scout": clock})))
        drawn = 8 * sum(clips.values())
        cells = drawn + 8 * soldier.BLADE
        self.assertEqual(struct.unpack_from("<4sII", raw), (b"DOR2", cells, 2 * cells))
        index = 12 + 2 * cells
        refs = index + 4 * (cells + 1)
        ink = refs + 8 * drawn
        for cell in range(drawn):
            first, = struct.unpack_from("<I", raw, index + 4 * cell)
            pixel, length, colour = struct.unpack_from("<HHI", raw, refs + 8 * first)
            self.assertEqual((pixel, length), (72 * 96 + 48, 1))
            yield tuple(raw[12 + 2 * cell:14 + 2 * cell]), raw[ink + 4 * colour:ink + 4 * colour + 4]

    def test_changed_kit_is_rejected_before_launch(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / soldier_kit.SOURCE.format("Dorset")
            source.parent.mkdir(parents=True)
            source.write_bytes(RIG)
            with patch.object(soldier.subprocess, "check_output") as render:
                with self.assertRaisesRegex(ValueError, "Unexpected soldier source"):
                    soldier.derive(Path(tmp))
                render.assert_not_called()

    def test_native_foot_pivot_and_barrel_in_every_cell_and_direction(self):
        clips = {"Raise": 2, "Reload": 3}
        expected = [((40 + d, frame), bytes((count, frame, d, 255)))
                    for count in clips.values() for frame in range(count) for d in range(8)]
        self.assertEqual(list(self.draw("Dorset", clips, {})), expected)

    def test_another_faction_s_strip_is_put_to_dorset_s_exposures(self):
        # Four even exposures of a clip whose last frame takes up its second half.
        drawn = list(self.draw("Jovian", {"Reload": 4}, {"Reload": [10, 10, 10, 10]}))
        self.assertEqual([marker[1] for _, marker in drawn[::8]], [0, 1, 2, 2])

    def test_every_look_names_a_class_and_its_faction_s_gun_for_it(self):
        guns = {
            "Crimson": {"Light": "Claret", "Heavy": "Sanguine", "Scout": "Rouge"},
            "Jovian": {"Light": "Horizon", "Heavy": "Firmament", "Scout": "Oracle"},
            "Saturnian": {"Light": "Furrow", "Heavy": "Thresher", "Scout": "Solstice"},
            "Dorset": {"Light": "Sentry", "Heavy": "Bulwark", "Scout": "Longwatch"},
        }
        for faction in soldier_kit.FACTIONS:
            looks = soldier_kit.looks(faction)
            # The page has one table of looks for all four (`soldierLooks.ts`).
            self.assertEqual([look["class"] for look in looks], ["Light"] * 3 + ["Heavy"] * 2 + ["Scout"])
            self.assertTrue(all(guns[faction][look["class"]] == look["gun"] for look in looks))
            self.assertEqual(len({look["helmet"] for look in looks}), len(looks))


if __name__ == "__main__":
    unittest.main()

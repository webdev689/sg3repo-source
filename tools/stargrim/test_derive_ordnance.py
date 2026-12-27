"""The ordnance weapons' pictures hold together: every one lies on its sheet, in both kinds of hand, with its marks, and
the soldier's own drawings have every colour known, every row whole and the bore through the rig's own muzzle point. The
renderers those are put in need the staged packs, so `art.py` checks them."""

import json
import struct
import subprocess
import unittest
import zlib

if __package__:
    from . import derive_ordnance as ordnance, ordnance_soldier as soldier
else:
    import derive_ordnance as ordnance
    import ordnance_soldier as soldier


def node(script, *args):
    done = subprocess.run(["node", "--permission", "--input-type=commonjs", "-", *args], input=script.encode(),
                          stdout=subprocess.PIPE, check=True)
    return json.loads(done.stdout)


class OrdnanceTests(unittest.TestCase):
    def test_a_weapon_is_drawn_whole_with_its_bore_on_the_muzzle_point(self):
        script = soldier.cels() + """
const steel = '012345678'.split('').map(Number), ink = ORDNANCE.paint(steel), unknown = new Set(), out = {};
const canvas = () => {
  const px = new Map();
  return [px, (x, y, c) => {
    if (c === '.') return;
    if (ink[c] === undefined) unknown.add(c);
    px.set(Math.round(x) + ',' + Math.round(y), c);
  }];
};
const L = ORDNANCE.long;
for (const d of [0, 2, 4]) {
  const [px, dot] = canvas();
  ORDNANCE.show(d, 1, L, d === 2 ? 35 : 8, true, (i) => i, () => 0, () => 0, dot);
  out[d] = [px.has(L + ',0'), Math.max(...[...px.keys()].map((k) => +k.split(',')[0])) >= L];
}
const [slung, dot] = canvas();
ORDNANCE.mount({ x: 48, y: 40, d: 4, lean: 0 }, dot);
for (const full of [true, false]) for (const shape of [0, 1, 2, 3]) {
  const rows = ORDNANCE.load(shape, full);
  if (new Set(rows.map((r) => r.length)).size > 1) unknown.add('uneven load');
  rows.forEach((r) => [...r].forEach((c) => canvas()[1](0, 0, c)));
}
for (const rows of [ORDNANCE.side, ORDNANCE.turned])
  if (new Set(rows.map((r) => r.length)).size > 1) unknown.add('uneven side');
console.log(JSON.stringify({ out, unknown: [...unknown], slung: slung.size, kick: ORDNANCE.kick.length }));
"""
        for gun in soldier.GUNS:
            with self.subTest(gun):
                drawn = node(script, "Crimson/Gatling", gun)
                self.assertEqual(drawn["unknown"], [])
                self.assertEqual(set(map(tuple, drawn["out"].values())), {(True, True)})
                self.assertGreater(drawn["slung"], 100)
                self.assertEqual(drawn["kick"], 8)

    def test_a_renderer_that_changed_is_refused(self):
        self.assertEqual(soldier.swap("one two", [("one", "1")]), "1 two")
        for source in ("two", "one one"):
            with self.assertRaises(ValueError):
                soldier.swap(source, [("one", "1")])

    def test_every_picture_lies_on_the_sheet_with_its_marks(self):
        data = zlib.decompress(ordnance.arms())
        start = struct.unpack("<I", data[:4])[0]
        table = json.loads(data[4:start])
        wide, high = table["page"]
        planes = [data[start + wide * high * k:start + wide * high * (k + 1)] for k in range(3)]
        self.assertEqual(set(table["guns"]), set(ordnance.WEAPONS))
        self.assertTrue(all(len(row.split()) == 16 for row in table["ramp"] + table["hands"]))
        for name, gun in table["guns"].items():
            views = {"ready", "aim", *(f"load{n}" for n in range(len(gun["ms"])))}
            self.assertEqual(set(gun["ports"]), views)
            self.assertIn(gun["full"], range(len(gun["ms"])))
            self.assertEqual(set(gun["cels"]["skin"]), set(gun["cels"]["steel"]))
            for hand, cels in gun["cels"].items():
                self.assertLessEqual(views, set(cels))
                for cel, (x, y, w, h, _, _) in cels.items():
                    with self.subTest(gun=name, hand=hand, cel=cel):
                        self.assertTrue(0 <= x and x + w <= wide and 0 <= y and y + h <= high)
                        inside = [at + i for at in range(y * wide + x, (y + h) * wide + x, wide) for i in range(w)]
                        drawn = [at for at in inside if planes[2][at] != 255]
                        self.assertTrue(drawn)
                        self.assertTrue(all(planes[0][at] >> 4 < 12 and planes[2][at] < 16 for at in drawn))

    def test_the_inventory_pictures_are_whole(self):
        views = {name: (wide, high, len(pixels)) for name, wide, high, pixels in ordnance.side_views()}
        self.assertTrue(all(size == wide * high * 4 for wide, high, size in views.values()))
        for name in ordnance.WEAPONS:
            self.assertEqual([views[name][:2], views[f"{name}Small"][:2]], [(128, 56), (64, 28)])
        self.assertLessEqual({f"Pack{lamps}" for lamps in range(5)}, set(views))


if __name__ == "__main__":
    unittest.main()

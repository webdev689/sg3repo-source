"""The ordnance weapons' drawings hold together: every colour is known, every row is whole, and the bore runs through
the rig's own muzzle point. The models and the renderers they are put in need the staged packs, so `art.py` checks
those."""

import json
from pathlib import Path
import subprocess
import unittest

if __package__:
    from . import derive_ordnance as ordnance, ordnance_soldier as soldier
else:
    import derive_ordnance as ordnance
    import ordnance_soldier as soldier

HERE = Path(__file__).resolve().parent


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

    def test_the_inventory_pictures_are_whole(self):
        blocks = (HERE / "ordnance_icons.txt").read_text(encoding="utf-8").strip().split("\n\n")
        titles = [block.split("\n")[0] for block in blocks]
        self.assertEqual(titles, [f"{gun}{size}" for gun in soldier.GUNS for size in (" 128 56", "Small 64 28")])
        for title, block in zip(titles, blocks):
            _, wide, high = title.split()
            rows = block.split("\n")[2:]
            self.assertEqual((len(rows), {len(row) for row in rows}), (int(high), {int(wide)}))

    def test_every_script_of_the_recipe_is_there(self):
        self.assertTrue(all((HERE / f"ordnance_{name}.cjs.in").is_file() for name in ordnance.SCRIPTS))


if __name__ == "__main__":
    unittest.main()

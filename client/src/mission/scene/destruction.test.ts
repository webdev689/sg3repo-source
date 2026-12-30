import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthOf, debrisAt } from './destruction.ts';
import { cutsInto } from './fragments.ts';

test('overlapping blasts stop at basal rock, slope smoothly up to undisturbed soil', () => {
  const cut = { x: -7, z: -96, radius: 2, depth: 0.36 };
  assert.equal(depthOf([cut, cut], -7, -96), 0.36);
  assert.equal(depthOf([cut], -5, -96), 0);
  assert.equal(depthOf([cut], -6, -96), 0.36 * 0.75 * 0.75);
});
// The rules' own test in `destruction.rs` has the same three cuts and figures.
test('a bomb’s crater and a furrow are drawn as deep as the rules dig them', () => {
  const cuts = [
    { x: 10, z: -20, radius: 4, depth: 1.1, lip: 0.4 },
    { x: 13, z: -23, tx: 19, tz: -31, radius: 0.8, depth: 0.3, lip: 0.12 },
    { x: 6, z: -20, radius: 2, depth: 0.36 },
  ];
  const dug = [
    [10, -20, 1.1],
    [14.3, -20, -0.3995869],
    [13.2, -23.2, 0.2983561],
    [16, -27, 0.3],
    [16.8, -26.4, -0.0194787],
    [6.4, -20.3, 0.3164062],
    [40, 0, 0],
  ] as const;
  for (const [x, z, depth] of dug) assert.ok(Math.abs(depthOf(cuts, x, z) - depth) < 1e-6, `${x}, ${z}`);
});
test('a hundred craters dig the ground as deep as those that reach each point do alone', () => {
  let seed = 9;
  const any = (from: number, to: number) => from + (to - from) * ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const cuts = Array.from({ length: 96 }, (_, n) => {
    const [x, z] = [any(-500, 500), any(-500, 500)];
    const pit = { x, z, radius: any(0.8, 14), depth: any(0.3, 3), ...(n % 4 && { lip: any(0.1, 0.6) }) };
    return n % 5 ? pit : { ...pit, radius: 1, lip: 0.1, tx: x + any(-300, 300), tz: z + any(-40, 40) };
  });
  let deep = 0;
  for (const cut of cuts) {
    for (let n = 0; n < 200; n++) {
      // At its very edge and its lip's, at a square's corner beside it, inside it, and anywhere.
      const [way, far] = [any(0, 2 * Math.PI), cut.radius * [1, 1.3, any(0, 1)][n % 3]!];
      const [x, z] = [
        [cut.x + far * Math.cos(way), cut.z + far * Math.sin(way)],
        [Math.floor(cut.x / 16) * 16, cut.z],
        [any(-600, 600), any(-600, 600)],
      ][n % 4 ? 0 : 1 + ((n / 4) % 2)]! as [number, number];
      const near = cuts.filter((c) => cutsInto(c, x - 0.01, z - 0.01, x + 0.01, z + 0.01));
      assert.ok(near.length <= 6, 'few enough to be asked one by one');
      const depth = depthOf(cuts, x, z);
      assert.equal(depth, depthOf(near, x, z), `${x}, ${z}`);
      deep += Number(depth !== 0);
    }
  }
  assert.ok(deep > 5000, `${deep} of the places were dug`);
});
test('a loose plate keeps its final resting place even with a long gap between frames', () => {
  const start = debrisAt(1, 3, 0),
    after = debrisAt(1, 3, 3);
  assert.equal(start.height, 1);
  assert.ok(debrisAt(1, 3, 0.1).height > 1);
  assert.equal(after.height, 0);
  assert.deepEqual(after, debrisAt(1, 3, 600));
});

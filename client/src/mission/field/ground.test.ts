import assert from 'node:assert/strict';
import { test } from 'node:test';
import { height } from './ground.ts';

test("the ground's height is the reference's, to the last bit, on the hills and past the mesh", () => {
  // Each from ChatGPT's field.js, run in Node.
  const expected: [number, number, number][] = [
    [24.5, -100, 0.03696017522401757],
    [40, -160, 0.7977834179712273],
    [-100, 50, 1.8527864761070316],
    [3.3, -200.7, 4.2234449379679635],
    [130, -20, 8.076966384920025],
    [-224, -275, 26.776600752480498],
    [224, 115, 18.381743336157143],
    [300, 300, 18.381743336157143],
  ];
  for (const [x, z, y] of expected) assert.equal(height(x, z), y, `at ${x}, ${z}`);
});

test('the apron, the pad and the convoy road are flat', () => {
  for (let x = -16; x <= 16; x++) for (let z = -120; z <= -86; z++) assert.equal(height(x, z) + 0, 0);
  assert.equal(height(0, -101), 0);
  assert.equal(height(-30, -130), 0);
});

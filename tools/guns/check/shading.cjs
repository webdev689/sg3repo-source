// Run without the browser or a gun bake. Tone 0 belongs to the ink, not to a contact shadow.
const assert = require('node:assert/strict');
const { stack, lit } = require('../page/src/stack.js');
const { join, open } = require('../page/src/kit.js');
const relief = require('../kit/relief.js');
Object.assign(globalThis, { F: 134, CX: 96, CY: 54, CLEAR: [255] });
const skin = Array.from({ length: 16 }, (_, i) => [i, 0, 0]),
  coat = { shade: (k, s) => [0, s, k] },
  w = 11,
  N = w * w;
const gun = {
  z: new Float32Array(N),
  k: new Uint8Array(N).fill(1),
  s: new Uint8Array(N).fill(10),
  own: new Uint8Array(N),
};
const hand = { z: new Float32Array(N), v: new Float32Array(N).fill(10), part: new Float32Array(N).fill(2) };
for (let y = 3; y <= 7; y++) for (let x = 3; x <= 7; x++) hand.z[w * y + x] = 0.3;
const draw = () =>
  stack(
    gun,
    hand,
    skin,
    coat,
    {
      R: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      T: [0, 0, 0],
    },
    w,
    w,
  );
const read = (data, x, y, c = 0) => data[4 * (y * w + x) + c];
gun.z[2 * w + 5] = 0.28;
assert.equal(read(draw(), 5, 3), 8);
gun.z[2 * w + 4] = 0.28;
gun.z[3 * w + 4] = 0.28;
assert.equal(read(draw(), 5, 3), 8);
gun.z[2 * w + 5] = 0.15;
gun.z[2 * w + 4] = 0.15;
gun.z[3 * w + 4] = 0.15;
assert.equal(read(draw(), 5, 3), 10);
gun.z[8 * w + 5] = 0.33;
assert.equal(read(draw(), 5, 8, 1), 6);
gun.s[8 * w + 5] = 2;
assert.equal(read(draw(), 5, 8, 1), 2);
gun.s[8 * w + 5] = 0;
assert.equal(read(draw(), 5, 8, 1), 0);
gun.s[8 * w + 5] = 10;
gun.z[8 * w + 5] = 0.5;
assert.equal(read(draw(), 5, 8, 1), 10);
hand.z[6 * w + 4] = 0.28;
assert.equal(read(draw(), 5, 6), 10);
hand.part[6 * w + 4] = 2.1;
assert.equal(read(draw(), 5, 6), 8);

// A fitting only casts on a separate, nearby surface. Glass never casts or receives a contact.
const base = open({ box: [0, 0, 0, 0], px: '' });
const fitting = open({ box: [0, 0, 0, 0], px: '' }, 1);
const i = 192 * 5 + 5;
base.s[i] = 10;
base.z[i] = 0.33;
fitting.z[i - 192] = 0.31;
const composite = () => join([base, fitting]).s[i];
assert.equal(composite(), 6);
assert.equal(base.s[i], 10);
for (const material of [5, 6, 9, 10]) {
  base.k[i] = material;
  assert.equal(composite(), 10);
}
base.k[i] = 1;
fitting.k[i - 192] = 5;
assert.equal(composite(), 10);
fitting.k[i - 192] = 1;
for (const z of [0.14, 0.33, 0.35]) {
  fitting.z[i - 192] = z;
  assert.equal(composite(), 10);
}
fitting.z[i - 192] = 0;
base.z[i - 192] = 0.31;
assert.equal(composite(), 10);

// A broad top face catches more light on metal than on rubber. A recess keeps its colour.
const face = (k, ao = 1, s = 3) => {
  const W = 192,
    H = 57,
    at = 54 * W + 96,
    cel = Array(W * H),
    S = new Float32Array(W * H).fill(s),
    K = new Int8Array(W * H).fill(k),
    Z = new Float32Array(W * H).fill(0.26);
  for (let p = at - 1; p <= at + 1; p++) cel[p] = { k, n: [-0.36, 0.54, -0.76], pt: 0, ao, sh: 1 };
  relief({ W, H, cel, K, S, Z, rim: () => false }, { STEEL: 0, PLATE: 1, POLY: 4 });
  return S[at];
};
assert.ok(face(0) > face(4));
assert.equal(face(0, 0.2), 2);
assert.equal(face(0, 0.2, 1), 1);
assert.equal(face(0, 1, 0), 0);
for (const k of [5, 6, 9, 10]) assert.equal(face(k), 3);

// A muzzle flash must keep its brightest planes distinct and leave aiming marks alone.
const light = new Uint8Array(1).fill(255),
  surface = { z: [0.26], s: [10], k: [0], l: light };
for (const [mode, red, blue] of [
  ['lamp', false, false],
  ['fire', false, false],
  ['fire', true, false],
  ['fire', false, true],
  ['fire', 'jade', false],
]) {
  const flash = (n, k = 0) =>
    lit(
      new Uint8ClampedArray([n, n, n, 255]),
      { ...surface, k: [k] },
      null,
      [-0.186, 0.104, 0.26],
      mode,
      1,
      1,
      red,
      blue,
    );
  let peak = 0;
  for (let j = 16; j < 255; j++) {
    const p = flash(j);
    assert.equal(p[3], 255);
    const high = Math.max(p[0], p[1], p[2]);
    assert.ok(high >= j && high >= peak && high < 255);
    peak = high;
  }
  assert.ok(
    flash(184)
      .slice(0, 3)
      .some((v) => v > 184),
  );
  for (const k of [5, 6, 9]) assert.deepEqual([...flash(125, k)], [125, 125, 125, 255]);
}
console.log('Shading passed on fingers, fittings, materials, glass, lamp and four muzzle lights.');

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fletcher, StrikeWork } from '../../rules/ordnance.ts';
import { sunSlope } from './fieldShadows.ts';
import { shadeFlights, STRIKE_AT, STRIKE_FLOATS, TOUCHED, touched } from './strikeGround.ts';

const works = (y: number, x = -7): StrikeWork => ({
  slot: 5,
  age: 2.68,
  x: 0,
  y: 0,
  z: -4,
  yaw: 0,
  seed: 5,
  bomber: { at: [x, y, -4], right: [-1, 0, 0], up: [0, 1, 0], nose: [0, 0, -1] },
});
function render(passes: StrikeWork[]) {
  const u = new Float32Array(STRIKE_FLOATS);
  u.fill(-1, STRIKE_AT.scorch, STRIKE_AT.decks);
  u[STRIKE_AT.misc + 3] = 1;
  u[STRIKE_AT.bodies] = 0.25;
  shadeFlights(u, passes, () => 11);
  return u;
}

test('a low flight keeps its own shadow through a crossing and fades instead of cutting out at 70 m', () => {
  const p = STRIKE_AT.craft;
  const above = render([works(200)]);
  assert.equal(touched(above, false), TOUCHED.not);
  const u = render([works(200), works(30), works(91, 12)]);
  assert.equal(touched(u, false), TOUCHED.lit);
  assert.equal(u[p], -7);
  assert.equal(u[p + 3], 1);
  assert.equal(u[p + 8], 12);
  assert.equal(u[p + 11], 0.5);
  const near = render([works(80.99)])[p + 3]!;
  const far = render([works(81.01)])[p + 3]!;
  assert.ok(near > far && near - far < 0.001);
  const all = render(Array.from({ length: 8 }, (_, x) => works(27, x)));
  assert.equal(all[STRIKE_AT.bodies - 8], 5);
  assert.equal(all[STRIKE_AT.bodies], 0.25);
});

test('projected wings and nose land at their own coordinates even in a climbing bank', () => {
  const angle = 0.71,
    pitch = 0.6;
  const c = Math.cos(angle),
    s = Math.sin(angle),
    a = Math.cos(pitch),
    b = Math.sin(pitch);
  const jet: Fletcher = { at: [21, 31, -4], right: [-c, -s * a, -s * b], up: [-s, c * a, c * b], nose: [0, b, -a] };
  const u = render([{ ...works(31), bomber: jet }]);
  const i = STRIKE_AT.craft + 4;
  for (const [vx, vy, vz] of [jet.right, jet.nose]) {
    const x = vx - sunSlope[0] * vy,
      z = vz - sunSlope[1] * vy;
    assert.ok(Math.abs(x * u[i]! + z * u[i + 1]! - Number(vx !== 0)) < 1e-5);
    assert.ok(Math.abs(x * u[i + 2]! + z * u[i + 3]! - Number(vx === 0)) < 1e-5);
  }
  const edge = render([{ ...works(31), bomber: { ...jet, nose: [sunSlope[0], 1, sunSlope[1]] } }]);
  assert.equal(touched(edge, false), TOUCHED.not);
  assert.ok(edge.every(Number.isFinite));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fletcher, StrikeWork } from '../../rules/ordnance.ts';
import { sunSlope } from './fieldShadows.ts';
import { basis, modelPlanes } from './geometry.ts';
import { showScorches, shadeFlights, STRIKE_AT, STRIKE_FLOATS, TOUCHED, touched } from './strikeGround.ts';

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

test('a scorch survives the edge of fog, a steep bank, other strikes and the end of its heat', () => {
  const camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: Math.PI / 2, roll: 1 };
  const m = basis(camera);
  const view = {
    eye: [0, 0, 0] as const,
    ahead: m.F,
    right: m.R,
    up: m.U,
    pixel: 0.002,
    visibility: 200,
    sides: () => modelPlanes(camera, m, 1, 1).slice(0, 5),
  };
  const u = render([]);
  const marks = [
    { at: [0, 220, 0] as const, born: 0 },
    { at: [0, 219, 0] as const, born: 0 },
    { at: [0, 140, 0] as const, born: 901 },
  ];
  showScorches(u, marks, view, 900);
  assert.equal(u[STRIKE_AT.scorch + 3], -1);
  assert.equal(u[STRIKE_AT.scorch + 7], 900);
  assert.equal(u[STRIKE_AT.scorch + 11], -1);
  assert.equal(touched(u, false), TOUCHED.lit);
  const gates = () => Array.from(u.slice(STRIKE_AT.effects, STRIKE_AT.effects + 4));
  assert.deepEqual(gates(), [0, 0, 2, 0]);
  u[STRIKE_AT.lands + 3] = 1;
  u[STRIKE_AT.shock + 3] = 1;
  u[STRIKE_AT.fires + 3] = 1;
  assert.equal(touched(u, true), TOUCHED.warned);
  assert.deepEqual(gates(), [1, 1, 2, 1]);
});

test('sparse overlapping effects use the original ray seeds and include every active slot', () => {
  const u = render([]);
  const at = STRIKE_AT;
  for (const i of [1, 3, 5]) u.set([i, 0, -32, i * 3], at.scorch + 4 * i);
  u.set([-40, 0, -4, 0.3], at.lands + 7 * 4);
  u[at.rims + 7] = 8;
  u.set([15, 0, 42, 4], at.marks + 3 * 4);
  u.set([4, 12, 0, -1], at.zones + 3 * 4);
  u.set([0, 1, -10, 1.5], at.blasts + 2 * 4);
  u.set([5, -10, 3, 0.6], at.shock);
  assert.equal(touched(u, true), TOUCHED.warned);
  assert.deepEqual([...u.slice(at.effects, at.effects + 4)], [1, 1, 0b101010, 1]);
  assert.deepEqual([...u.slice(at.limits, at.limits + 4)], [8, 4, 3, 0]);
  assert.ok(u[at.warning]! < -54 && u[at.warning + 3]! > 55);
});

test('warning bounds include the corners of rotated lanes and the full quantised radius', () => {
  const cases = [
    [1, 80, 81],
    [2, 12.5, Math.hypot(114, 14)],
    [3, 30, 31],
    [4, 12, 13],
    [5, 0, Math.hypot(36.3, 3.8)],
    [6, 16, 16.4],
  ] as const;
  for (const [kind, radius, far] of cases) {
    const u = render([]);
    u.set([12, 0, -2, 2], STRIKE_AT.marks);
    u.set([kind, radius, Math.SQRT1_2, -Math.SQRT1_2], STRIKE_AT.zones);
    assert.equal(touched(u, false), TOUCHED.warned);
    const i = STRIKE_AT.warning;
    assert.ok(u[i]! <= 12 - far - 0.033 && u[i + 2]! >= 12 + far + 0.033);
    assert.ok(u[i + 1]! <= -2 - far - 0.033 && u[i + 3]! >= -2 + far + 0.033);
    assert.deepEqual([...u.slice(STRIKE_AT.limits, STRIKE_AT.limits + 2)], [0, 1]);
  }
});

test('dust and ember cutoffs exclude only pixels that cannot contribute', () => {
  const age = 10;
  assert.ok(0.5 * Math.exp(-age * 1.3) + 1.25 * Math.exp(-age * 0.21) * 1.15 < 0.24);
  assert.ok(1.5 * Math.exp(-age * 2.6) + 0.95 * Math.exp(-age * 0.42) * 1.25 < 0.24);
  assert.ok(1.5 * Math.exp(-8 * 0.24) - 0.55 + 0.6 < 0.32);
  assert.ok(Math.SQRT2 / 14 < 0.11);
});

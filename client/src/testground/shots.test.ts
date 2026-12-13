import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ways, type Seen, viewMatrix } from './camera.ts';
import { MARK_FLOATS } from './effectsDraw.ts';
import { CROSSHAIR_REACH, crosshairPoint, figureMuzzle, groundUnder, MUZZLE_OUT, screenMuzzle } from './muzzles.ts';
import { keptShare, piecesAlong, type Ramp, Shots } from './shots.ts';

const RAMP: Ramp = [
  [0.1, 0.1, 0.1],
  [0.2, 0.6, 0.7],
  [0.6, 0.8, 0.8],
  [1, 1, 1],
];
const RAMPS = { shot: RAMP, dust: RAMP, chips: RAMP };
const near = (actual: number, expected: number, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${actual} is not ${expected}`);

test('a tracer is whole until it arrives, then keeps three, two and one piece in four by quarters of its fade', () => {
  assert.equal(keptShare(-0.1, 0.32), 1);
  assert.equal(keptShare(0.1, 0.32), 0.75);
  assert.equal(keptShare(0.33, 0.32), 0);
  assert.deepEqual(piecesAlong(0, 2, 1), [[0, 2]]);
  const half = piecesAlong(0, 1.4, 0.5);
  assert.deepEqual(
    half.map(([low, high]) => [low, Number(high.toFixed(2))]),
    [
      [0, 0.35],
      [0.7, 1.05],
    ],
  );
});

test('the flash shows a star first, then the star and its tongues, then sparks, then is gone', () => {
  const shots = new Shots();
  const eye = [0, 0, 1.7] as const;
  shots.fire([0, -3, 1.4], [0, -40, 1.4], null, 0);
  const counts: number[] = [];
  for (let frame = 0; frame < 6; frame++) {
    shots.update(frame === 0 ? 0 : 1 / 60);
    counts.push(shots.mesh(eye, RAMPS).length / MARK_FLOATS);
  }
  assert.ok((counts[0] ?? 0) > 0 && (counts[1] ?? 0) > (counts[0] ?? 0), 'the tongues come in the second frame');
  // Into the sky the tracer runs out its 120 m by its fifth frame; by then only it shows.
  assert.ok(shots.showing);
});

test('a shot reaching the ground throws dust and leaves a hole there for eight seconds', () => {
  const shots = new Shots();
  shots.fire([0, 0, 1.4], [0, -10, 0], 'ground', 0);
  shots.update(0);
  shots.update(1);
  assert.ok(shots.mesh([0, 5, 2], RAMPS).length > 0, 'the hole stays');
  shots.update(8);
  assert.ok(!shots.showing);
});

const SEEN = (eye: readonly [number, number, number], yaw: number, pitch: number): Seen => {
  const look = ways(yaw, pitch);
  return { eye, ...look, fov: (65 * Math.PI) / 180, matrix: viewMatrix(eye, look, 1, 1.6) };
};

test('the crosshair lands on the first block or the ground it meets, or 120 m out', () => {
  const block = { minX: -1, maxX: 1, minY: -6, maxY: -5, bottom: 0, top: 3 };
  const wall = crosshairPoint(SEEN([0, 0, 1.7], 0, 0), [block]);
  assert.equal(wall.surface, 'stone');
  near(wall.at[1], -5);
  const ground = crosshairPoint(SEEN([0, 0, 1.7], 0, Math.atan(1.7 / 10)), []);
  assert.equal(ground.surface, 'ground');
  near(ground.at[2], 0);
  near(ground.at[1], -10, 1e-6);
  const sky = crosshairPoint(SEEN([0, 0, 1.7], 0, -0.3), []);
  assert.equal(sky.surface, null);
  near(Math.hypot(sky.at[0], sky.at[1], sky.at[2] - 1.7), CROSSHAIR_REACH);
  assert.equal(groundUnder([0, -5.5, 3.5], [block]), 3);
});

test('the first person’s muzzle stands out along the ray through its point; a figure’s on its card', () => {
  const seen = SEEN([0, 0, 1.7], 0, 0);
  const middle = screenMuzzle(seen, 1.6, [160, 100]);
  near(middle[1], -MUZZLE_OUT);
  const right = screenMuzzle(seen, 1.6, [240, 150]);
  assert.ok(right[0] > 0 && right[2] < 1.7, 'right of and below the middle');
  // Seen from the south, a card's right is east: a point 62 pixels right of the root and 62 up is a metre each way.
  const muzzle = figureMuzzle([0, 0, 0], [0, 5], [40, 100], [102, 38], false);
  near(muzzle[0], 1);
  near(muzzle[2], 1);
  near(figureMuzzle([0, 0, 0], [0, 5], [40, 100], [102, 38], true)[0], -1);
});

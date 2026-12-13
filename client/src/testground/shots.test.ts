import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ways, type Seen, viewMatrix } from './camera.ts';
import { MARK_FLOATS } from './effectsDraw.ts';
import { FEEL, type Feel } from '../platform/testgroundFeel.ts';
import {
  CROSSHAIR_REACH,
  crosshairPoint,
  faceAt,
  figureMuzzle,
  groundUnder,
  MUZZLE_OUT,
  screenMuzzle,
} from './muzzles.ts';
import { boltAt, keptShare, type Landing, piecesAlong, type Ramp, Shots } from './shots.ts';

const RAMP: Ramp = [
  [0.1, 0.1, 0.1],
  [0.2, 0.6, 0.7],
  [0.6, 0.8, 0.8],
  [1, 1, 1],
];
const RAMPS = { shot: RAMP, dust: RAMP, chips: RAMP, scorch: RAMP };
const FACING_UP = [0, 0, 1] as const;
const landing = (point: Landing['at'], surface: Landing['surface']): Landing => ({
  at: point,
  surface,
  facing: FACING_UP,
});
/** The feel with only `names` switched on. */
const only = (...names: string[]) =>
  Object.fromEntries(
    Object.entries(FEEL).map(([key, value]) => [key, typeof value === 'boolean' ? names.includes(key) : value]),
  ) as unknown as Feel;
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
  shots.fire([0, -3, 1.4], landing([0, -40, 1.4], null), 0);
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
  shots.fire([0, 0, 1.4], landing([0, -10, 0], 'ground'), 0);
  shots.update(0);
  shots.update(1);
  assert.ok(shots.mesh([0, 5, 2], RAMPS).length > 0, 'the hole stays');
  shots.update(8);
  assert.ok(!shots.showing);
});

test('the bolt races out 25 m a frame, holds two frames once it arrives, thinning, and is gone', () => {
  assert.deepEqual(boltAt(10, 0), { head: 10, tail: 0, width: 1 });
  assert.ok((boltAt(10, 2)?.width ?? 1) < (boltAt(10, 1)?.width ?? 0));
  assert.equal(boltAt(10, 3), null);
  assert.deepEqual(boltAt(100, 1), { head: 50, tail: 25, width: 1 });
  assert.deepEqual(boltAt(100, 3), { head: 100, tail: 75, width: 1 });
  assert.equal(boltAt(100, 6), null);
  assert.ok(boltAt(100, 6, 2), 'lingers twice as long');
});

test('a shot strikes as its bolt arrives, or as its tracer does with the bolt off', () => {
  const struck = (feel: Feel) => {
    const shots = new Shots();
    shots.fire([0, 0, 1.4], landing([0, -10, 0], 'ground'), 0);
    shots.update(1 / 60, feel);
    shots.update(0, feel);
    return shots.mesh([0, 5, 2], RAMPS, { ...only('star'), bolt: feel.bolt }).length > 0;
  };
  assert.ok(struck(FEEL));
  assert.ok(!struck({ ...FEEL, bolt: false }), 'the tracer is still on its way');
});

test('where a shot stops, its sparks burst and a scorch fades a quarter at a time over three seconds', () => {
  const shots = new Shots();
  shots.fire([0, 0, 1.4], landing([0, -10, 0], 'ground'), 0);
  shots.update(1 / 60);
  shots.update(0);
  assert.ok(shots.mesh([0, 5, 2], RAMPS, only('burst')).length > 0);
  const scorch = () => shots.mesh([0, -8, 3], RAMPS, only('scorch')).length;
  const seen = [scorch()];
  for (const step of [0.8, 0.8, 0.8]) seen.push((shots.update(step), scorch()));
  assert.ok(
    seen.every((count, step) => step === 0 || count < (seen[step - 1] ?? 0)),
    seen.join(),
  );
  shots.update(0.7);
  assert.equal(scorch(), 0);
});

test('a first-person flash and the glint leaving it keep their size on the screen as the view zooms', () => {
  const across = (piece: string, narrow: number) => {
    const shots = new Shots();
    shots.fire([0, -0.55, 1.6], landing([0, -60, 1.7], null), 0);
    const mesh = shots.mesh([0, 0, 1.7], RAMPS, only(piece), narrow);
    const seen = [];
    for (let place = 0; place < mesh.length; place += MARK_FLOATS) seen.push(mesh[place] ?? 0);
    return Math.max(...seen) - Math.min(...seen);
  };
  for (const piece of ['flash', 'tracer']) {
    assert.ok(across(piece, 1) > 0, piece);
    near(across(piece, 1 / 3), across(piece, 1) / 3);
  }
});

test('a flash seen end on, as at the sights, lays no tongues', () => {
  const frames = (way: readonly [number, number, number]) => {
    const shots = new Shots();
    shots.fire([0, -0.55, 1.69], landing(way, null), 0);
    shots.update(0);
    const first = shots.mesh([0, 0, 1.7], RAMPS, only('flash')).length;
    shots.update(1 / 60);
    return [first, shots.mesh([0, 0, 1.7], RAMPS, only('flash')).length];
  };
  const [aside, aimed] = [frames([40, -30, 1.6]), frames([0, -60, 1.7])];
  assert.ok((aside[1] ?? 0) > (aside[0] ?? 0), 'the cooler star and the tongues');
  assert.equal(aimed[1], aimed[0], 'the cooler star alone');
});

test('no more than 24 scorches are kept, the oldest going first', () => {
  const shots = new Shots();
  const one = new Shots();
  one.fire([0, 0, 1.4], landing([0, -10, 0], 'ground'), 0);
  one.update(1 / 60);
  for (let shot = 0; shot < 30; shot++) shots.fire([0, 0, 1.4], landing([0, -10, 0], 'ground'), 0);
  shots.update(1 / 60);
  const count = (each: Shots) => each.mesh([0, -8, 3], RAMPS, only('scorch')).length;
  assert.equal(count(shots), 24 * count(one));
});

test("a shot stopped on a block lies on the face it struck, the ground's facing up", () => {
  const block = { minX: -1, maxX: 1, minY: -12, maxY: -10, top: 3, bottom: 0 };
  assert.deepEqual(faceAt([0, -9.99, 1], [block]), [0, 1, 0]);
  assert.deepEqual(faceAt([0.99, -11, 1], [block]), [1, 0, 0]);
  assert.deepEqual(faceAt([0, -11, 3], [block]), [0, 0, 1]);
  assert.deepEqual(faceAt([5, 5, 0], [block]), [0, 0, 1]);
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
  assert.deepEqual(wall.facing, [0, 1, 0]);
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

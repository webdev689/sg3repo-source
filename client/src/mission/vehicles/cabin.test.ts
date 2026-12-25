import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../render/g.ts';
import { CAM, made } from '../render/rendererForTests.ts';
import { type CabinRig, dialled, figure, PICTURES, pictureOf, shellOf, turned, whole } from './cabin.ts';

const texture = {} as OffscreenCanvas;
const near = (a: Point, b: Point) => a.every((value, i) => Math.abs(value - b[i]!) < 1e-9);

test('pictures packed as what changed are whole again, and each run starts from a whole one', () => {
  const bytes = new Uint8Array([1, 2, 3, 1, 9, 9]);
  assert.deepEqual([...whole(bytes, 1, [3, 1, 2])], [1, 3, 0, 1, 9, 0]);
  assert.throws(() => whole(new Uint8Array(5), 1, [3, 1]), /Incomplete/);
});

test("each seat has pictures of its own, and the driver's follow the wheel from hard right to hard left", () => {
  const all = PICTURES.reduce((sum, count) => sum + count * 8, 0);
  assert.equal(all, 968);
  assert.deepEqual(
    [1, 0, -1].map((steer) => pictureOf(0, 0, steer, 5)),
    [0, 24, 48],
  );
  const seen = PICTURES.map(() => new Set<number>());
  for (const [seat, pictures] of seen.entries())
    for (let side = 0; side < 8; side++)
      for (let k = 0; k <= 48; k++) pictures.add(pictureOf(seat, side, 1 - k / 24, k / 10));
  assert.equal(
    seen.reduce((sum, { size }) => sum + size, 0),
    all,
    'no seat shares one, and every one is used',
  );
  assert.equal(Math.max(...seen.flatMap((pictures) => [...pictures])), all - 1);
});

test('whoever sits there is seen from the side the eye is on, and stays upright in the hull', () => {
  const level: readonly [Point, Point, Point] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const ahead = turned(level, [0, 1, 0], [0, 1, -5]),
    behind = turned(level, [0, 1, 0], [0, 1, 5]),
    right = turned(level, [0, 1, 0], [5, 1, 0]);
  assert.deepEqual([ahead.side, right.side, behind.side], [0, 2, 4]);
  for (const [{ axes }, eye] of [
    [ahead, [0, 0, -1]],
    [behind, [0, 0, 1]],
    [right, [1, 0, 0]],
  ] as const) {
    assert.ok(near(axes[1], [0, 1, 0]));
    // The picture's own back is away from the eye.
    const [x, , z] = axes[2];
    assert.ok(Math.abs(Math.abs(x * eye[0] + z * eye[2]) - 1) < 1e-9, `${x} ${z}`);
  }
});

test("the dash's display takes a whole picture of its own", () => {
  const corner = (u: number, v: number) => [0, 0, 0, 1, 1, 1, u, v];
  const from = new Float32Array([...corner(0.5, 0.25), ...corner(0.75, 0.25), ...corner(0.75, 0.5)]);
  const made = dialled(from);
  assert.deepEqual([made[6], made[7], made[14], made[15], made[22], made[23]], [0, 0, 1, 0, 1, 1]);
  assert.equal(from[6], 0.5, 'the packed one is as it was');
});

test('the hull with clear glass is the hull less its dark glass', () => {
  const hull = { texture, vertices: new Float32Array(48).map((_value, i) => i) };
  const glass = { texture, vertices: new Float32Array(24) };
  assert.deepEqual([...shellOf(hull, { glass } as CabinRig).vertices], [...hull.vertices.slice(0, 24)]);
});

test('each breath of whoever sits there is sent from memory, with no pass of the GPU for it', async () => {
  globalThis.OffscreenCanvas = class {
    readonly width: number;
    readonly height: number;
    constructor(width: number, height: number) {
      [this.width, this.height] = [width, height];
    }
    readonly getContext = () => ({
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(4 * width * height),
      }),
      putImageData: () => undefined,
      getImageData: () => assert.fail('a picture is read back from its canvas'),
    });
  } as unknown as typeof OffscreenCanvas;
  const { g, uploads, copies, sent } = await made();
  const crew = new Uint8Array(2 * 56 * 52 * 4).fill(255);
  const frame = (shows: number) => {
    g.begin(CAM, true);
    g.model(figure(g, 0, 1, shows, { crew }), [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -9], [1, 1, 1]);
    g.end();
    return sent.splice(0).map(([, level, size]) => [level, size]);
  };
  const whole = [
    [0, [56, 52]],
    [1, [28, 26]],
    [2, [14, 13]],
    [3, [7, 6]],
  ];
  assert.deepEqual([frame(0), frame(0), frame(1)], [whole, [], whole]);
  assert.deepEqual([uploads.length, copies.length], [0, 0]);
});

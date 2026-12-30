import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { box, FLOATS, rod, roundly } from '../render/geometry.ts';
import { drawRangeHall, crewLane, rangeStop } from './rangeHall.ts';
import { rangePlate, type RangePlate } from './rangeTargets.ts';

class Canvas {
  readonly getContext = () => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
    fillRect() {},
    beginPath() {},
    arc() {},
    fill() {},
    moveTo() {},
    lineTo() {},
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

interface Solid {
  min: Point;
  max: Point;
}

function survey() {
  const solids: Solid[] = [];
  let builds = 0;
  let revision = '';
  let lights = 0;
  const images: OffscreenCanvas[] = [];
  // Use the real rotated and capped geometry. A conservative box around
  // every part must leave the play area free, even at the edge of a plate.
  const bounds = (data: number[], stride: number) => {
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (let at = 0; at < data.length; at += stride)
      for (const axis of [0, 1, 2] as const) {
        min[axis] = Math.min(min[axis], data[at + axis]!);
        max[axis] = Math.max(max[axis], data[at + axis]!);
      }
    solids.push({ min, max });
  };
  const g = {
    cache(key: string, build: () => void, next: string) {
      assert.equal(key, 'vessel-firing-range');
      if (next !== revision) {
        revision = next;
        builds++;
        solids.length = 0;
        build();
      }
    },
    box(...args: Parameters<G['box']>) {
      const data: number[] = [];
      box(data, ...args);
      bounds(data, FLOATS);
    },
    tile(image: OffscreenCanvas, a: Point, b: Point, c: Point, d: Point) {
      images.push(image);
      bounds([...a, ...b, ...c, ...d], 3);
    },
    rod(...[p, q, r, tint, n]: Parameters<G['rod']>) {
      const data: number[] = [];
      rod(data, p, q, r, tint, roundly(r, n));
      bounds(data, FLOATS);
    },
    glow() {
      lights++;
    },
  } as unknown as G;
  return {
    g,
    solids,
    images,
    get builds() {
      return builds;
    },
    get lights() {
      return lights;
    },
  };
}

function clear(solids: Solid[], from: Point, to: Point) {
  for (const { min, max } of solids) {
    let near = 0,
      far = 1;
    for (const i of [0, 1, 2] as const) {
      const offset = to[i] - from[i];
      if (!offset) {
        if (from[i] < min[i] || from[i] > max[i]) far = -1;
        continue;
      }
      const a = (min[i] - from[i]) / offset,
        b = (max[i] - from[i]) / offset;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      if (near > far) break;
    }
    if (near <= far) assert.fail(`blocked ${from.join()} to ${to.join()} by ${min.join()}..${max.join()}`);
  }
}

test('the fixed hall is cached per finish and three targets at one depth share a single cross slide', () => {
  const room = survey();
  const { g, solids } = room;
  drawRangeHall(g);
  const shell = solids.length;
  drawRangeHall(g, 0, [{ depth: 11 }, { depth: 11 }, { depth: 11 }]);
  const rails = solids
    .slice(shell)
    .filter(({ min, max }) => min[0] < -3.6 && max[0] > 3.6 && min[2] <= -11 && max[2] >= -11);
  assert.equal(rails.length, 1);
  assert.ok(rails[0]!.min[1] <= 4.085 && rails[0]!.max[1] >= 4.098);
  assert.equal(room.builds, 1);
  assert.ok(room.lights >= 2);
  drawRangeHall(g, 10);
  assert.equal(room.builds, 2);
});

test('the moving plates, both firing lines, the roof pickups and all four edges of the crew plate stay clear', () => {
  const { g, solids } = survey();
  drawRangeHall(g);
  const { x, z, depth } = crewLane;
  const eye: Point = [0, 1.61, 0];
  for (const height of [0.45, 1.61, 3.15])
    for (const across of [-4.3, 0, 4.3]) for (const range of [5, 28]) clear(solids, eye, [across, height, -range]);
  // Sweep all three rows, including the full radius at each turn.
  for (const range of [9, 11, 13])
    for (const height of [0.62, 1.65, 2.68])
      for (let step = -12; step <= 12; step++) clear(solids, eye, [(4.17 * step) / 12, height, -range]);
  for (const across of [-3.79, -3.6, 0, 3.6, 3.79])
    for (const y of [3.84, 4.085]) clear(solids, [across, y, -5], [across, y, -28]);
  for (const height of [0.02, 1.5, 1.98]) clear(solids, eye, [x, height, z]);
  for (const side of [-1, 1]) {
    for (const rim of [
      [x + 0.41 * side, 1.61, -depth],
      [x, 1.61 + 0.41 * side, -depth],
    ] as const) {
      clear(solids, [x, 1.45, z], rim);
      clear(solids, eye, rim);
    }
  }
  assert.ok(Math.abs(depth + z - 5) < 1e-6);
  // Perspective: leave a gap even at the outside of the nearest practice ring.
  assert.ok((x + 0.41) / depth < (-3.25 - 0.52) / 7 - 0.005);
  assert.ok(
    solids.some(({ min, max }) => min[0] < x && max[0] > x && min[1] < 1.61 && max[1] > 1.61 && max[2] < -depth),
  );
});

test('the scored surface is ahead of all mounts and the crew flash waits for the tracer', () => {
  for (const face of ['ring', 'diamond', 'shield', 'crew'] as const) {
    const { g, solids } = survey();
    const plate = { face, x: -3.6, y: 2.1, radius: 0.69, depth: 20 };
    rangePlate(g, plate);
    const front = solids.pop()!;
    assert.equal(front.min[2], -plate.depth);
    assert.equal(front.max[1], plate.y + plate.radius);
    for (const { min, max } of solids) assert.ok(min[1] > front.max[1] || max[2] < front.min[2]);
  }
  const room = survey();
  const { x, depth } = crewLane;
  const crew: RangePlate = { face: 'crew', x, y: 1.61, radius: 0.41, depth };
  const shot = (age: number, steady = false) => {
    rangePlate(room.g, crew, { x, y: crew.y, age }, steady);
    return room.images.at(-1);
  };
  const rest = shot(0);
  assert.equal(room.lights, 0);
  assert.equal(shot(0.08, true), rest);
  assert.equal(room.lights, 0);
  assert.notEqual(shot(0.08), rest);
  assert.equal(room.lights, 1);
  assert.equal(shot(0.5), rest);
  assert.equal(room.lights, 1);
});

test('a stray round meets the nearest sloping grate, trough, side wall, overhead or deck', () => {
  const stop = (yaw: number, pitch: number) => rangeStop(1.61, yaw, pitch)!;
  const grate = stop(0.09, 0);
  assert.ok(grate.at[2] < -29.42 && grate.at[2] > -29.71);
  assert.ok(grate.face[1] > 0 && grate.face[2] > 0);
  assert.ok(Math.abs(stop(0, -0.05).at[2] + 29.08) < 1e-8);
  assert.equal(stop(0.47, 0).at[0], 5.5);
  assert.equal(stop(0, 0.21).at[1], 5);
  assert.ok(Math.abs(stop(0, -0.18).at[1]) < 1e-8);
  assert.equal(rangeStop(1.61, Math.PI, 0), undefined);
});

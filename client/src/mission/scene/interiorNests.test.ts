import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { shotClearance } from './cameraClearance.ts';
import { deckAt, onFloor, supported } from './deckContact.ts';
import { setFrame, type Field, type Frame } from './frame.ts';
import { boots, under } from './level.ts';
import { drawInteriorNest } from './nests.ts';
import { REF_SCREEN } from './screen.ts';

const slab = { x: 2, y: 12.88, z: 3, w: 3, h: 0.24, d: 7, yaw: Math.PI / 2, ceiling: true, building: 'tower' };
const nest = { kind: 'nest', id: 18, x: 2, z: 3, lift: 13, hp: 10, full: 10, hurt: 0, t: 1 } as Host;
function room() {
  const points: Point[] = [];
  const colours: unknown[] = [];
  const glows: number[] = [];
  const cached: string[] = [];
  const g = {
    cam: { y: 10 },
    cache(key: string, draw: () => void) {
      cached.push(key);
      draw();
    },
    rod(a: Point, b: Point) {
      points.push(a, b);
    },
    tri(a: Point, b: Point, c: Point) {
      points.push(a, b, c);
    },
    quad(a: Point, b: Point, c: Point, d: Point, colour: unknown) {
      points.push(a, b, c, d);
      colours.push(colour);
    },
    glow(_x: number, y: number) {
      glows.push(y);
    },
  };
  const run = {
    p: { x: 1, z: 3 },
    craters: [{ x: 2, z: 3, radius: 3, depth: 0.65 }],
    sortie: { camps: [{ nests: [{ x: 2, z: 3 }] }] },
  } as unknown as Run;
  let broken = false;
  const field: Field = {
    draw: (_cam, _time, _steady, also) => also(),
    solids: [slab, { ...slab, y: 16.38 }],
    height: () => 9.5,
    stands: (i: number) => !broken || i === 1,
  };
  setFrame({ g, run, field, prefs: { steady: false }, screen: REF_SCREEN } as unknown as Frame);
  return {
    g,
    run,
    field,
    points,
    colours,
    glows,
    cached,
    breakFloor: () => {
      broken = true;
    },
  };
}
test('a camp owns its outdoor nest only, even under an active upstairs nest', () => {
  const { cached, glows, points } = room();
  drawInteriorNest({ ...nest, lift: 9.5 }, 1);
  drawInteriorNest({ ...nest, t: -0.2 }, 1);
  assert.equal(points.length, 0);
  drawInteriorNest(nest, 1);
  assert.equal(cached.length, 1);
  drawInteriorNest({ ...nest, id: 900 }, 5);
  assert.equal(cached[1], cached[0]);
  assert.ok(points.length > 300);
  assert.ok(glows.length > 0 && glows.every((y) => y > 13 && y < 14.5));
});
test('an enclosed nest fits its hit volume through damage and death and leaves no unsupported shell', () => {
  for (let id = 0; id < 12; id++) {
    const { points, glows, colours, breakFloor } = room();
    const center = 2 + id * 0.1;
    for (const hp of [10, 2, 0]) {
      points.length = glows.length = colours.length = 0;
      drawInteriorNest({ ...nest, x: center, hp, id, hurt: 0.16 }, id * 0.412);
      assert.ok(points.length > 100);
      for (const [x, y, z] of points) {
        assert.ok(y >= 13 && y <= 14.5);
        assert.ok(Math.hypot(x - center, z - 3) <= 0.95);
      }
      assert.equal(glows.length > 0, hp > 0);
      assert.equal(colours.includes('#33121e'), hp === 2);
    }
    breakFloor();
    points.length = 0;
    drawInteriorNest({ ...nest, x: center, hp: 0, id }, 4);
    assert.equal(points.length, 0);
  }
});
test('scan contacts, ground effects and rank markers respect rotated and destroyed slabs', () => {
  const { field, run, breakFloor } = room();
  const low = { x: 2, z: 3, y: 10 },
    high = { ...low, y: 14 };
  assert.equal(deckAt(field, 5, 3, 14), 13);
  assert.equal(deckAt(field, 2, 5, 14), undefined);
  assert.equal(boots(nest), 13);
  assert.equal(boots({ ...nest, lift: 9.5 }), 8.85);
  assert.equal(onFloor(field, low, 9.5, nest, 13), false);
  assert.equal(onFloor(field, low, 13, nest, 13), true);
  assert.ok(shotClearance(run, low, high) < 1);
  for (const [appearance, hp, y] of [
    [0.3, 3, 11.9],
    [1, 0, 12.5],
    [1, 3, 13],
  ] as const)
    assert.deepEqual(under({ ...nest, kind: 'husk', appearance, hp }, 2, 3, y), { y: 13.046, toward: 0, trim: true });
  breakFloor();
  assert.equal(shotClearance(run, low, high), 1);
  assert.equal(supported(field, 2, 3, 13), false);
  assert.equal(supported(field, 2, 3, 16.5), true);
});

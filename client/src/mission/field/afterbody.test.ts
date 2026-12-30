import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandHull } from '../keel/commandHull.ts';
import type { G, Picture, Point } from '../render/g.ts';
import { afterbody, stranded } from './afterbody.ts';
import { beached } from './beached.ts';
import { rand, reseed } from './kit.ts';
import { surface } from './surface.ts';
import { survey } from './survey.ts';
import { weather } from './weather.ts';

function wreck() {
  const triangles = new Map<string, Parameters<G['tri']>[3]>();
  const rods: Parameters<G['rod']>[] = [];
  const boxes: Parameters<G['box']>[] = [];
  const g: Partial<G> = {
    tri: (a, b, c, color) => void triangles.set([a, b, c].join(), color),
    rod: (...args) => void rods.push(args),
    box: (...args) => void boxes.push(args),
    tile() {},
    quad() {},
  };
  reseed();
  beached(g as G, () => ({}) as Picture);
  return { g: g as G, triangles, rods, boxes };
}

test('the afterbody retains the Keel plating, raised bridge and all four cold drive sockets in the wreck batch', () => {
  const { triangles, rods } = wreck();
  const hull = commandHull(0);
  const plates = hull.faces.filter(({ a, b, c }) => [a, b, c].every(([x, y]) => x < 0 && y > -5));
  assert.ok(plates.length > hull.faces.length / 2);
  for (const { a, b, c, lit } of plates) {
    const world = [a, b, c].map(stranded);
    const color = triangles.get(world.join());
    assert.ok(color);
    if (lit) assert.equal(color, '#080c11');
    for (const [x, y, z] of world) {
      assert.ok(Math.abs(x) < 18 && Number.isFinite(y));
      assert.ok(z > -32 && z <= 22);
    }
  }
  for (const {
    at: [x, y, z],
    radius,
  } of hull.engines) {
    const end = stranded([x - 0.28 * radius, y, z]);
    assert.ok(rods.some(([, to, , color]) => color === '#080c11' && to.every((v, i) => v === end[i])));
  }
});

test('the split clears the survey rail and leaves the lock, breach and seeded scenery in place', () => {
  const { g, boxes } = wreck();
  assert.ok(boxes.some(([x, y, z, w, h]) => x === 0 && y === 2.2 && z === -86.09 && w === 5.15 && h === 4.5));
  assert.ok(boxes.some(([x, y, z, w, h]) => x === 6 && y === 7.8 && z === -45.5 && w === 0.4 && h === 16));
  // The two original seed positions before terrain decoration and the breach cabling.
  assert.equal(rand(), 0.33160820067860186);
  reseed();
  weather(g);
  assert.equal(rand(), 0.33307418785989285);
  for (let i = 0; i <= 18 * 60; i++) {
    const { x, z } = survey(i / 60);
    const distance = Math.hypot(Math.max(0, Math.abs(x) - 18), Math.max(0, -32 - z, z - 23));
    assert.ok(distance > 12);
  }
});

test('the emblem and the pressure bays on the starboard side are fixed to the hull behind the split', () => {
  const faces: Point[][] = [];
  const sink = { tri: (...at: Point[]) => void faces.push(at.slice(0, 3)), quad() {}, rod() {} } as unknown as G;
  const split = Array.from({ length: 9 }, (_, i): Point => [14 * Math.cos((i * Math.PI) / 8), 10, -32]);
  const { width } = afterbody(sink, split);
  /** The outermost plate at `y`, `z`, or nothing where the hull has none. */
  const flank = (y: number, z: number) =>
    Math.max(
      ...faces.map(([a, b, c]) => {
        const area = (p: Point, q: Point) => (p[1] - y) * (q[2] - z) - (q[1] - y) * (p[2] - z);
        const [u, v, w] = [area(b!, c!), area(c!, a!), area(a!, b!)];
        const whole = u + v + w;
        if (Math.abs(whole) < 1e-9 || Math.min(u / whole, v / whole, w / whole) < 0) return -Infinity;
        return (u * a![0] + v * b![0] + w * c![0]) / whole;
      }),
    );
  assert.ok(Math.abs(width + 0.044 * (-19 + 86) - flank(9.1, -19)) < 0.01, 'the emblem lies on its plate');

  let bays = 0;
  const bay = {
    ...Object.fromEntries(['tri', 'rod', 'box', 'tile', 'sprite', 'glow'].map((name) => [name, () => {}])),
    quad(a: Point, b: Point, c: Point) {
      // Each bay's back plate faces starboard, 1.98 by 4.24 m.
      if (Math.abs(b[1] - a[1] - 4.24) > 0.01 || Math.abs(c[2] - b[2] - 1.98) > 0.01) return;
      const [y, z] = [(a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
      bays++;
      if (z > -32) assert.ok(a[0] - flank(y, z) < 0.6, `a bay hangs ${a[0] - flank(y, z)} m off the hull at z ${z}`);
    },
  } as unknown as G;
  surface(bay);
  assert.ok(bays > 0);
});

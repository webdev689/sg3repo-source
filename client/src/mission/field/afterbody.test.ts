import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandHull } from '../keel/commandHull.ts';
import type { G, Picture } from '../render/g.ts';
import { stranded } from './afterbody.ts';
import { beached } from './beached.ts';
import { rand, reseed } from './kit.ts';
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

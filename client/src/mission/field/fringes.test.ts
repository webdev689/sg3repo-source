import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Picture } from '../render/g.ts';
import { routes, track } from './apron.ts';
import { fringe, rooted, yardEdges, yardRevision } from './fringes.ts';
import { height, roadZ } from './ground.ts';
import { flora, rand, reseed, species } from './kit.ts';
import { surface } from './surface.ts';
import { grit, terrain } from './terrain.ts';
import { trench } from './trench.ts';
import { plant, sprig, understory } from './understory.ts';

type Root = { x: number; z: number; h: number; kind: number };
function record(draw: (g: G) => void) {
  const plants: Root[] = [],
    shoots: Root[] = [];
  let faces = 0;
  const calls: Partial<G> = {
    tri() {
      faces++;
    },
    sprite(sheet, x, y, z, w, h, _deck, style) {
      assert.ok(typeof style === 'object');
      const small = sheet === understory[0];
      const kind = small ? style.cell! % 16 : flora.indexOf(sheet);
      assert.ok(kind >= 0 && kind < 12);
      // Reuse the production inset and aspect. Each leaf, even at the far side of a seed cup, has its own grade.
      const check: Pick<G, 'sprite'> = {
        sprite(page, _x, foot, _z, width) {
          assert.equal(sheet, page);
          assert.equal(y, foot);
          assert.equal(w, width);
        },
      };
      (small ? sprig : plant)(check, kind, x, height(x, z), z, h);
      (small ? shoots : plants).push({ x, z, h, kind });
    },
  };
  const g = new Proxy(calls, { get: (o, k): unknown => Reflect.get(o, k) ?? (() => undefined) }) as G;
  flora.push(...species.map(() => ({}) as Picture));
  understory.push({} as Picture);
  try {
    draw(g);
  } finally {
    flora.length = 0;
    understory.length = 0;
  }
  return { plants, shoots, faces };
}

test('all twelve herbarium plants and their low growth follow the basin, trench and seed cups', () => {
  reseed();
  const basin = record(terrain),
    bank = record(trench),
    cups = record(surface);
  assert.equal(new Set(basin.plants.map((p) => p.kind)).size, 12);
  for (const { plants, shoots } of [basin, bank, cups]) {
    assert.ok(plants.length > 0 && shoots.length > 0);
    for (const { x, z } of shoots) {
      assert.ok(Math.abs(z - roadZ) >= 6);
      if (z > -151 && z < -145) assert.ok(Math.abs(x) >= 15 && Math.abs(x - 40) >= 6);
    }
  }
});

test('each chip on a steep bank has a buried foot on both sides and an exposed cap', () => {
  const grade = (x: number, z: number) => 3 + x * 0.68 - z * 0.43;
  let faces = 0;
  const g: Pick<G, 'tri' | 'sprite'> = {
    sprite: () => undefined,
    tri(a, b, c) {
      for (const [x, y, z] of [a, b]) assert.ok(y < grade(x, z));
      assert.ok(c[1] > grade(c[0], c[2]));
      faces++;
    },
  };
  for (let i = 0; i < 30; i++) fringe(g, i, 9, 4, grade);
  assert.ok(faces > 0 && faces % 4 === 0);
});

test('one-sided grades seat original and fine foliage at an exclusion without bending tree roots', () => {
  const grade = (x: number, z: number) => (x < 0 ? undefined : 3 + x * 0.37 - z * 0.21);
  let small = 0,
    large = 0;
  const calls: Pick<G, 'sprite' | 'tri'> = {
    sprite(page, _x, _y, _z, _w, _h, _deck, style) {
      assert.ok(typeof style === 'object');
      if (page === flora[0]) {
        assert.equal(style.dx, 0);
        assert.equal(style.dz, 0);
      } else {
        assert.ok(Math.abs(style.dx! - 0.37) < 1e-8);
        assert.ok(Math.abs(style.dz! + 0.21) < 1e-8);
      }
      if (page === understory[0]) small++;
      else large++;
    },
    tri: () => undefined,
  };
  flora.push(...species.map(() => ({}) as Picture));
  understory.push({} as Picture);
  try {
    for (let k = 0; k < 4; k++) rooted(calls as G, k, 0, k, 1, grade);
    for (let i = 0; i < 8; i++) fringe(calls, 0, i, 0, grade);
    assert.equal(large, 4);
    assert.ok(small > 0);
  } finally {
    flora.length = 0;
    understory.length = 0;
  }
});

test('yard shoots and stone chips spare the ring, repair, tracks and relays, and a blast changes only its footprint', () => {
  reseed();
  const baseline = record((g) => yardEdges(g, () => 0));
  assert.equal(rand(), 0.3836743114516139, 'independent of the seeded wreck and grit');
  assert.ok(baseline.faces > 0 && baseline.faces < 550);
  const roots = baseline.shoots;
  assert.ok(roots.length > 90 && roots.length < 320);
  assert.equal(new Set(roots.map((r) => r.kind)).size, 12);
  for (const { x, z, h } of roots) {
    assert.ok(x <= 35 && Math.hypot(x, z + 101) > 5 && h < 0.42);
    for (const [u, v] of routes) {
      assert.ok(Math.hypot(x - u, z - v) >= 5);
      for (let i = 0; i < 100; i++) {
        const p = track(u, v, i / 100);
        assert.ok(Math.hypot(x - p.x, z - p.z) > 2.8);
      }
    }
  }
  const pit = roots[0]!;
  const depth = (x: number, z: number) => 0.42 * Math.max(0, 1 - ((x - pit.x) ** 2 + (z - pit.z) ** 2) / 9) ** 2;
  assert.deepEqual(
    record((g) => grit(g, depth)).shoots,
    roots.filter(({ x, z }) => depth(x, z) === 0),
  );
  assert.deepEqual(record((g) => grit(g, () => 0)).shoots, roots);
  const panel = { x: pit.x, z: pit.z };
  const warm = yardRevision([]),
    loaded = yardRevision([panel]);
  assert.notEqual(warm, loaded);
  const hit = { ...panel, hp: 0 };
  assert.equal(yardRevision([hit]), loaded);
  assert.notEqual(yardRevision([{ ...panel, x: pit.x + 1 }]), loaded);
  const covered = record((g) => grit(g, () => 0, [panel]));
  assert.ok(covered.shoots.every((p) => Math.abs(p.x - pit.x) >= 0.55 || Math.abs(p.z - pit.z) >= 0.55));
  const edge = record((g) => yardEdges(g, (x, z) => (Math.hypot(x - pit.x - 1.05, z - pit.z) < 1 ? 0.2 : 0)));
  assert.ok(
    edge.shoots.every((p) => p.x !== pit.x || p.z !== pit.z),
    'a sheltered centre cannot suspend the leaves over a cut',
  );
});

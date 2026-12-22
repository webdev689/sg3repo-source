import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Picture, Point } from '../render/g.ts';
import { depthOf } from '../scene/destruction.ts';
import { craterRevision, excavate, type Crater } from './apron.ts';

test('the soil is dug again when, and only when, a crater is cut, deepened or filled', () => {
  const pit = { x: 3, z: -100, radius: 2.6, depth: 0.36 };
  const none = craterRevision([]);
  const cut = craterRevision([pit]);
  assert.notEqual(cut, none);
  assert.equal(craterRevision([{ ...pit }]), cut, 'the same list, parsed again');
  const deeper = craterRevision([{ ...pit, depth: 0.4 }]);
  assert.notEqual(deeper, cut);
  assert.notEqual(craterRevision([]), deeper);
});

test('a new crater digs again only the soil it touches, and the whole of it is as one digging leaves it', () => {
  type Tile = readonly [Point, Point, Point, Point, unknown];
  /** The soil of a field whose batches are kept from frame to frame, as the renderer keeps them. */
  const field = () => {
    const batches = new Map<string, { revision: string; tiles: Tile[] }>();
    let into: Tile[] = [],
      dug = 0;
    const g: Pick<G, 'cache' | 'tile'> = {
      cache(key, draw, revision = '') {
        let batch = batches.get(key);
        if (batch?.revision !== revision) {
          batch = { revision, tiles: [] };
          batches.set(key, batch);
          into = batch.tiles;
          draw();
        }
      },
      tile(_soil, p, q, r, s, uv) {
        dug += (q[0] - p[0]) * (s[2] - p[2]);
        into.push([p, q, r, s, uv]);
      },
    };
    /** Draws the soil and says how much of it, square metres, was dug for it. */
    const draw = (craters: readonly Crater[]) => {
      dug = 0;
      excavate(g as G, {} as Picture, craters, (x, z) => depthOf(craters, x, z));
      return Math.round(dug);
    };
    return { draw, tiles: () => [...batches.values()].flatMap((batch) => batch.tiles) };
  };
  const kept = field();
  assert.equal(kept.draw([]), 96 * 60);
  const craters: Crater[] = [];
  for (let i = 0; i < 24; i++) {
    craters.push({ x: ((i * 37) % 60) - 30, z: -92 - ((i * 23) % 46), radius: i % 4 ? 2.4 : 4, depth: 0.5 });
    const dug = kept.draw(craters);
    assert.ok(dug > 0 && dug <= 2 * 24 * 3 * 4, 'crater ' + i + ' dug ' + dug + ' of 5760 square metres');
    assert.equal(kept.draw(craters.map((c) => ({ ...c }))), 0, 'the same craters, parsed again, dig nothing');
  }
  const once = field();
  once.draw(craters);
  assert.deepEqual(kept.tiles(), once.tiles());
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { bearing, scatter, skins } from '../scene/fragments.ts';
import { drawCoverPanel, drawImpact, type ImpactArt } from './impactArt.ts';
import { PIXELS } from '../render/repaintedForTests.ts';

function record(draw: (g: G) => void) {
  const batches: [string, ...unknown[]][] = [];
  const g = { cam: { x: 0, y: 2, z: -90, yaw: 0, pitch: 0 } } as G;
  for (const name of ['box', 'quad', 'tri', 'rod', 'glow', 'light', 'sprite'] as const) {
    g[name] = (...values: unknown[]) => {
      batches.push([name, ...values]);
    };
  }
  draw(g);
  return batches;
}

const panel: ImpactArt = {
  x: 2,
  y: 0.9,
  z: -98,
  w: 0.96,
  h: 1.8,
  d: 0.68,
  yaw: 0,
  dx: 0.8,
  dz: -0.6,
  seed: 0,
  paint: '#4f5e5e',
  broken: true,
};
const flat = () => 0;
test('an Operations barricade and its debris use the room geometry at the same frame', () => {
  for (const hp of [4, 2, 0]) {
    const room = record((g) => {
      const p = { ...panel, side: false, high: 1.8, scar: 0.9, hp };
      if (hp > 0) bearing(g, p, 0, skins[0]);
      else scatter(g, p, 0, skins[0], 0.5, flat);
    });
    const field = record((g) => {
      drawCoverPanel(g, 2, 0, -98, 0, 1.8, hp, 0.9, 0);
      if (!hp) drawImpact(g, panel, 0.5, flat);
    });
    assert.deepEqual(
      field.filter(([k]) => k !== 'sprite'),
      room,
    );
    assert.ok(room.length > 10);
  }
});

test('the wall rotates visible bullet scars with the plate and omits a broken panel', () => {
  const draw = (hp: number) => record((g) => drawCoverPanel(g, 30, 82, -97, Math.PI / 2, 1.8, hp, 0.9, 71));
  const hits = draw(2).filter(([k]) => k === 'tri');
  assert.equal(hits.length, 24);
  for (const [, p] of hits) {
    const [x, y, z] = p as [number, number, number];
    assert.ok(Math.abs(Math.abs(x - 30) - 0.331) < 1e-8);
    assert.ok(Math.abs(z + 97) < 0.25 && y > 82 && y < 83.8);
  }
  assert.equal(draw(0).length, 0);
});

test('structural fragments settle at the damaged local grade and stay put across seeks', () => {
  const wall = { ...panel, w: 8, h: 9, y: 87.5, yaw: 0.84 };
  const cut = (x: number, z: number) => 83 - 0.36 * Math.max(0, 1 - ((x - 2) ** 2 + (z + 98) ** 2) / 9) ** 2;
  const draw = (age: number, steady = false) => record((g) => drawImpact(g, wall, age, cut, steady));
  const settled = draw(9);
  assert.deepEqual(draw(880), settled);
  assert.deepEqual(draw(0.2, true), settled);
  assert.equal(draw(-1).length, 0);
  assert.ok(draw(0.12).some(([k]) => k === 'light'));
  assert.ok(!settled.some(([k]) => k === 'light' || k === 'glow' || k === 'sprite'));
  const blocks = settled.filter(([k]) => k === 'box');
  assert.ok(blocks.length >= 12);
  for (const piece of blocks) {
    const [x, y, z, , h] = piece.slice(1) as number[];
    assert.ok(Math.abs(y! - cut(x!, z!) - 0.38 * h!) < 1e-8);
  }
  assert.equal(record((g) => drawImpact(g, { ...wall, broken: false }, 9, cut)).length, 0);
});

test('a blast uses the cached mission cloud stamps and their cooling phases', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  let pixels = 0;
  class Stamp {
    getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return { ...PIXELS, putImageData: () => void pixels++ };
    };
  }
  Object.defineProperty(globalThis, 'OffscreenCanvas', { configurable: true, value: Stamp });
  try {
    const smoke = (age: number) => record((g) => drawImpact(g, panel, age, flat)).filter(([k]) => k === 'sprite');
    const first = smoke(0.22);
    assert.ok(first.length > 0 && pixels > 0);
    const painted = pixels;
    const replay = smoke(0.22);
    assert.deepEqual(first, replay);
    assert.equal(painted, pixels);
    assert.equal(smoke(3).length, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'OffscreenCanvas', original);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  }
});

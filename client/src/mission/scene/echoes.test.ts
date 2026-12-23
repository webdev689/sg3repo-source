// What the pilot catches sight of on the long walk: each shows once on the way in, and holds still on request.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { section } from '../passages.ts';

// The creatures' own art is loaded in a browser. Here only which one is asked for, and where, is of interest.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Hostiles={foot:{husk:0,skitter:0},aspect:{husk:1,skitter:1},frame(){}}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ fillRect() {} });
} as unknown as typeof OffscreenCanvas;
const { cellZ } = await import('../wreck/walkQuarantine.ts');
const { Hostiles } = await import('./elsewhere.ts');
const { echoes } = await import('./echoes.ts');

/** What is drawn at `z` of a run that has come as far as `far`: glows, hands on glass and creatures. */
function glimpse(z: number, { far = z, t = 1, steady = false } = {}) {
  const seen = { glows: [] as number[][], hands: 0, creatures: [] as string[] };
  (Hostiles as { frame: unknown }).frame = (kind: string, pose: string, age: number) => {
    seen.creatures.push(`${kind} ${pose} ${age.toFixed(2)}`);
    return {};
  };
  const g = {
    cam: { x: section(z)?.x ?? 0, y: 1.6, z, yaw: 0, pitch: 0 },
    glow: (...args: unknown[]) => void seen.glows.push([args[0], args[1], args[2], args[3], args[5]] as number[]),
    tile: () => void seen.hands++,
    sprite() {},
  } as unknown as G;
  echoes(g, { t, p: { z }, furthestZ: far } as unknown as Run, steady);
  return seen;
}

test('the eyes in the vent open ahead of the pilot, blink, and are gone before the pilot is under them', () => {
  const lit = (z: number, more = {}) => glimpse(z, more).glows.some((glow) => glow[4]! > 0.05);
  assert.equal(lit(327), false);
  for (const z of [325, 322, 320.4]) assert.equal(lit(z), true, `${z}`);
  assert.equal(lit(319), false);
  assert.equal(lit(322, { t: 3.15 }), false, 'a blink');
  assert.equal(lit(322, { t: 3.15, steady: true }), true, 'no blink with reduced motion');
  assert.equal(lit(322, { far: 300 }), false, 'nothing on the way back');
  const [left, , right] = glimpse(322).glows;
  assert.ok(right![0]! - left![0]! > 0.1, 'a pair, side by side');
});

test('a hand comes to the cell window as the pilot nears it, and leaves its print', () => {
  assert.equal(glimpse(cellZ + 6).hands, 0);
  assert.equal(glimpse(cellZ + 4).hands, 2);
  assert.equal(glimpse(cellZ + 1).hands, 1);
  assert.equal(glimpse(cellZ + 6, { far: cellZ - 9 }).hands, 1, 'the print stays');
});

test('one creature crosses the torn roof as the pilot walks in under it, and none with reduced motion', () => {
  const walks = (z: number, more = {}) => glimpse(z, more).creatures.filter((name) => name.startsWith('skitter walk'));
  assert.deepEqual(
    [16, 8].map((z) => walks(z).length),
    [0, 0],
  );
  assert.equal(walks(12).length, 1);
  assert.deepEqual(walks(12, { t: 1 }), walks(12, { t: 40 }), 'it moves with the pilot, not the clock');
  assert.deepEqual(walks(12, { steady: true }), []);
});

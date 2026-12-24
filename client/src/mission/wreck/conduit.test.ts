import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { box, face, rod } from '../render/geometry.ts';
import type { Run, Step } from '../run.ts';
import { drawConduit } from './conduit.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return {
      fillRect() {},
      fillText() {},
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    };
  };
} as unknown as typeof OffscreenCanvas;

type Phase = NonNullable<Run['rescue']>['phase'];
function render(phase: Phase | null, age = 0, steady = false, z = 430, step: Step = 'search', t = 3.213) {
  const batches: string[] = [],
    solids: number[] = [],
    lights: Parameters<G['light']>[] = [],
    glows: Parameters<G['glow']>[] = [],
    billboards: number[][] = [];
  const g: G = {
    cast() {},
    contact() {},
    cam: { x: 0, y: 1.61, z, yaw: 0, pitch: 0 },
    begin() {},
    end() {},
    dirty() {},
    model() {},
    project() {
      throw Error('unexpected projection');
    },
    cache: (key, draw) => {
      batches.push(key);
      draw();
    },
    light: (...args) => {
      lights.push(args);
    },
    glow: (...args) => {
      glows.push(args);
    },
    sprite: (_, x, y, z, w, h) => {
      billboards.push([x, y, z, w, h]);
    },
    box: (...args) => box(solids, ...args),
    rod: (...args) => {
      // Five-millimetre spark streaks are airborne particles.
      if (args[2] !== 0.005) rod(solids, ...args);
    },
    tri: (a, b, c, col) => face(solids, a, b, c, null, col),
    quad: (a, b, c, d, col) => face(solids, a, b, c, d, col),
    tile: (_, a, b, c, d) => face(solids, a, b, c, d, 0),
  };
  drawConduit(g, { t, step, rescue: phase ? { phase, age } : null }, steady);
  assert.ok(solids.every(Number.isFinite));
  return { batches, solids, lights, glows, billboards };
}

test('bulkhead closes behind the descent camera and tears only at conduit ignition', () => {
  assert.deepEqual(render(null, 0, false, 425.8, 'descent').batches, []);
  assert.deepEqual(render(null, 0, false, 430, 'search').batches, []);
  const sealed = render('find').batches;
  assert.ok(sealed.includes('wake/conduit-plates'));
  for (const step of ['eyes', 'radio'] as const) assert.deepEqual(render(null, 0, false, 430, step).batches, sealed);
  assert.deepEqual(render('blast', 0.519).batches, sealed);
  const open = render('blast', 0.52);
  assert.ok(open.batches.includes('wake/conduit-torn'));
  assert.ok(!open.batches.includes('wake/conduit-plates'));
  assert.ok(!open.batches.includes('wake/conduit-settled'));
});

test('the floor beacon only illuminates the drop site while bringing him to shelter', () => {
  const light = (p: Phase) => render(p).glows.filter((slot) => slot[4] === '#84fff5');
  assert.equal(light('find').length, 0);
  assert.ok(light('carry').some(([x, , z]) => x === -1.75 && z === 430));
  assert.deepEqual(light('carry'), light('lower'));
  assert.equal(light('blast').length, 0);
});

test('steady mode suppresses pulsing light and reduces the burst', () => {
  const a = render('find', 0, true);
  for (const t of [1.6, 5.41, 7.738]) {
    const b = render('find', 0, true, 430, 'search', t);
    assert.deepEqual(a.lights, b.lights);
    assert.deepEqual(
      a.glows.filter(([, , , radius]) => radius > 0.2).map((g) => g[5]),
      b.glows.filter(([, , , radius]) => radius > 0.2).map((g) => g[5]),
    );
  }
  assert.ok(render('blast', 0.67, true).lights[0]![4] < render('blast', 0.67).lights[0]![4]);
});

test('burst motion is seekable and disappears completely from the restored corridor', () => {
  const sample = render('blast', 0.964);
  assert.ok(sample.billboards.length > 12);
  const rest = render('done');
  assert.ok(rest.batches.includes('wake/conduit-settled'));
  assert.deepEqual(render('blast', 0.964), sample);
  assert.deepEqual(render('blast', 3.59), rest);
  assert.deepEqual(render(null, 0, false, 424.5, 'breach'), rest);
  for (const phase of ['aid', 'revive', 'loss'] as const) assert.deepEqual(render(phase), rest);
});

test('the entire width of the broken threshold stays clear at standing and jump height', () => {
  const { solids } = render('done');
  for (let i = 0; i < solids.length; i += 24) {
    // Skip faces wholly below the knees or above maximum boosted eye height.
    const vertices = [i, i + 8, i + 16];
    if (vertices.every((k) => solids[k + 1]! < 0.78) || vertices.every((k) => solids[k + 1]! > 3.31)) continue;
    // The connector is 3.4 m either side at the join. Past z=426 the
    // capsule centre is clamped to 2.7 m on either side of the wake bay.
    const half = vertices.some((k) => solids[k + 2]! <= 426) ? 3.1 : 2.8;
    assert.ok(
      vertices.every((k) => solids[k]! > half) || vertices.every((k) => solids[k]! < -half),
      JSON.stringify(vertices.map((k) => solids.slice(k, k + 3))),
    );
  }
});

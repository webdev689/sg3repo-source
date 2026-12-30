import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HollowState } from '../../rules/mission.ts';
import type { G } from '../render/g.ts';
import { drawHollow } from './hollow.ts';
import { drawSignal, pulseRate, readings, readPulse } from './hollowSignal.ts';
import { section } from '../passages.ts';

globalThis.OffscreenCanvas = class {
  width = 0;
  height = 0;
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
  }
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return { fillRect() {}, clearRect() {} };
  };
} as unknown as typeof OffscreenCanvas;

function camera(z: number) {
  const vertices: number[][] = [],
    textures: number[] = [];
  const g = {
    cam: { z },
    box(...args: number[]) {
      vertices.push(args.slice(0, 3));
    },
    rod(a: number[], b: number[]) {
      vertices.push(a, b);
    },
    tri(a: number[], b: number[], c: number[]) {
      vertices.push(a, b, c);
    },
    quad(a: number[], b: number[], c: number[], d: number[]) {
      vertices.push(a, b, c, d);
    },
    tile(sheet: OffscreenCanvas) {
      textures.push(sheet.width);
    },
    glow() {},
    light() {},
    cache(_: string, draw: () => void) {
      draw();
    },
  } as unknown as G;
  return { g, vertices, textures };
}
const state: HollowState = {
  taken: false,
  canCut: false,
  pickup: true,
  cuts: 0,
  threats: 0,
  beat: 0,
  since: 1,
  target: { x: -0.55, z: 426.5 },
  seals: [],
};

test('the pickup uses the full 120-pixel profile and leaves an empty cradle', () => {
  const { g, textures } = camera(429);
  drawHollow(g, { t: 1, hollow: state }, false);
  assert.deepEqual(textures, [120]);
  drawHollow(g, { t: 2, hollow: { ...state, taken: true } }, false);
  assert.deepEqual(textures, [120]);
});

test('the blade and the first growth already wait behind the blast, before the room starts the ward', () => {
  const drawn = (phase: 'carry' | 'blast' | 'revive') => {
    const { g, vertices, textures } = camera(430);
    drawHollow(g, { t: 1, rescue: { phase, age: 1 } }, false);
    return { blade: textures.length, growth: vertices.some(([, , z]) => Math.abs(z! - 417) < 0.3) };
  };
  assert.deepEqual(drawn('carry'), { blade: 0, growth: false });
  for (const phase of ['blast', 'revive'] as const) assert.deepEqual(drawn(phase), { blade: 1, growth: true });
});

test('broken seals clear the walking camera, immediately on steady, also on returning', () => {
  for (const [z, w] of [
    [417, 3.2],
    [398, 3.2],
    [346, 5.6],
  ] as const) {
    const s = section(z)!;
    function across(age: number, steady = false) {
      const { g, vertices } = camera(z + 1);
      const seal = { x: s.x, y: s.y, z, w, broken: age < 0 ? -1 : 10 };
      drawHollow(g, { t: 10 + age, hollow: { ...state, taken: true, seals: [seal] } }, steady);
      assert.ok(vertices.length > 0);
      assert.ok(vertices.every((v) => v.every(Number.isFinite)));
      return vertices.some(
        ([u, h, d]) => Math.abs(d! - z) < 0.33 && Math.abs(u! - s.x) < s.r - 0.26 && h! > s.y + 0.9 && h! < s.y + 3.45,
      );
    }
    assert.ok(across(-1));
    assert.ok(across(0.06));
    assert.ok(!across(0.06, true));
    assert.ok(!across(15));
  }
});

test('both instruments stay inside the expanded hull and draw finite geometry', () => {
  for (const [x, z] of [
    [-10.75, 364.5],
    [5.15, 335],
  ] as const) {
    const s = section(z)!;
    const { g, vertices, textures } = camera(z);
    drawSignal(g, { x, z, w: 1.85, d: 4.3, high: 4.8, kind: 'hull', broken: -1 }, s.y, 8, false);
    assert.ok(textures.includes(256));
    assert.ok(vertices.every((v) => v.every(Number.isFinite) && Math.abs(v[0]! - s.x) < s.r));
  }
});

test('the ward ECG follows all seven points of the star trace at Hale’s reported pulse', () => {
  assert.equal(pulseRate, 68);
  assert.equal(readings.length, 7);
  for (const [i, [x, y]] of readings.entries()) {
    const phase = (x - 3) / 89;
    // Sample just before wrapping at the last point.
    for (const cycle of [0, 7, 68]) {
      const { x: u, y: v, peak } = readPulse(((cycle + Math.min(phase, 1 - 1e-9)) * 60) / pulseRate);
      assert.ok(Math.hypot(x - u, y - v) < 1e-5);
      assert.equal(peak > 0.999, i === 2);
    }
  }
});

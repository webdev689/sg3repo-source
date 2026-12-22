import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latticeLook } from './appearance.ts';
import { exposure, LatticeBank } from './lattice.ts';
import type { Anim } from './anim.ts';
import type { G } from '../render/g.ts';
import { scarred } from './blood.ts';
import type { Cut } from '../scene/trauma.ts';

globalThis.ImageData = class {
  data: Uint8ClampedArray;
  constructor(w: number, h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }
} as unknown as typeof ImageData;

class Canvas {
  pixels: number[] = [];
  draws = 0;
  readonly getContext = (kind: '2d') => {
    assert.equal(kind, '2d');
    return {
      canvas: this,
      putImageData: (img: ImageData) => {
        this.pixels = Array.from(new Uint32Array(img.data.buffer));
      },
      drawImage: () => {
        this.draws++;
      },
      clearRect: () => {},
      fillRect: () => {},
    };
  };
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

// A two-pixel test cell per pose, using the real sparse encoding. One opaque marker
// identifies each body. Its horizontal position identifies the walk direction.
function sample() {
  const clips = ['idle_0', 'walk_1', 'walk_7', 'death_0'];
  const anims: Record<string, Anim> = {};
  const n = 24,
    frames = n * clips.length;
  const header = 16 + 20 * n + 4 * (n + frames + 1);
  const raw = new ArrayBuffer(header + 6 * frames);
  const bytes = new Uint8Array(raw);
  const put = (at: number, num: number) => new DataView(raw).setUint32(at, num, true);
  bytes.set([76, 65, 84, 49, 2, 1, n]);
  put(8, n);
  put(12, frames);
  const variants = [0, 1, 2].map((v) => ({ seed: v * 8 }));
  for (const [motion] of variants.entries()) {
    clips.forEach((clip, j) => {
      anims[motion + '_' + clip] = { count: 1, base: motion * 4 + j, duration: 1, loop: j !== 3 };
    });
  }
  for (let i = 0; i < n; i++) {
    const off = 16 + 20 * i;
    bytes.set([i >> 3, i % 8, i >> 3], off);
    put(off + 4, i);
    put(off + 8, i);
    put(off + 12, i * 4);
    put(off + 16, 4);
    put(16 + 20 * n + i * 4, 0xff000001 + i);
  }
  const offsets = 16 + 24 * n;
  for (let i = 0; i < frames; i++) {
    put(offsets + i * 4, header + 6 * i);
    bytes.set([Number(i % 4 === 2), 0, 1, i >> 2, 0, 255], header + 6 * i);
  }
  put(offsets + frames * 4, raw.byteLength);
  const open = () => new LatticeBank('skitter', { w: 2, h: 1, n: 3, anims }, variants, raw);
  return { open, bytes };
}

test('each spawn owns one surface, keeps its silhouette on death and mirrors the correct direction', () => {
  const bank = sample().open();
  const run = 1631;
  let dirty = 0;
  const g = {
    dirty: () => {
      dirty++;
    },
  };
  bank.beginRun(run);
  const seen = new Set<number>();
  for (let id = 1; id <= 24; id++) {
    const { host, family } = latticeLook(run, 'skitter', id);
    const color = 0xff000001 + 8 * host + family;
    const cel = bank.frame('walk', 0, id, 1, g);
    const view = cel as unknown as Canvas;
    seen.add(view.pixels[0]!);
    assert.deepEqual(view.pixels, [color, 0]);
    const pose = exposure(cel);
    assert.equal(bank.frame('walk', 0, id, 1, g), cel);
    assert.equal(bank.frame('walk', 0, id, 7, g), cel);
    assert.deepEqual(view.pixels, [0, color]);
    assert.notEqual(exposure(cel), pose);
    assert.equal(bank.frame('death', 5, id, 0, g), cel);
    assert.ok(view.pixels.includes(color));
  }
  assert.equal(seen.size, 24);
  assert.equal(dirty, 24 * 3);
  const first = bank.frame('idle', 0, 1, 0, g);
  const fixed = bank.frame('idle', 0, 1, 0);
  assert.notEqual(first, fixed);
  assert.deepEqual((fixed as unknown as Canvas).pixels, [0xff000009, 0]);
  bank.beginRun(run);
  const next = bank.frame('idle', 0, 1, 0, g);
  assert.notEqual(first, next);
  assert.equal(exposure(first), exposure(next));
  assert.equal(fixed, bank.frame('idle', 0, 1, 0));
});

test('dry wounds cannot freeze animation when a surface is reused', () => {
  const bank = sample().open();
  const g = { dirty: () => {} } as unknown as G;
  const wound = { born: 0, tier: 1, width: 0, height: 0, side: 1 } as Cut;
  const draw = (dir: number) => scarred(g, bank.frame('walk', 0, 1, dir, g), [wound], 5, 1, 0) as unknown as Canvas;
  assert.equal(draw(1).draws, 1);
  assert.equal(draw(1).draws, 1);
  assert.equal(draw(7).draws, 2);
});

test('a stale or mismatched art bank fails before entering the mission', () => {
  for (const p of [0, 4, 6, 16, 18, 28, 32]) {
    const { bytes, open } = sample();
    bytes[p] = 255;
    assert.throws(open, /Invalid Lattice/);
  }
});

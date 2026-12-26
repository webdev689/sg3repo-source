import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { bladeFlight, separate } from './sever.ts';
import { test } from 'node:test';
import { latticeLook } from './appearance.ts';
import { exposure, LatticeBank } from './lattice.ts';
import type { Anim } from './anim.ts';
import type { G, Picture } from '../render/g.ts';
import { sent } from '../render/repainted.ts';
import { scarred } from './blood.ts';
import type { Cut } from '../scene/trauma.ts';

class Canvas {
  pixels: number[] = [];
  draws = 0;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = (kind: '2d') => {
    assert.equal(kind, '2d');
    return {
      canvas: this,
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      getImageData: () => assert.fail('a body is read back from its canvas'),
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

test('a body, and the part a blade took of it, are sent to the GPU as they were painted', () => {
  const bank = sample().open();
  const live = { dirty: () => {} };
  const shown = (picture: Picture) => {
    // Nothing is sent of a picture with nothing in it.
    let texels = [0, 0];
    const writeTexture = (_to: unknown, data: Uint32Array) => void (texels = [...data]);
    assert.ok(sent({ writeTexture } as unknown as GPUQueue, picture, {} as GPUTexture));
    return texels;
  };
  for (let id = 1; id <= 24; id++)
    for (const cut of [false, true]) {
      const pictures = cut ? bank.sever(5, id, live) : { body: bank.frame('walk', 0, id, 1, live), part: undefined };
      for (const picture of [pictures.body, pictures.part])
        if (picture) assert.deepEqual(shown(picture), (picture as unknown as Canvas).pixels);
    }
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

test('blade masks take the neck, hip, shoulder or shell on the same side as the mirrored native anatomy', () => {
  for (const [kind, motion, x, y, staysX, staysY] of [
    ['husk', 0, 65, 45, 80, 45],
    ['husk', 1, 81, 27, 80, 47],
    ['husk', 2, 85, 68, 75, 68],
    ['husk', 3, 94, 43, 80, 43],
    ['skitter', 0, 90, 35, 70, 35],
    ['skitter', 1, 90, 35, 70, 35],
    ['skitter', 2, 94, 35, 70, 35],
  ] as const) {
    for (const mirror of [false, true]) {
      const idx = (x: number, y: number) => y * 160 + (mirror ? 159 - x : x);
      const body = new Uint32Array(160 * 96),
        part = new Uint32Array(body.length);
      const cast = idx(x, y),
        keep = idx(staysX, staysY);
      body[cast] = 43;
      body[keep] = 77;
      const center = separate(body, part, 160, kind, motion, mirror, 0);
      assert.equal(center, (mirror ? -1 : 1) * (x - 79.5));
      assert.deepEqual([body[cast], part[cast], body[keep], part[keep]], [0, 43, 77, 0]);
    }
  }
});

test('each slash separates on contact, lifts along its own arc and comes to rest deterministically', () => {
  for (const kind of ['skitter', 'husk'] as const) {
    const flight = (cut: Parameters<typeof bladeFlight>[1], age = 0.2) => bladeFlight(kind, cut, age, 1);
    for (const cut of ['left', 'right', 'rise', 'plunge'] as const) {
      assert.deepEqual(flight(cut, 0), { across: 0, lift: 0, forward: 0 });
      assert.ok(flight(cut).lift > 0);
      assert.ok(flight(cut).forward > 0);
      assert.deepEqual(flight(cut, 1), flight(cut, 90));
      assert.equal(flight(cut, 1).lift, 0);
    }
    assert.ok(flight('left').across < flight('right').across);
    assert.ok(flight('rise').lift > flight('right').lift);
    assert.ok(flight('plunge').lift < flight('right').lift);
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const data = JSON.parse(readFileSync(join(stage, ART['mission/hostiles/data'][0]), 'utf8')) as {
    pages: Record<string, ConstructorParameters<typeof LatticeBank>[1]>;
    variants: Record<string, ConstructorParameters<typeof LatticeBank>[2]>;
  };
  for (const kind of ['husk', 'skitter'] as const) {
    test(
      kind + ' blade deaths retain every pixel from the same spawn across all families, including after rollback',
      () => {
        const raw = inflateSync(readFileSync(join(stage, ART[`mission/hostiles/${kind}`][0])));
        const bank = new LatticeBank(kind, data.pages[kind]!, data.variants[kind]!, new Uint8Array(raw).buffer);
        bank.beginRun(1631);
        let dirty = 0;
        const live = { dirty: () => dirty++ };
        const shapes = new Set<number>();
        const count = kind === 'husk' ? 80 : 24;
        for (let id = 0; id < count; id++) {
          const look = latticeLook(1631, kind, id);
          shapes.add(look.host * 8 + look.family);
          // A neck could slip back into the torso for just one exposure as
          // the head fell past the collar. Check every drawing in that fall.
          if (kind === 'husk' && (look.host + look.family + 1) % 4 === 1) {
            const clip = data.pages.husk!.anims['1_death_0']!;
            for (let n = 0; n < clip.count; n++) {
              const age = ((n + 0.5) * clip.duration) / clip.count;
              const part = bank.sever(age, id, live).part as unknown as Canvas;
              assert.ok(part.pixels.some(Boolean), 'Husk ' + id + ' lost its head layer at frame ' + n);
            }
          }
          for (const age of [0.1, 0.35, 0.7, 3]) {
            const native = (bank.frame('death', age, id, 0, live) as unknown as Canvas).pixels;
            const prev = dirty;
            const hit = bank.sever(age, id, live);
            const body = (hit.body as unknown as Canvas).pixels;
            const part = (hit.part as unknown as Canvas).pixels;
            assert.ok(part.some(Boolean) && body.some(Boolean), kind + ' ' + id + ' at ' + age);
            assert.ok(native.every((pixel, i) => pixel === (body[i] || part[i]) && !(body[i] && part[i])));
            assert.equal(bank.sever(age, id, live).part, hit.part);
            assert.equal(dirty, prev + 2);
            const restored = (bank.frame('death', age, id, 0, live) as unknown as Canvas).pixels;
            assert.ok(native.every((pixel, i) => restored[i] === pixel));
          }
        }
        assert.equal(shapes.size, count);
      },
    );
  }
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

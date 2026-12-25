import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latticeLook, latticePigment } from './appearance.ts';
import { exposure } from './lattice.ts';
import { FlickerArt } from './flickerArt.ts';
import { sent } from '../render/repainted.ts';

class Canvas {
  readonly width = 160;
  readonly height = 112;
  pixels = new Uint32Array(this.width * this.height);
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return {
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(4 * width * height),
      }),
      getImageData: () => assert.fail('a frame is read back from its canvas'),
      putImageData: (image: ImageData) => this.pixels.set(new Uint32Array(image.data.buffer)),
    };
  };
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

const clips = ['idle', 'listen', 'walk', 'hurt', 'charge', 'fire', 'recover', 'stun', 'shift', 'death', 'burst'];

// Two ticks per clip, a pigmentable shard at the muzzle and one unmodified
// spark. Use the sockets to identify the family, clip, facing and frame.
function sample() {
  const frames = 3 * clips.length * 8 * 2;
  const header = [0x334b4c46, 2, frames, clips.length, ...clips.map(() => 2), 0xfe4541bb, 0xff403ab3];
  const base = 4 * (header.length + frames + 1);
  const raw = new ArrayBuffer(base + 39 * frames);
  const bytes = new Uint8Array(raw);
  const view = new DataView(raw);
  new Uint32Array(raw, 0, header.length).set(header);
  for (let i = 0; i <= frames; i++) {
    const offset = base + 39 * i;
    view.setUint32(4 * (header.length + i), offset, true);
    if (i === frames) break;
    const x = 50 + (i % 16);
    const family = Math.floor(i / (16 * clips.length));
    const clip = Math.floor(i / 16) % clips.length;
    [x, 42, 78.5, 12 + family, 67, 38 + clip, 88, 41].forEach((v, j) => view.setFloat32(offset + 4 * j, v, true));
    bytes.set([x, 42, 2, 0, 0, 1, 0], offset + 32);
  }
  return { raw, bytes, base };
}

test('mirrored arms, muzzle and pigment stay with each spawn from listen to burst', () => {
  const bank = new FlickerArt(sample().raw);
  const seed = 1847;
  bank.beginRun(seed);
  const seen = new Set<string>();
  let dirty = 0;
  const g = {
    dirty: () => {
      dirty++;
    },
  };
  for (let id = 0; id < 24; id++) {
    const look = latticeLook(seed, 'flicker', id);
    seen.add(look.family + '/' + look.mirrored);
    const reflect = (x: number) => (look.mirrored ? 159 - x : x);
    const facing = look.mirrored ? 2 : 6;
    const first = bank.frame(id, 'listen', 0, 6, g);
    for (const [i, clip] of clips.entries()) {
      const frame = bank.frame(id, clip, 1, 6, g);
      assert.equal(frame.picture, first.picture);
      assert.equal(bank.frame(id, clip, 0.75, 6, g), frame);
      const x = 50 + 2 * facing + 1;
      assert.deepEqual(frame.head, [reflect(78.5), 12 + look.family]);
      assert.deepEqual(frame.hands, [
        [reflect(67), 38 + i],
        [reflect(88), 41],
      ]);
      assert.deepEqual(frame.bore, [reflect(x), 42]);
      const { pixels } = frame.picture as unknown as Canvas;
      assert.equal(pixels[42 * 160 + reflect(x)], latticePigment(0xff4541bb, look));
      assert.equal(pixels[42 * 160 + reflect(x + 1)], 0xff403ab3);
      assert.equal(pixels[42 * 160 + reflect(x - 1)], 0);
      assert.equal(exposure(frame.picture), (look.family * clips.length + i) * 16 + facing * 2 + 1);
    }
  }
  assert.equal(seen.size, 6);
  assert.equal(dirty, 24 * (1 + clips.length));
});

test('a frame is sent to the GPU as it was painted', () => {
  const bank = new FlickerArt(sample().raw);
  const { picture } = bank.frame(8, 'charge', 0.6, 0);
  let texels = new Uint32Array();
  const writeTexture = ({ mipLevel }: { mipLevel: number }, data: Uint32Array<ArrayBuffer>) => {
    if (!mipLevel) texels = data;
  };
  assert.ok(sent({ writeTexture } as unknown as GPUQueue, picture, {} as GPUTexture));
  assert.deepEqual(texels, (picture as unknown as Canvas).pixels);
});

test('a replay gets a fresh surface and the same sampled pose', () => {
  const bank = new FlickerArt(sample().raw);
  bank.beginRun(37);
  const first = bank.frame(8, 'charge', 0.6, 0);
  bank.beginRun(37);
  const replay = bank.frame(8, 'charge', 0.6, 0);
  assert.notEqual(replay.picture, first.picture);
  assert.deepEqual(replay.bore, first.bore);
  assert.deepEqual((replay.picture as unknown as Canvas).pixels, (first.picture as unknown as Canvas).pixels);
  assert.equal(exposure(replay.picture), exposure(first.picture));
});

test('invalid bank lengths and out-of-bounds colour runs fail closed', () => {
  for (const at of [0, 4, 8, 12, 16]) {
    const { bytes, raw } = sample();
    bytes[at] = 255;
    assert.throws(() => new FlickerArt(raw), /Invalid Flicker/);
  }
  for (const at of [32, 33, 34, 35]) {
    const { bytes, raw, base } = sample();
    for (let i = base; i < bytes.length; i += 39) bytes[i + at] = 255;
    const bank = new FlickerArt(raw);
    assert.throws(() => bank.frame(1, 'idle', 0, 0), /Invalid Flicker/);
  }
});

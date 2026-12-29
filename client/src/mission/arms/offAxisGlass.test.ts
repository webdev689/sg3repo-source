import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GunAtlas } from './firearmAtlas.ts';
import { offAxisGlass, restorePrism } from './offAxisGlass.ts';
import { prepareReady } from './readyPlate.ts';

// Four bands of the folded prism, a clear gap and a solid housing pixel.
const row = [0x173a3a16, 0x2363572c, 0x478b775a, 0xaaddbfaf, 0, 0x65737aff];
const sealed = [0x15191eff, 0x272e34ff, 0x008650ff, 0x89ffc4ff, 0, 0x65737aff];
const rgba = (pixels: number[]) =>
  new Uint8ClampedArray(pixels.flatMap((c) => [c >>> 24, (c >> 16) & 255, (c >> 8) & 255, c & 255]));

test('a receiver cut into the bottom left of the prism is covered all the way to the rim', () => {
  const w = 12,
    h = 10;
  const tile = new Uint8ClampedArray(w * h * 4);
  const body = new Uint8Array(w * h);
  for (let y = 1; y < 9; y++)
    for (let x = 1; x < 11; x++) {
      const a = x === 1 || x === 10 || y === 1 || y === 8 ? 255 : 22;
      tile[4 * (w * y + x) + 3] = a;
    }
  const gap = [62, 74, 75, 86, 87, 88, 89];
  for (const p of [...gap, 93, 104, 116]) {
    tile[4 * p + 3] = 0;
    body[p] = 255;
  }
  body[93] = 128;
  restorePrism(tile, w, h, body);
  offAxisGlass(tile, w, h, { zoom: 2 });
  for (const p of gap) assert.equal(tile[4 * p + 3], 255);
  for (const p of [93, 104, 116]) assert.equal(tile[4 * p + 3], 0, 'leave the hand and open gaps intact');
});

test('open reflexes transmit through their own coating and sealed sights stay intact', () => {
  const pane = rgba(row);
  offAxisGlass(pane, row.length, 1, { zoom: 1 });
  assert.deepEqual(pane, rgba([0x173a3a40, 0x23635756, ...row.slice(2)]));
  const scope = rgba(sealed);
  offAxisGlass(scope, sealed.length, 1, { zoom: 2.25 });
  assert.deepEqual(scope, rgba(sealed));
});

test('the mission seals the prism in carry, fire and reload, leaving aimed glass to the live sight', async (t) => {
  const writes: Uint8ClampedArray[] = [];
  class Canvas {
    getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return this;
    };
    clearRect() {}
    drawImage() {}
    getImageData() {
      return { data: rgba([...row, ...row, ...row]) };
    }
    createImageData(w: number, h: number) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    }
    putImageData({ data }: ImageData) {
      writes.push(data);
    }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Canvas, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'OffscreenCanvas', original);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const sight = { held: [0, 0, 0], shot: [[[1, 0, 0]], []], poses: [[2, 0, 0]], aim: [3, 0, 0] };
  const gun = {
    at: row.slice(0, 4).map((_, i) => [i * row.length, 0, row.length, 3]),
    views: [{ zoom: 2, shot: [[null], []], poses: [null], reload: [], optic: sight }],
  } as unknown as GunAtlas[string];
  const plate = await prepareReady({} as ImageBitmap, gun);
  assert.deepEqual([...plate!.boxes.keys()], [0, 1, 2]);
  assert.equal(writes.length, 6);
  const lit = [...sealed.slice(0, -1), 0x394962ff];
  await prepareReady({} as ImageBitmap, gun, 'solar');
  assert.equal(writes.length, 12);
  for (let i = 0; i < 6; i += 2) {
    // The lamp mask contains only the housing. The shaded image has glass and metal together.
    assert.deepEqual(writes[i]!.slice(0, row.length * 8), rgba([0, 0, 0, 0, 0, lit[5]!].flatMap((c) => [c, c])));
    assert.deepEqual(writes[i + 1]!.slice(0, row.length * 8), rgba(lit.flatMap((c) => [c, c])));
    const painted = writes[i + 7]!;
    const rim = (row.length - 1) * 8;
    assert.deepEqual(painted.slice(0, rim), writes[i + 1]!.slice(0, rim));
    assert.notDeepEqual(painted.slice(rim, rim + 8), writes[i + 1]!.slice(rim, rim + 8));
    assert.deepEqual(painted.slice(rim, rim + 8), writes[i + 6]!.slice(rim, rim + 8));
  }
});

test('a full side-on reflex shows coloured facets on a bright backdrop, keeping its frame and transmission', () => {
  const pane = rgba(
    Array.from({ length: 144 }, (_, i) =>
      i === 0 ? 0 : i === 143 ? 0x23314aff : (i % 12) + Math.floor(i / 12) < 4 ? 0xffa57daf : 0x5d232e16,
    ),
  );
  offAxisGlass(pane, 12, 12, { zoom: 1 });
  assert.equal(pane[3], 0);
  assert.deepEqual(pane.slice(-4), rgba([0x23314aff]));
  const reds = new Set<number>();
  for (let p = 4; p < 4 * 143; p += 4) {
    assert.ok(pane[p + 3]! > 190 && pane[p + 3]! < 255);
    assert.ok(pane[p]! > pane[p + 1]!);
    reds.add(pane[p]!);
  }
  assert.ok(reds.size >= 4);
});

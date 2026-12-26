import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { loadRack, rack } from './rack.ts';
import type { Pen } from './pen.ts';

// Each texel of the sheet is its own place in it, so what is drawn says where it came from.
const [wide, high] = [32 * 48, 54 * 48];
const sheet = Uint32Array.from({ length: wide * high }, (_, i) => i + 1);
const asked: unknown[] = [];
class Canvas {
  texels = new Uint32Array();
  readonly getContext = (_kind: string, options?: unknown) => (asked.push(options), this.pen);
  private readonly pen = {
    canvas: this,
    drawImage: () => void (this.texels = sheet),
    getImageData: () => ({ data: { buffer: this.texels.buffer } }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: ({ data }: ImageData) => void (this.texels = new Uint32Array(data.buffer)),
  };
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;
let closed = false;
globalThis.createImageBitmap = () =>
  Promise.resolve({
    get width() {
      return closed ? 0 : wide;
    },
    height: high,
    close: () => void (closed = true),
  } as ImageBitmap);
mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('sheet')));

test('the pack is the same cell of its sheet on a soldier up close as on one in the field', async () => {
  await loadRack();
  assert.ok(closed, 'only the texels are kept');
  assert.deepEqual(asked, [{ willReadFrequently: true }]);
  for (const [dir, operation] of [
    [0, 'destination-over'],
    [4, 'source-over'],
  ] as const) {
    let close: { operation: string; texels: Uint32Array; at: number[] } | undefined;
    const pen = {
      globalCompositeOperation: '',
      save() {},
      restore() {},
      drawImage(from: Canvas, ...at: number[]) {
        close = { operation: this.globalCompositeOperation, texels: from.texels, at };
      },
    };
    rack(pen as unknown as Pen, dir, 'Jovian', 'walk', 3);
    const field = new Uint32Array(96 * 80);
    rack(field, dir, 'Jovian', 'walk', 3);
    const worn = Uint32Array.from(
      { length: 48 * 48 },
      (_, i) => field[(16 + Math.floor(i / 48)) * 96 + 24 + (i % 48)]!,
    );
    assert.equal(worn[0], 4 * 48 * wide + (8 + dir) * 48 + 1);
    assert.deepEqual(close, { operation, texels: worn, at: [24, 16, 48, 48] });
  }
});

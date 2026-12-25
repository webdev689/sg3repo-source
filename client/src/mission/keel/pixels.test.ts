import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { adaptMaterials } from './adapter.ts';
import { makeMaterials } from './pixels.ts';
import { createYard } from './yard.ts';

/** The pixels last put on each canvas: a surface puts its whole tile once. */
const put = new WeakMap<object, Uint8ClampedArray>();
class Canvas {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(4 * width * height) }),
    putImageData: ({ data }: ImageData) => void put.set(this, data),
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

const yard = { floor: 'deck', wall: 'wall', grate: 'grate', hazard: 'lip' };
const slot = { x: 0, y: 0, w: 1, h: 1 };
/** Every surface a ship's palette names, as an atlas with all of them places them. The lights are flat colours. */
const surfaces = Object.fromEntries(
  Object.keys(makeMaterials(1, 'steel', 'X', true, 43, {}, {}).colors)
    .filter((key) => !key.startsWith('lit'))
    .map((key) => [key, slot]),
);

test('a ship is painted pixel for pixel as the pixel library and Keel Yard paint it', () => {
  const make = adaptMaterials(makeMaterials, yard);
  const hashes = (['steel', 'crimson'] as const).flatMap((palette) =>
    [false, true].map((exterior) => {
      const { tiles } = make(9627, palette, 'IRON VOW', exterior, 43, {}, surfaces);
      const hash = createHash('sha256');
      for (const [key, { w, h, canvas }] of Object.entries(tiles).sort(([a], [b]) => (a < b ? -1 : 1)))
        hash.update(`${key} ${w} ${h}`).update(put.get(canvas)!);
      return hash.digest('hex').slice(0, 16);
    }),
  );
  assert.deepEqual(hashes, ['7a9747cf3171f5b2', '6402e758cd4ae46a', '23874c553106cc99', '229f221f2ed1a76b']);
});

test('the rail of the Foundry range is as the yard paints it', () => {
  const { base } = createYard().tile('rail');
  assert.equal(createHash('sha256').update(base).digest('hex').slice(0, 16), 'adfde0dfe8bbb0eb');
});

test('the pixel library is not asked for the deck surfaces the yard paints', () => {
  const asked: string[][] = [];
  const make = adaptMaterials((...args) => {
    asked.push(Object.keys(args[6]!));
    return makeMaterials(...args);
  }, yard);
  const some = { floor: slot, plate: slot };
  const deck = make(1, 'steel', 'X', false, 43, {}, some);
  const hull = make(1, 'steel', 'X', true, 43, {}, some);
  assert.deepEqual(asked, [['plate'], ['floor', 'plate']]);
  assert.deepEqual(Object.keys(deck.tiles).sort(), ['floor', 'plate']);
  assert.deepEqual([deck.tiles['floor']!.w, hull.tiles['floor']!.w], [256, 256]);
});

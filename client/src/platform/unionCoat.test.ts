// The Union's coat as it is cut for the commander's rig and laid on the crew's figure in the pages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { palette } from './cloth.ts';
import { unionCoat, unionInks } from './unionCoat.ts';
import { sigilColors, sigilGrid } from './unionSigil.ts';
import { tailor } from './unionTailor.ts';

const beacon = { base: 1, mark: 10, tint: 3 };
const anchor = { base: 3, mark: 8, tint: 0, pattern: 2, accent: 4, metal: 1, frame: 2 };
const comet = { base: 5, mark: 13, tint: 1, pattern: 3, accent: 0, metal: 5, frame: 3 };
const ink = (color: string) => palette(color.slice(1))[0]!;
/** A tone at which cloth shows its own dye, with no fold. */
const lit = 5;

test('the sigil is on the chest and on the back a stitch for each pixel, and reads the right way round on both', () => {
  for (const mark of [beacon, anchor, comet]) {
    const coat = unionCoat(mark);
    const inks = sigilColors(mark);
    const worn = (size: number, front: boolean) =>
      Array.from({ length: size * size }, (_value, i) => {
        const across = (i % size) - (size - 1) / 2;
        return coat.jacket(front ? across : -across, 28 + Math.floor(i / size), front, lit, 0);
      });
    for (const [size, front] of [
      [11, true],
      [13, false],
    ] as const) {
      const from = (19 - size) / 2;
      const middle = sigilGrid(mark)
        .slice(from, from + size)
        .flatMap((row) => [...row.slice(from, from + size)]);
      const stitches = worn(size, front);
      let sewn = 0;
      for (const [i, key] of middle.entries()) {
        if (key !== '5' && key !== '8') continue;
        // The cape's own fall takes a little light from the back.
        assert.equal(stitches[i], ink(inks[Number(key)]!), `stitch ${i} of ${size}`);
        sewn++;
      }
      assert.ok(sewn > 20, 'the whole device is there');
    }
  }
});

test('each sigil dyes its own cape, cuffs, piping and portrait, and a fold lies darker than the light', () => {
  const marks = [beacon, anchor, comet];
  const parts = marks.map((mark) => {
    const coat = unionCoat(mark);
    const enamel = ink(sigilColors(mark)[2]!);
    assert.equal(coat.sleeve(1, 1, 0, lit - 0.4), enamel, 'the cape over the shoulder');
    assert.equal(coat.forearm(1, 9, 0, lit + 0.3), enamel, 'the turned cuff');
    const fold = coat.sleeve(1, 1, 0, 1);
    for (const shift of [0, 8, 16]) assert.ok(((fold >> shift) & 255) < ((enamel >> shift) & 255) + 1);
    return [coat.sleeve(1, 4, 0, 4), coat.sleeve(1, 1, 0, 4), JSON.stringify(unionInks(mark))];
  });
  for (const [i, part] of parts[0]!.entries()) assert.equal(new Set(parts.map((row) => row[i])).size, 3, String(part));
});

/** A figure from the collar down: shoulders and arms twelve from the spine, then legs. `rolled` bares its forearms. */
function figure(rolled: boolean) {
  const size = 52;
  const pixels = new Uint32Array(size * size);
  const bare = new Uint8Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) {
    const x = Math.abs((i % size) - 26),
      y = Math.floor(i / size);
    if (x > (y < 25 ? 12 : 7) || (y > 27 && x < 1)) continue;
    pixels[i] = 0xff203040;
    bare[i] = Number((y < 3 && x < 3) || (rolled && x > 7 && y > 10 && y < 20));
    if (bare[i]) pixels[i] = 0xff6090c0;
  }
  const image = { width: size, height: size, data: new Uint8ClampedArray(pixels.slice().buffer) } as ImageData;
  const dressed = new Uint32Array(image.data.buffer);
  return { size, pixels, bare, image, dressed };
}

test('the crew’s coat keeps the figure’s neck, hands and bare arms, and adds only its skirts to the outline', () => {
  for (const rolled of [false, true]) {
    const { size, pixels, bare, image, dressed } = figure(rolled);
    tailor(image, anchor, bare);
    let skirts = 0;
    for (let i = 0; i < pixels.length; i++) {
      const x = Math.abs((i % size) - 26),
        y = Math.floor(i / size);
      if (bare[i]) assert.equal(dressed[i], pixels[i], `skin at ${x}, ${y}`);
      if (x > 7 && y >= 21 && y < 25) assert.equal(dressed[i], pixels[i], `a hand at ${x}, ${y}`);
      if (pixels[i]) assert.ok(dressed[i], 'no cloth is cut away');
      else if (dressed[i]) {
        assert.ok(y >= 19 && y <= 30 && x <= 9, `cloth hangs at ${x}, ${y}`);
        skirts++;
      }
    }
    assert.ok(skirts > 0);
    const device = ink(sigilColors(anchor)[5]!);
    assert.ok(dressed.filter((pixel) => pixel === device).length > 20, 'the device is on the plastron');
  }
});

test('two Unions never share a crew coat', () => {
  const coats = [beacon, anchor, comet].map((mark) => {
    const { image, bare, dressed } = figure(false);
    tailor(image, mark, bare);
    return dressed;
  });
  for (const [i, coat] of coats.entries())
    for (const other of coats.slice(i + 1))
      assert.ok(coat.filter((pixel, index) => pixel !== other[index]).length > 100);
});

test('the secondary dye is carried from a divided sigil onto the sleeves, skirts, vent and ID', () => {
  const sample = (pattern: number, accent: number) => {
    const mark = { ...anchor, pattern, accent };
    const coat = unionCoat(mark);
    const { image, bare, dressed, size } = figure(false);
    tailor(image, mark, bare);
    const recruit = (x: number, y: number) => dressed[(y - 23) * size + x + 26];
    return {
      sleeve: coat.sleeve(1, 3, 0, lit),
      wrist: coat.forearm(1, 7, 0, lit),
      skirt: coat.jacket(4, 48, true, lit, 0),
      vent: coat.jacket(1, 50, false, lit, 0),
      portrait: unionInks(mark).inlay,
      recruitSleeve: recruit(10, 29),
      recruitSkirt: recruit(4, 48),
    };
  };
  assert.deepEqual(sample(0, 1), sample(0, 3), 'an unused accent cannot change the garment');
  const first = sample(2, 1);
  const other = sample(2, 3);
  for (const key of Object.keys(first) as (keyof typeof first)[]) assert.notEqual(first[key], other[key], key);
});

test('the crew’s shoulder board and boot strap are cut from the same ramps as the moving uniform', () => {
  const coat = unionCoat(anchor);
  const { image, bare, dressed, size } = figure(false);
  tailor(image, anchor, bare);
  const recruit = (x: number, y: number) => dressed[(y - 23) * size + x + 26];
  assert.ok(coat.boards.includes(recruit(6, 25)!));
  assert.equal(recruit(5, 61), coat.trousers(1, 6, 0, 0, 1, true, (64 + 2 * 48 + 32) / 72));
  assert.notEqual(recruit(5, 61), recruit(5, 60));
});

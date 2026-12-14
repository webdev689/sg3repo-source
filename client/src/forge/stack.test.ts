import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Cell } from './looks.ts';
import type { Rgb } from './palette.ts';
import {
  DRAPE_PART,
  dyed,
  dyesOf,
  emptyBest,
  FAR,
  hidden,
  PART,
  type Stacked,
  stackPicture,
  type Strips,
  swapped,
  weigh,
} from './stack.ts';

/** A strip of `frames` cells of `size` square in `views` rows, every texel `rgb` at `lies` on `part` (with any
 *  recolour mark in its high four bits); `holes` are the cell pixels (x, y) left empty in every cell. */
function strips(size: number, frames: number, views: number, rgb: Rgb, lies: number, part: number, holes = [[-1, -1]]) {
  const [width, height] = [size * frames, size * views];
  const colour = new Uint8Array(width * height * 4);
  const depth = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (holes.some(([holeX, holeY]) => holeX === x % size && holeY === y % size)) continue;
      const spot = (y * width + x) * 4;
      colour.set([...rgb, 255], spot);
      depth.set([lies >> 8, lies & 255, part, 255], spot);
    }
  return { width, height, colour, depth } satisfies Strips;
}

const cell = (size: number, frames: number, root: readonly [number, number] = [0, 0]): Cell => ({
  cell: [size, size],
  frames,
  root,
});
const layer = (given: Strips, size: number, frames: number, weights: Partial<Stacked> = {}): Stacked => ({
  strips: given,
  cell: cell(size, frames),
  order: 0,
  cover: 0,
  under: 0,
  skin: 0,
  ...weights,
});
const RED: Rgb = [200, 0, 0];
const BLUE: Rgb = [0, 0, 200];

test('the nearer texel shows, whichever layer is stacked first', () => {
  const near = layer(strips(2, 1, 1, RED, 100, PART.torso), 2, 1);
  const far = layer(strips(2, 1, 1, BLUE, 200, PART.torso), 2, 1);
  for (const order of [
    [near, far],
    [far, near],
  ]) {
    const picture = stackPicture(order, cell(2, 1), 0, 0, null);
    assert.deepEqual([...picture.pixels.slice(0, 4)], [...RED, 255]);
    assert.equal(picture.depth[0], 100);
  }
});

test("a layer's order brings it nearer where it meets another on one part, never over a weapon", () => {
  const body = layer(strips(1, 1, 1, RED, 100, PART.torso), 1, 1);
  const shirt = layer(strips(1, 1, 1, BLUE, 105, PART.torso), 1, 1, { order: 10 });
  assert.deepEqual([...stackPicture([body, shirt], cell(1, 1), 0, 0, null).pixels], [...BLUE, 255]);
  const blade = layer(strips(1, 1, 1, RED, 100, 9), 1, 1);
  const sleeve = layer(strips(1, 1, 1, BLUE, 105, PART.armRight), 1, 1, { order: 10 });
  assert.deepEqual([...stackPicture([blade, sleeve], cell(1, 1), 0, 0, null).pixels], [...RED, 255]);
});

test('an empty texel draws nothing, and a hole shows the layer under it', () => {
  const top = layer(strips(2, 1, 1, RED, 50, PART.torso, [[1, 0]]), 2, 1);
  const under = layer(strips(2, 1, 1, BLUE, 90, PART.torso, [[0, 1]]), 2, 1);
  const picture = stackPicture([under, top], cell(2, 1), 0, 0, null);
  assert.deepEqual([...picture.pixels.slice(4, 8)], [...BLUE, 255]);
  assert.equal(picture.depth[1], 90);
  const lone = stackPicture([layer(strips(2, 1, 1, RED, 50, PART.torso, [[1, 1]]), 2, 1)], cell(2, 1), 0, 0, null);
  assert.equal(lone.pixels[15], 0);
  assert.equal(lone.depth[3], FAR);
});

test("the view picks the row and the frame the column; a frame past a layer's last holds its last", () => {
  const given = strips(1, 2, 2, RED, 0, PART.torso);
  // The texel in view 1, frame 1, marked apart.
  given.colour.set([...BLUE, 255], (1 * given.width + 1) * 4);
  const shown = (view: number, frame: number) => [
    ...stackPicture([layer(given, 1, 2)], cell(1, 2), view, frame, null).pixels,
  ];
  assert.deepEqual(shown(1, 1), [...BLUE, 255]);
  assert.deepEqual(shown(1, 5), [...BLUE, 255]);
  assert.deepEqual(shown(0, 1), [...RED, 255]);
});

test("each layer is laid by its root on the box's", () => {
  const small = { ...layer(strips(1, 1, 1, RED, 0, PART.torso), 1, 1), cell: cell(1, 1, [0, 0]) };
  const picture = stackPicture([small], { cell: [3, 3], frames: 1, root: [1, 2] }, 0, 0, null);
  assert.deepEqual([...picture.pixels.slice((2 * 3 + 1) * 4, (2 * 3 + 2) * 4)], [...RED, 255]);
  assert.equal(picture.pixels.filter((byte) => byte === 255).length, 1);
});

test('skin is swapped step for step on the texels the forge marked skin alone, other colours kept', () => {
  const skin = { from: [RED, [10, 10, 10]] as Rgb[], to: [BLUE, [20, 20, 20]] as Rgb[] };
  assert.deepEqual(swapped(RED, skin), BLUE);
  assert.deepEqual(swapped([1, 2, 3], skin), [1, 2, 3]);
  assert.deepEqual(swapped(RED, null), RED);
  const SKIN_MARK = 1;
  const picture = (part: number, mark: number) => [
    ...stackPicture([layer(strips(1, 1, 1, RED, 0, part), 1, 1, { skin: mark })], cell(1, 1), 0, 0, skin).pixels,
  ];
  assert.deepEqual(picture(PART.head | (SKIN_MARK << 4), SKIN_MARK), [...BLUE, 255]);
  assert.deepEqual(picture(PART.head, SKIN_MARK), [...RED, 255], 'a texel left unmarked keeps its colour');
  assert.deepEqual(picture(PART.head | (2 << 4), SKIN_MARK), [...RED, 255], 'hair is not skin');
  assert.deepEqual(picture(PART.head | (SKIN_MARK << 4), 0), [...RED, 255], 'no swap where the index marks none');
});

test("a texel's mark leaves its part as it is, so its order still weighs where it meets another", () => {
  const marked = layer(strips(1, 1, 1, RED, 100, PART.torso | (1 << 4)), 1, 1);
  const over = layer(strips(1, 1, 1, BLUE, 100, PART.torso), 1, 1, { order: 5 });
  assert.deepEqual([...stackPicture([marked, over], cell(1, 1), 0, 0, null).pixels], [...BLUE, 255]);
});

test('a worn layer that keeps a drape under it holds it under on the body; from behind a drape over it shows', () => {
  const weighed = (outside: boolean, drapeOrder: number) => {
    const best = emptyBest();
    weigh(best, { lies: 110, part: PART.torso, order: 0, cover: 0, under: 0 }, outside);
    weigh(best, { lies: 100, part: PART.torso, order: 0, cover: 0, under: 50 }, outside);
    return weigh(best, { lies: 95, part: DRAPE_PART, order: drapeOrder, cover: 0, under: 0 }, outside);
  };
  assert.equal(weighed(false, 0), false);
  assert.equal(weighed(true, 1), true);
});

test('skin on a part a worn layer hides is left out, however near it lies; other texels on that part are kept', () => {
  const SKIN = 1;
  const torso = 1 << PART.torso;
  // The skin juts through the suit by a hundred units, as a bent body's fold does.
  const skin = layer(strips(1, 1, 1, RED, 100, PART.torso | (SKIN << 4)), 1, 1, { skin: SKIN });
  const suit = layer(strips(1, 1, 1, BLUE, 200, PART.torso), 1, 1, { skin: SKIN });
  assert.deepEqual([...stackPicture([skin, suit], cell(1, 1), 0, 0, null).pixels], [...RED, 255]);
  const covered = stackPicture([skin, suit], cell(1, 1), 0, 0, null, torso);
  assert.deepEqual([...covered.pixels], [...BLUE, 255]);
  assert.equal(covered.depth[0], 200);
  // Alone, hidden skin leaves nothing; skin on a part not hidden still shows.
  assert.deepEqual([...stackPicture([skin], cell(1, 1), 0, 0, null, torso).pixels], [0, 0, 0, 0]);
  assert.deepEqual([...stackPicture([skin], cell(1, 1), 0, 0, null, 1 << PART.head).pixels], [...RED, 255]);
  assert.ok(hidden(torso, SKIN, SKIN, PART.torso));
  assert.ok(!hidden(torso, SKIN, 0, PART.torso), 'a texel not marked skin is no skin');
  assert.ok(!hidden(torso, 0, SKIN, PART.torso), 'a layer with no skin mark hides none of its own');
  assert.ok(!hidden(torso, SKIN, SKIN, PART.armLeft));
});

test("a colour channel's texel keeps its step on the ramp its channel takes; others, and unnamed channels, keep theirs", () => {
  const ramp = (base: number): Rgb[] => Array.from({ length: 16 }, (_unused, step) => [base, step, 0] as const);
  const palette = new Map([
    ['ceramic', ramp(10)],
    ['slate', ramp(20)],
    ['ember', ramp(30)],
  ]);
  const tones = { skin: 1, hair: 2, element: 3, main: 4, second: 5, accent: 6, light: 7 };
  const dyes = dyesOf({ main: 'ember', accent: 'slate' }, tones, palette);
  assert.deepEqual(dyes, { mark: 4, ramps: [2, -1, 1, -1] });
  assert.deepEqual(dyed([10, 9, 0], 4, dyes, palette), [30, 9, 0]); // the main, ceramic's step 9 to ember's
  assert.deepEqual(dyed([10, 9, 0], 6, dyes, palette), [20, 9, 0]); // the accent to slate's
  assert.deepEqual(dyed([10, 9, 0], 5, dyes, palette), [10, 9, 0]); // the second, not named
  assert.deepEqual(dyed([10, 9, 0], 1, dyes, palette), [10, 9, 0]); // the skin
  assert.deepEqual(dyed([99, 9, 0], 4, dyes, palette), [99, 9, 0]); // off the palette
  assert.equal(dyesOf({}, tones, palette), null);
  assert.equal(dyesOf({ main: 'ember' }, { skin: 1 }, palette), null);
  assert.throws(() => dyesOf({ main: 'gold' }, tones, palette), /no ramp gold/);
});

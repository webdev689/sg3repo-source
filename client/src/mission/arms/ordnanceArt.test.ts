import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Board, DARK, MADE, type Look, type OrdnanceArt, type Place, type Rgb, shown } from './ordnanceArt.ts';

// A sheet of two pictures in its three planes: what each pixel is and its shade, its gauge, and how fire lights it,
// with holes between them. The second has skin in it.
const [WIDE, HIGH] = [23, 17];
const PLANE = 2 * WIDE * HIGH;
const pixels = new Uint8Array(PLANE * 3).fill(255);
for (let at = 0; at < PLANE; at++) {
  const [i, j] = [at % (2 * WIDE), Math.floor(at / (2 * WIDE))];
  if ((i * 5 + j * 3) % 7 === 0) continue;
  const made = [MADE.steel, i < WIDE ? MADE.gauge : MADE.skin, MADE.hot][(i + 2 * j) % 3]!;
  pixels[at] = (made << 4) | ((i + j) % 16);
  pixels[at + PLANE] = (i * j * 7) & 255;
  pixels[at + 2 * PLANE] = (i * 11 + j * 29) % 16;
}
const sixteen = (of: (i: number) => Rgb) => Array.from({ length: 16 }, (_, i) => of(i));
const art = {
  pixels,
  page: [2 * WIDE, HIGH],
  ramp: Array.from({ length: 11 }, (_, made) => sixteen((i) => [made * 9 + i, made * 5, i * 15])),
  hands: [0, 1].map((tone) => sixteen((i) => [i * 9, i * 5 + tone * 40, tone * 90])),
} as unknown as OrdnanceArt;
const [GUN, HAND]: readonly [Place, Place] = [
  [0, 0, WIDE, HIGH, 4, 3],
  [WIDE, 0, WIDE, HIGH, 6, 2],
];

/** What a pixel of a picture comes to on its own, or nothing where the picture has a hole. */
function pixel(place: Place, i: number, j: number, glow: number, tone: number, look: Look) {
  const at = j * 2 * WIDE + place[0] + i;
  const [is, gauge, light] = [0, 1, 2].map((plane) => pixels[at + plane * PLANE]!) as [number, number, number];
  if (light === 255) return;
  const [made, step] = [is >> 4, is & 15];
  const ink = { col: (made === MADE.skin ? art.hands[tone]! : art.ramp[made]!)[step]!, add: DARK };
  if (made !== MADE.skin) look(made, step, gauge / 255, i, j, ink);
  const lit = Math.floor((light / 15) * glow * 7 + 0.5) / 7;
  const warmth = [1.25, 0.62, 0.2].map((by, k) => ink.col[k]! * (1 + lit * by) + lit * [34, 11, 2][k]! + ink.add[k]!);
  return [...warmth, 255];
}

test('a picture is laid pixel by pixel as its material, the fire’s light and the weapon have it, cut by the board', () => {
  // What a weapon adds to one pixel must not show on the next.
  const look: Look = (made, step, gauge, x, y, ink) => {
    if (made === MADE.hot && step > 4) ink.add = [90 * gauge, 20, 0];
    if (made === MADE.gauge && x > y) ink.col = [step, 200, 180];
  };
  for (const [glow, tone] of [
    [0, 0],
    [0.4, 1],
    [1.1, 0],
  ] as const)
    for (const [dx, dy] of [
      [0, 0],
      [-9, -6],
      [14, 9],
    ] as const) {
      const board = new Board(30, 20);
      Object.assign(board, { glow, tone });
      const want = new Uint8ClampedArray(board.out.length);
      for (const place of [HAND, GUN]) {
        const [left, top] = [place[4] + dx, place[5] + dy];
        board.lay(art, place, dx, dy, (made, step, gauge, x, y, ink) =>
          look(made, step, gauge, x - left, y - top, ink),
        );
        for (let j = 0; j < HIGH; j++)
          for (let i = 0; i < WIDE; i++) {
            const [x, y] = [i + left, j + top];
            const laid = pixel(place, i, j, glow, tone, look);
            if (laid && x >= 0 && x < 30 && y >= 0 && y < 20) want.set(laid, (y * 30 + x) * 4);
          }
      }
      assert.deepEqual(board.out, want, `glow ${glow}, tone ${tone}, moved by ${dx}, ${dy}`);
    }
});

test('figures are written across the middle of their glass, and turn over with the gun', () => {
  const ink = (text: string, roll: number) => {
    const at = [];
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (shown(text, x, y, roll)) at.push([x, y]);
    return at;
  };
  assert.deepEqual(ink('1', 0), [
    ...[[0, -2]],
    ...[[-1, -1]],
    ...[[0, -1]],
    ...[[0, 0]],
    ...[[0, 1]],
    ...[[-1, 2]],
    ...[[0, 2]],
    ...[[1, 2]],
  ]);
  // Two figures, seven columns wide, stand evenly about the middle.
  const across = ink('88', 0).map(([x]) => x!);
  assert.deepEqual([Math.min(...across), Math.max(...across)], [-3, 3]);
  // Upside down, every pixel is on the far side of the middle.
  const turned = ink('7', Math.PI).map(([x, y]) => `${0 - x!},${0 - y!}`);
  assert.deepEqual(
    turned.sort(),
    ink('7', 0)
      .map(([x, y]) => `${x},${y}`)
      .sort(),
  );
});

test('a nearby lamp catches steel and brass lips, holds rubber matte, and leaves skin, gauges and outlines alone', () => {
  const packed = [MADE.steel, MADE.brass, MADE.rubber, MADE.skin, MADE.gauge, MADE.steel, MADE.steel];
  const n = packed.length;
  const pixels = new Uint8Array(3 * n);
  packed.forEach((made, i) => {
    pixels[i] = (made << 4) | (i === 5 ? 0 : 15);
    pixels[i + 2 * n] = i === 6 ? 0 : 15;
  });
  const plate = { ...art, page: [n, 1] as const, pixels };
  const board = new Board(n, 1);
  function draw(colour: Rgb) {
    board.spill = colour;
    board.lay(plate, [0, 0, n, 1, 0, 0], 0, 0, () => {});
    return [...board.out];
  }
  const base = draw(DARK);
  const lit = draw([1, 0, 0]).map((v, i) => v - base[i]!);
  assert.deepEqual(
    lit.filter((_, i) => !(i % 4)),
    [36, 29, 6, 0, 0, 0, 0],
  );
  assert.ok(lit.every((v, i) => i % 4 === 0 || !v));
  assert.deepEqual(draw(DARK), base);
});

test('live hands, gauges and effects keep their native coverage and a removed post leaves the flash behind it', () => {
  const board = new Board(WIDE, HIGH);
  const place: Place = [WIDE, 0, WIDE, HIGH, 0, 0];
  const flash = [248, 90, 27] as const;
  board.lay(art, place, 0, 0, () => {});
  let checked = 0;
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < WIDE; x++) {
      const at = y * 2 * WIDE + x + WIDE;
      if (pixels[at + 2 * PLANE] === 255) continue;
      const material = pixels[at]! >> 4;
      assert.equal(board.protectedMask[y * WIDE + x], +(material === MADE.skin));
      checked++;
    }
  }
  assert.ok(checked > 0);
  board.dot(1, 0, flash);
  assert.equal(board.protectedMask[1], 1);
  const first: Place = [0, 0, WIDE, HIGH, 0, 0];
  board.lay(art, first, 0, 0, (_made, _step, _gauge, x, y, ink) => {
    if (x === 1 && y === 0) ink.hide = true;
  });
  assert.deepEqual([...board.out.subarray(4, 8)], [...flash, 255]);
  assert.equal(board.protectedMask[4], 1);
  assert.equal(board.protectedMask[5], 0);
});

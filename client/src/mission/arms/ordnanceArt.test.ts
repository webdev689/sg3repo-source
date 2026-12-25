import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Board, DARK, MADE, type Look, type OrdnanceArt, type Rgb } from './ordnanceArt.ts';

// A sheet of two pieces, each pixel its material and shade, its gauge, and its light with the near bit: steel, skin
// and glass, some of it before the hand, with holes between them.
const [WIDE, HIGH] = [23, 17];
const pixels = new Uint8Array(2 * WIDE * HIGH * 3).fill(255);
for (let j = 0; j < HIGH; j++)
  for (let i = 0; i < 2 * WIDE; i++) {
    if ((i * 5 + j * 3) % 7 === 0) continue;
    const made = i >= WIDE ? MADE.skin : [MADE.plate, MADE.glass, MADE.hot][(i + 2 * j) % 3]!;
    pixels.set([(made << 4) | ((i + j) % 15), (i * j * 7) & 255, (i * 11 + j * 29) & 255], (j * 2 * WIDE + i) * 3);
  }
const art = {
  pixels,
  page: [2 * WIDE, HIGH],
  at: { gun: [0, 0, WIDE, HIGH, 4, 3], hand: [WIDE, 0, WIDE, HIGH, 6, 2] },
  steel: Array.from({ length: 16 }, (_, i) => i * 15),
  ramp: Array.from({ length: 11 }, (_, made) =>
    Array.from({ length: 8 }, (_, i): Rgb => [made * 9 + i, made * 5, i * 30]),
  ),
} as unknown as OrdnanceArt;

/** What a pixel of `piece` comes to on its own, or nothing where none of it is laid. */
function pixel(
  piece: 'gun' | 'hand',
  i: number,
  j: number,
  glow: number,
  near: boolean,
  skin: Board['skin'],
  look?: Look,
) {
  const at = (j * 2 * WIDE + (piece === 'hand' ? WIDE : 0) + i) * 3;
  const [red, green, blue] = [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!];
  if ((red === 255 && green === 255 && blue === 255) || (near && !(blue & 1))) return;
  const [made, step] = [red >> 4, red & 15];
  const shade = skin?.[step + 1] ?? art.steel[green >> 4]! * 0x10101;
  const ink = { col: art.ramp[made]![step >> 1]!, add: DARK };
  if (made === MADE.skin) ink.col = [shade & 255, (shade >> 8) & 255, (shade >> 16) & 255];
  else look?.(made, step, green / 255, i, j, ink);
  const lit = Math.floor(((blue & 254) / 255) * glow * 7 + 0.5) / 7;
  const warmth = [1.25, 0.62, 0.2].map((by, k) => ink.col[k]! * (1 + lit * by) + lit * [34, 11, 2][k]! + ink.add[k]!);
  return [...warmth, 255];
}

test('a piece is laid pixel by pixel as its material, the fire’s light and the weapon have it, cut by the board', () => {
  // What a weapon adds to one pixel must not show on the next.
  const look: Look = (made, step, gauge, x, y, ink) => {
    if (made === MADE.hot && step > 4) ink.add = [90 * gauge, 20, 0];
    if (made === MADE.glass && x > y) ink.col = [step, 200, 180];
  };
  const skin = Array.from({ length: 20 }, (_, i) => i * 70001);
  for (const glow of [0, 0.4, 1.1])
    for (const [dx, dy] of [
      [0, 0],
      [-9, -6],
      [14, 9],
    ] as const)
      for (const near of [false, true]) {
        const board = new Board(30, 20);
        Object.assign(board, { glow, skin });
        board.lay(art, 'hand', dx, dy);
        board.lay(
          art,
          'gun',
          dx,
          dy,
          (...of) => look(of[0], of[1], of[2], of[3] - 4 - dx, of[4] - 3 - dy, of[5]),
          near,
        );
        const want = new Uint8ClampedArray(board.out.length);
        for (const piece of ['hand', 'gun'] as const)
          for (let j = 0; j < HIGH; j++)
            for (let i = 0; i < WIDE; i++) {
              const [x, y] = [i + art.at[piece]![4] + dx, j + art.at[piece]![5] + dy];
              const laid = pixel(piece, i, j, glow, near && piece === 'gun', skin, piece === 'gun' ? look : undefined);
              if (laid && x >= 0 && x < 30 && y >= 0 && y < 20) want.set(laid, (y * 30 + x) * 4);
            }
        assert.deepEqual(board.out, want, `glow ${glow}, moved by ${dx}, ${dy}${near ? ', near' : ''}`);
      }
  const steel = new Board(30, 20);
  steel.lay(art, 'hand', 0, 0);
  assert.deepEqual([...steel.out.subarray((2 * 30 + 7) * 4, (2 * 30 + 8) * 4)], pixel('hand', 1, 0, 0, false, null));
});

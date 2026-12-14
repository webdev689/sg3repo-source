// The testground's course, north of where the figure starts on an open field: steps to walk up, a wall to vault, a
// block to mantle onto, one too high to mantle, and a row of crates. Its heights are set by the walker's reach: a
// step under the walker's step, a vault under its vault's height and depth, a mantle within its reach from the
// ground, and the high block past what a jump's reach catches.
import type { Block } from '../rules/walker.ts';

/** Where the figure starts, metres, and the way it faces: north, toward the course. */
export const START = [0, 8, 0] as const;
export const START_FACING = 0;

const block = (minX: number, minY: number, maxX: number, maxY: number, top: number): Block => ({
  minX,
  minY,
  maxX,
  maxY,
  top,
  bottom: 0,
});

/** The course's blocks, west to east. */
export const COURSE: readonly Block[] = [
  // Steps up, each a quarter of a metre higher than the last.
  block(-12, 0, -9, 2, 0.25),
  block(-12, -2, -9, 0, 0.5),
  block(-12, -4, -9, -2, 0.75),
  // A thin wall, waist high, to vault.
  block(-7, -1.3, -4, -1, 1),
  // A block, chest high, to mantle onto.
  block(-2, -3, 0, -1, 1.4),
  // A block too high to mantle.
  block(2, -3, 4, -1, 2.6),
  // A row of crates, a metre each way and a metre apart.
  ...[6, 8, 10, 12].map((west) => block(west, -2, west + 1, -1, 1)),
];

/** How far the field runs each way from the course's middle, metres: wider than the far plane sees. */
export const FIELD = 400;

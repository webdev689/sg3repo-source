// A town's homes, huts and stalls once they are torn open or down. Each is its own painter's work cut down to what is
// left, with its roof fallen in and the rest of it in a heap where `lotRuin` says it is in the way.
import type { Colour } from '../render/g.ts';
import { bulk, type Stage } from './breakable.ts';
import { heapOf } from './cityRuins.ts';
import { char, colony, type Colony } from './colony.ts';
import { razed } from './comingDown.ts';
import { tone } from './ecology.ts';
import { hash } from './facades.ts';
import { heap, lotRuin, TORN } from './ruin.ts';
import { frame, insetKit, lamp, rust, type Raw } from './siteKit.ts';
import type { Lot } from './townPlan.ts';

/** How high a boot steps without noticing. */
const STEP = 0.12;

/** Whether a lot is a light frame, which goes straight to a heap. */
const light = new Set<Lot['kind']>(['stall', 'glasshouse', 'solar', 'tent', 'canopy']);

/** Its power is out: no lamp or window of it is lit. */
const dark = (raw: Raw): Raw => {
  const out = (col: Colour) => (col === lamp ? char : col);
  return {
    tri: (a, b, d, col) => raw.tri(a, b, d, out(col)),
    quad: (a, b, d, e, col) => raw.quad(a, b, d, e, out(col)),
    box: (u, v, w, width, height, depth, col, ...turn) => raw.box(u, v, w, width, height, depth, out(col), ...turn),
    bar: (a, b, r, col, sides) => raw.bar(a, b, r, out(col), sides),
  };
};

/** Draws `lot` at `stage`, 1 or 2, in the town's frame `c`, and through `after`, as while it sinks. */
export function lotDown(
  c: Colony,
  lot: Lot,
  stage: Stage,
  paint: (c: Colony, lot: Lot) => void,
  after: (raw: Raw) => Raw = (raw) => raw,
): void {
  const { seed, kind } = lot,
    box = bulk(kind),
    [w, d, tall] = box;
  const { lean, stump, bank } = lotRuin(seed, box);
  /** Uneven by the metre, so no wall ends in a line. */
  const ragged = (x: number, z: number, by: number) =>
    by * (hash(seed, 60, Math.floor(x / 1.25) + 40, Math.floor(z / 1.25) + 40) - 0.62);
  /** Its porch, its stovepipe and all else that stood out from its walls. */
  const outside = (x: number, z: number) => Math.abs(x) > w / 2 + 0.45 || Math.abs(z) > d / 2 + 0.45;
  const high = light.has(kind)
    ? (x: number, z: number) => 0.5 + ragged(x, z, 0.5)
    : stage === 1
      ? (x: number, z: number) => (outside(x, z) ? 0.8 + ragged(x, z, 1.2) : tall * TORN + ragged(x, z, tall * 0.26))
      : (x: number, z: number) => {
          if (outside(x, z)) return 0.55 + ragged(x, z, 0.8);
          const out = lean * x;
          if (out < lean * stump[0] + stump[2] / 2) return stump[4] + ragged(x, z, stump[4] * 0.7);
          const over = out > lean * bank[0] + bank[2] / 2 || Math.abs(z - bank[1]) > bank[3] / 2;
          return over ? STEP : 0.62 + ragged(x, z, 0.5);
        };
  const own = colony(
    insetKit(c, lot.x, lot.z, lot.spin, seed, 0, (raw) => dark(razed(high)(after(raw)))),
    c.terrain,
  );
  paint(own, lot);

  const at = colony(insetKit(c, lot.x, lot.z, lot.spin, seed, 0, after), c.terrain);
  const wall = tone(c.wallTint, 0x3a3634, 0.45),
    soot = tone(c.wallTint, 0x1c1a19, 0.72),
    tones = [wall, char, c.paint, frame, wall, rust];
  if (light.has(kind)) {
    // Its own sheets, one across another.
    const [, , hw, hd] = heap(box);
    for (let i = 0; i < 5; i++)
      at.box(
        (hash(seed, 61, i) - 0.5) * hw * 0.5,
        0.12 + i * 0.09,
        (hash(seed, 62, i) - 0.5) * hd * 0.5,
        hw * (0.5 + 0.3 * hash(seed, 63, i)),
        0.07,
        hd * (0.4 + 0.3 * hash(seed, 64, i)),
        [c.paint, wall, frame, c.accent, wall][i]!,
        hash(seed, 65, i) * 1.4 - 0.7,
        (hash(seed, 66, i) - 0.5) * 0.24,
        (hash(seed, 67, i) - 0.5) * 0.24,
      );
    at.rubble(0, 0, w * 0.5, d * 0.5, 14, 0.8);
    return;
  }
  // The roof has come down inside what is left of the walls, and lies a little below their tops.
  const [x, z, sw, sd, top] = stage === 1 ? [0, 0, w, d, tall * TORN] : stump;
  at.box(x, (top - 0.35) / 2, z, sw - 0.75, top - 0.35, sd - 0.75, soot);
  for (let i = 0; i < 4; i++)
    at.box(
      x + (hash(seed, 68, i) - 0.5) * sw * 0.4,
      top - 0.28 + i * 0.05,
      z + (hash(seed, 69, i) - 0.5) * sd * 0.4,
      sw * (0.3 + 0.2 * hash(seed, 70, i)),
      0.12,
      sd * (0.3 + 0.2 * hash(seed, 71, i)),
      i % 2 ? c.paint : wall,
      (hash(seed, 72, i) - 0.5) * 0.9,
      (hash(seed, 73, i) - 0.5) * 0.3,
      (hash(seed, 74, i) - 0.5) * 0.3,
    );
  for (let i = 0; i < 5; i++) {
    const [u, v] = [x + (hash(seed, 75, i) - 0.5) * sw * 0.8, z + (hash(seed, 76, i) - 0.5) * sd * 0.8],
      a = hash(seed, 77, i) * 6.28;
    at.bar(
      [u, top - 0.4, v],
      [u + Math.cos(a) * 0.9, top + 0.5 + hash(seed, 78, i), v + Math.sin(a) * 0.9],
      0.06,
      rust,
      3,
    );
  }
  if (stage === 2) heapOf(at, seed, bank, 30, tones);
  // Crumbs round its foot, none of them above a boot.
  for (let i = 0; i < 30; i++) {
    const size = 0.1 + 0.26 * hash(seed, 79, i) ** 2,
      a = hash(seed, 80, i) * 6.28,
      out = 0.5 + 0.16 * hash(seed, 81, i);
    at.box(
      Math.cos(a) * w * out,
      size * 0.3,
      Math.sin(a) * d * out,
      size * 1.6,
      size * 0.6,
      size,
      tones[i % 6]!,
      a * 3,
    );
  }
}

/** A lot that is torn or down, from far off. */
export function lotDownFar(c: Colony, { kind, seed }: Lot, stage: Stage): void {
  const box = bulk(kind),
    [w, d, tall] = box,
    wall = tone(c.wallTint, 0x2c2927, 0.6);
  if (light.has(kind)) return c.box(0, 0.35, 0, w * 0.7, 0.7, d * 0.6, wall);
  if (stage === 1) return c.box(0, (tall * TORN) / 2, 0, w, tall * TORN, d, wall);
  const { stump, bank } = lotRuin(seed, box);
  for (const [x, z, sw, sd, high] of [stump, bank]) c.box(x, high / 2, z, sw, high, sd, wall);
}

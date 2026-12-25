// What the weapon hub and the reticle show for an ordnance weapon: the spares on the belt, the refills in the pack, and
// each weapon's own sight.
import type { HudState, Slot } from './hud.ts';
import { C, clamp, TAU, type Painter } from './painter.ts';

const round = Math.round;

/** The full magazines beside the one in the weapon, and the refills in the pack where one is worn, of how many each
 *  came with. */
export interface Spares {
  readonly kind: 'tank' | 'drum' | 'box';
  readonly left: number;
  readonly belt?: number | undefined;
  readonly pack?: number | undefined;
  readonly packed?: number | undefined;
  /** Which of the Lobber's two fuses is set. */
  readonly fuse?: 'HIT' | 'BOUNCE';
}
/** A spare tank, drum and box of rounds: `#` its metal, `o` what it holds. */
const pictures: Readonly<Record<Spares['kind'], readonly string[]>> = {
  tank: [
    '...##...',
    '...##...',
    '.######.',
    '##oooo##',
    '#oooooo#',
    '#oooooo#',
    '#oooooo#',
    '#oooooo#',
    '##oooo##',
    '.######.',
  ],
  drum: [
    '..####..',
    '.######.',
    '##o##o##',
    '########',
    '#o####o#',
    '#o####o#',
    '########',
    '##o##o##',
    '.######.',
    '..####..',
  ],
  box: [
    '.######.',
    '.#....#.',
    '########',
    '#oooooo#',
    '########',
    '#oooooo#',
    '########',
    '#oooooo#',
    '########',
    '########',
  ],
};
const only = (rows: readonly string[], mark: string) =>
  rows.map((row) => row.replace(/[^.]/g, (one) => (one === mark ? '#' : '.')));

/** Draws them where a rifle's hub writes its reserve: `right` and `bottom` are that number's own edges. */
export function drawSpares(p: Painter, right: number, bottom: number, spares: Spares): void {
  const { kind, left, belt = 2, pack, packed = 4 } = spares;
  const { box, mask } = p;
  const rows = pictures[kind];
  for (let i = 0; i < belt; i++) {
    const [x, y] = [right - 8 - (belt - 1 - i) * 11, bottom - 10];
    const full = i < left;
    box(x - 1, y - 1, 10, 12, C.ink);
    mask(x, y, only(rows, '#'), full ? C.cloud : '#2b3443');
    if (full) mask(x, y, only(rows, 'o'), kind === 'tank' ? '#ff9a3c' : C.gold);
  }
  if (pack === undefined) return;
  for (let i = 0; i < packed; i++)
    box(right - 4 - (packed - 1 - i) * 5, bottom + 4, 4, 3, i < pack ? C.teal : '#2b3443');
}

/** The rail under a Lobber: six rounds, not a length. */
export function drawRounds(p: Painter, x: number, y: number, w: number, { rounds, max }: Slot, color: string): void {
  p.box(x, y, w, 4, C.ink);
  for (let i = 0; i < max; i++) {
    const [from, to] = [round((w * i) / max), round((w * (i + 1)) / max)];
    p.box(x + from, y, to - from - 1, 3, i < rounds ? color : C.steel);
  }
}

/** What each weapon's reticle turns and opens by. */
export interface Aimed {
  /** The Flamethrower's pressure. */
  readonly press?: number | undefined;
  /** How far the Lobber's drum still has to turn, 0 to 1, and its marks for ten, twenty and thirty metres. */
  readonly turn?: number | undefined;
  readonly ticks?: readonly number[] | undefined;
  /** What is fired now would reach an enemy. */
  readonly reach?: boolean | undefined;
}
type Pen = {
  readonly bar: (i: number, j: number, w: number, h: number, color?: string) => void;
  readonly circle: (r: number, a: number, b: number, color?: string) => void;
};
/** The Gatling's own reticle, which opens as this one burns. */
function torch({ bar, circle }: Pen, s: HudState, { press = 0 }: Aimed): void {
  const r = round(12 * (s.aim ? 0.63 : 1) + 4 * press);
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 - TAU / 4 + s.time * 0.0024 * press;
    circle(r, a - 0.69, a + 0.69);
    circle(r + 3, a - 0.45, a + 0.45, press > 0.85 ? C.warn : C.gold);
  }
  for (const d of [-1, 1]) bar(d * 5 - (d < 0 ? 1 : 0), 0, 2, 1);
  bar(0, 0, 1, 1, C.hot);
}
/** A ring that snaps shut as the drum turns, and marks under it for how far a shot has dropped. */
function lob({ bar, circle }: Pen, s: HudState, { turn = 0, ticks = [], reach }: Aimed): void {
  const color = s.slots[s.slot]!.rounds ? (reach ? C.gold : undefined) : C.warn;
  const r = round(12 + 7 * clamp(turn) ** 2);
  for (const a of [TAU / 2, 0]) circle(r, a - 0.62, a + 0.62, color);
  circle(r, -TAU / 4 - 0.3, -TAU / 4 + 0.3, color);
  for (const [i, low] of ticks.entries()) bar(i - 3, round(low), 7 - 2 * i, 1, i ? undefined : C.gold);
  bar(0, 0, 1, 1, C.hot);
}
export function ordnanceReticle(pen: Pen, s: HudState, kind: string): void {
  const aimed = s.aimed ?? {};
  if (kind === 'flamethrower') torch(pen, s, aimed);
  // Down the ladder, the ladder is the sight.
  else if (s.aim) pen.bar(0, 0, 1, 1, aimed.reach ? C.gold : C.hot);
  else lob(pen, s, aimed);
}

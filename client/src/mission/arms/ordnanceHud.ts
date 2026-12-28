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
/** The braced guns stay at the shoulder. Their sights are drawn at the eye in HUD pixels. */
export const BRACED_SIGHTS = {
  gatling: { segments: 3, span: 0.53, accent: 0.26, spacing: 3 },
  flamethrower: { segments: 2, span: 0.78, accent: 0.46, spacing: 3 },
} as const;
const hip = { segments: 3, span: 0.69, accent: 0.45, spacing: 3 };

function brace({ bar, circle }: Pen, s: HudState, kind: keyof typeof BRACED_SIGHTS, gap: number): void {
  const torch = kind === 'flamethrower';
  const drive = torch ? (s.aimed?.press ?? 0) : s.spin;
  const r = torch ? round(12 * (s.aim ? 0.63 : 1) + 4 * drive) : gap;
  const phase = torch
    ? -TAU / 4 + (s.aim ? 0 : s.time * 0.0024 * drive)
    : drive * 1.9 + (drive > 0.98 ? s.time * 0.005 : 0);
  const { segments, span, accent, spacing } = s.aim ? BRACED_SIGHTS[kind] : hip;
  for (let i = 0; i < segments; i++) {
    const a = (i * TAU) / segments + phase;
    circle(r, a - span, a + span);
    circle(r + spacing, a - accent, a + accent, drive > 0.85 ? C.warn : C.gold);
  }
  if (!s.aim) for (const d of [-1, 1]) bar(d * 5 - (d < 0 ? 1 : 0), 0, 2, 1);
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
export function ordnanceReticle(pen: Pen, s: HudState, kind: string, gap: number): void {
  const aimed = s.aimed ?? {};
  if (kind === 'flamethrower' || kind === 'gatling') brace(pen, s, kind, gap);
  // Down the ladder, the ladder is the sight.
  else if (s.aim) pen.bar(0, 0, 1, 1, aimed.reach ? C.gold : C.hot);
  else lob(pen, s, aimed);
}

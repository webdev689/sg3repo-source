// The boost's speed lines: streaks rushing out over the view's edges from the point the craft flies toward, more and
// longer the nearer its speed is to the boost's cap. Each streak keeps its own way and pace, the same every run, so
// they flow rather than flicker.
import type { Rgb } from '../forge/palette.ts';
import type { Flat } from './flat.ts';
import { seeded } from './sky.ts';

const COUNT = 32;
/** Where a streak's run starts and ends, shares of the way from the point flown toward to the view's corner. */
const RUN = [0.45, 1.1] as const;
/** A streak's length at the boost's cap, a share of that way; and its runs a second, the slowest and the fastest. */
const LENGTH = 0.3;
const PACE = [0.9, 1.8] as const;
/** How deep the streaks are drawn, metres: in front of the dust and the ship. */
const DEPTH = 1;

export interface Streak {
  readonly angle: number;
  readonly pace: number;
  readonly phase: number;
}

/** The streaks, each its way out, its pace and where in its run it starts. */
export function streaksOf(): Streak[] {
  const random = seeded(7);
  return Array.from({ length: COUNT }, () => ({
    angle: random() * 2 * Math.PI,
    pace: PACE[0] + random() * (PACE[1] - PACE[0]),
    phase: random(),
  }));
}

/** Draws `streaks` on `flat` over a view `width` by `height`, rushing out from (`x`, `y`) `seconds` into the flight,
 *  as strong as `share` of the boost: none at 0, every one at 1. */
export function drawSpeedLines(
  flat: Flat,
  streaks: readonly Streak[],
  view: { readonly width: number; readonly height: number },
  from: { readonly x: number; readonly y: number },
  share: number,
  seconds: number,
  rgb: Rgb,
): void {
  const reach = Math.hypot(view.width, view.height) / 2;
  for (const streak of streaks.slice(0, Math.ceil(share * streaks.length))) {
    const run = (((streak.phase + seconds * streak.pace) % 1) + 1) % 1;
    const start = reach * (RUN[0] + run * (RUN[1] - RUN[0]));
    const [across, down] = [Math.cos(streak.angle), Math.sin(streak.angle)];
    const end = start + reach * LENGTH * share;
    flat.line(
      [from.x + across * start, from.y + down * start, DEPTH],
      [from.x + across * end, from.y + down * end, DEPTH],
      rgb,
    );
  }
}

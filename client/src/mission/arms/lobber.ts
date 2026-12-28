// The Lobber in the hands: a drum whose chambers show which rounds are left and whose hub counts them, a glass that
// says how far off a shot would land, and the ladder that shows where.
import type { WeaponState } from './guns.ts';
import {
  type Board,
  DARK,
  FIRE,
  type Look,
  MADE,
  MINT,
  noise,
  type OrdnanceArt,
  RED,
  type Rgb,
  shown,
} from './ordnanceArt.ts';
import type { Gauges, Stand } from './ordnanceHeld.ts';

const { round, floor, min, max, hypot, atan2, sin, cos, abs, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

export const DRUM = 6;
/** The drum starts to turn this long after a shot and is round by the second. */
export const TURN = [0.1, 0.42] as const;
/** How far off a grenade fired now would first strike, whether it would have armed by then, and, on the cel, where
 *  that is and how low each distance of the ladder stands. */
export interface LobSight {
  readonly far: number;
  readonly armed: boolean;
  readonly mark: number;
  readonly rungs: readonly { readonly far: number; readonly y: number }[];
}

const RIM: Rgb = [5, 9, 17];
const DIAL: Rgb = [13, 27, 31];
const ROUND = [
  [-1, -2],
  [0, -2],
  [1, -2],
  [-2, -1],
  [2, -1],
  [-2, 0],
  [2, 0],
  [-2, 1],
  [2, 1],
  [-1, 2],
  [0, 2],
  [1, 2],
] as const;

export function drawDrum(board: Board, art: OrdnanceArt, at: Stand, s: WeaponState, { heat }: Gauges): void {
  const { cels, view, port, aimed, dx, dy, since, reload, fresh } = at;
  const left = fresh ? DRUM : (s.ammo ?? 0);
  const spent = DRUM - left;
  // The drum turns a sixth after a shot: `i` sixths of that so far. Then every chamber is one further on.
  const u = clamp((since - TURN[0]) / (TURN[1] - TURN[0]));
  const i = floor(6 * u * u * (3 - 2 * u));
  const on = spent - (spent && u < 1 ? 1 : 0);
  const brass = art.ramp[MADE.brass]!;
  const { hub, glass } = port;

  // The back of each round is bright while it is live and burnt once it has gone.
  const look: Look = (made, step, gauge, x, y, ink) => {
    if (made === MADE.brass && gauge) {
      if ((floor(gauge * DRUM) + on) % DRUM < spent) ink.col = brass[step >> 2]!;
    } else if (made === MADE.gauge) {
      if (gauge && hub && shown(String(left), x - dx - hub[0], y - dy - hub[1], port.roll)) ink.col = left ? MINT : RED;
    } else if (made === MADE.hot) {
      const hot = step > 1 ? floor(clamp(heat * 1.3 * gauge - 0.2) * 5 + 0.5) / 5 : 0;
      ink.add = hot ? [hot * 150, hot * 52, hot * 12] : DARK;
    }
  };

  // The flash and its smoke leave the far side of the muzzle, so they are drawn first and the metal covers their root.
  const [mx, my] = [port.mouth[0] + dx, port.mouth[1] + dy];
  if (reload === undefined) report(board, [mx, my], atan2(54 - my, 96 - mx), port.rim, since, spent, !!s.steady);
  board.lay(art, cels[view]!, dx, dy, look);
  if (reload !== undefined) return;
  if (i && i < 6 && !aimed && !s.steady) board.lay(art, cels['turn' + i]!, dx, dy, look);

  // The glass on the sight says how far off a shot fired now would land, red where it would not have armed. Down the
  // ladder it is let into the block.
  const sight = left ? s.heavy?.sight : undefined;
  const [gx, gy] = aimed ? [96 + dx, 90 + dy] : [round(glass![0]) + dx, round(glass![1]) - 2 + dy];
  for (let j = -4; j <= 4; j++)
    for (let k = -6; k <= 6; k++) {
      const [side, end] = [abs(k) === 6, abs(j) === 4];
      if (!side || !end) board.dot(gx + k, gy + j, side || end ? RIM : DIAL);
    }
  const range = sight && sight.far < 99.5 ? String(round(sight.far)) : '--';
  board.figures(range, gx + 1 - range.length * 2, gy - 2, range === '--' ? [74, 112, 112] : sight!.armed ? MINT : RED);
  if (aimed && port.ladder && sight && s.aim >= 0.875) ladder(board, art, port.ladder, dx, dy, sight);
}

/** A rung for each distance, the nearest to where the grenade would land lit, and a bead that rides where it will. */
function ladder(
  board: Board,
  { ramp }: OrdnanceArt,
  [left, right]: readonly [number, number],
  dx: number,
  dy: number,
  { rungs, mark, armed, far }: LobSight,
): void {
  const [steel, amber] = [ramp[MADE.steel]!, ramp[MADE.amber]!];
  if (!rungs.length) return;
  const near = rungs.reduce((best, one) => (abs(one.y - mark) < abs(best.y - mark) ? one : best));
  for (const rung of rungs) {
    const [lit, y] = [rung === near && Number.isFinite(far), round(rung.y + dy)];
    for (let i = 0; i < 4; i++)
      for (const x of [left + dx + i, right + dx - i]) {
        board.dot(x, y, lit ? amber[12]! : steel[10]!);
        board.dot(x, y + 1, steel[0]!);
      }
    board.figures(String(rung.far), left + dx - 12, y - 2, lit ? amber[14]! : amber[10]!, RIM);
  }
  if (!Number.isFinite(mark) || !Number.isFinite(far)) return;
  // The bead stands on the hit, which stays where it is as the kick lifts the ladder.
  const [x, y] = [96, round(mark)];
  for (const [i, j] of ROUND) board.dot(x + i, y + j, RIM);
  for (let i = -1; i < 2; i++)
    for (let j = -1; j < 2; j++) {
      const middle = !i && !j;
      board.dot(
        x + i,
        y + j,
        armed ? (middle ? [255, 255, 255] : [73, 207, 214]) : middle ? [255, 220, 190] : [255, 96, 60],
      );
    }
}

/** The muzzle's flash, a star with four long points, and the smoke that rolls off the way the grenade went. */
function report(
  board: Board,
  [mx, my]: readonly [number, number],
  to: number,
  rim: number,
  t: number,
  spent: number,
  steady: boolean,
): void {
  const seed = spent * 7;
  if (t < 0.13 && !steady) {
    const [grow, fade] = [min(1, t / 0.03), clamp((0.13 - t) / 0.1)];
    for (let j = -26; j <= 26; j++)
      for (let k = -26; k <= 26; k++) {
        const [r, way] = [hypot(k, j), atan2(j, k)];
        const a = abs(((way - to + 3 * PI) % (2 * PI)) - PI);
        const star = 0.62 + 0.38 * cos((way - to) * 4) ** 2;
        const long = rim + (5 + 9 * star * (1 - (a / PI) * 0.55)) * grow * (0.55 + 0.45 * fade);
        if (r > long + 2) continue;
        const h = ((long - r) / 9) * (0.5 + fade) + (noise(k * 0.45 + seed, j * 0.45) - 0.5) * 0.75;
        if (h > 0.16) board.dot(mx + k, my + j, FIRE[min(5, floor(h * 5.4))]!);
      }
  }
  if (t <= 0.05 || t >= 1.25) return;
  for (let p = 0; p < 7; p++) {
    const u = (t - 0.05 - p * 0.035) / (0.75 + 0.06 * p);
    if (u <= 0 || u >= 1) continue;
    const far = rim + 2 + u * 13 * (1 - p * 0.06);
    const x = mx + cos(to) * far + (noise(p * 3.1, seed / 7) - 0.5) * 9 * u;
    const y = my + sin(to) * far - u * u * 11 + (noise(p * 5.7, seed / 7 + 3) - 0.5) * 7 * u;
    const [wide, v] = [2.2 + u * 5.5, 206 - 86 * u];
    for (let j = -9; j <= 9; j++)
      for (let k = -9; k <= 9; k++) {
        const r = hypot(k, j) / wide;
        if (r >= 1 || noise((x + k) * 0.32 + p * 9, (y + j) * 0.32 - t * 3) * (1.15 - r * 0.55) <= 0.3 + u * 0.62)
          continue;
        board.dot(x + k, y + j, j < -wide * 0.2 ? [v, v * 0.99, v * 0.95] : [v * 0.78, v * 0.78, v * 0.8]);
      }
  }
}

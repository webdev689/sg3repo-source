// The Lobber in the hands: a drum whose chambers show which rounds are left and whose hub counts them, a glass that
// says how far off a shot would land, and the ladder that shows where.
import { carrySight, coversRung } from './lobberSight.ts';
import { layWeapon } from './ordnanceReload.ts';
import type { WeaponState } from './guns.ts';
import {
  type Board,
  DARK,
  FIRE,
  inked,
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
const HINGE = 79;

export function drawDrum(board: Board, art: OrdnanceArt, at: Stand, s: WeaponState, { heat }: Gauges): void {
  const { cels, port, aimed, dx, dy, since, reload, fresh } = at;
  const left = fresh ? DRUM : (s.ammo ?? 0);
  const spent = DRUM - left;
  // The drum turns a sixth after a shot: `i` sixths of that so far. Then every chamber is one further on.
  const u = clamp((since - TURN[0]) / (TURN[1] - TURN[0]));
  const i = floor(6 * u * u * (3 - 2 * u));
  const on = spent - (spent && u < 1 ? 1 : 0);
  const brass = art.ramp[MADE.brass]!;
  const { hub, glass } = port;
  const folded = aimed ? undefined : carrySight(port);

  // The back of each round is bright while it is live and burnt once it has gone.
  const look: Look = (made, step, gauge, x, y, ink) => {
    // Above the hinge, only the steel uprights and their short hooks reach outside the aperture.
    // Suppress these while drawing the body so a flash behind the posts can still show through.
    if (folded && (made === MADE.steel || made === MADE.plate) && coversRung(folded, x - dx, y - dy)) ink.hide = true;
    else if (aimed && port.ladder && made === MADE.steel && y - dy < HINGE) {
      const [left, right] = port.ladder;
      ink.hide = y - dy < 37 || x - dx < left || x - dx > right;
    } else if (made === MADE.brass && gauge) {
      if ((floor(gauge * DRUM) + on) % DRUM < spent) ink.col = brass[step >> 2]!;
    } else if (made === MADE.gauge) {
      if (aimed && gauge && hub && shown(String(left), x - dx - hub[0], y - dy - hub[1], port.roll))
        ink.col = left ? MINT : RED;
    } else if (made === MADE.hot) {
      const hot = step > 1 ? floor(clamp(heat * 1.3 * gauge - 0.2) * 5 + 0.5) / 5 : 0;
      ink.add = hot ? [hot * 150, hot * 52, hot * 12] : DARK;
    }
  };

  // The flash and its smoke leave the far side of the muzzle, so they are drawn first and the metal covers their root.
  const [mx, my] = [port.mouth[0] + dx, port.mouth[1] + dy];
  if (reload === undefined) report(board, [mx, my], atan2(54 - my, 96 - mx), port.rim, since, spent, !!s.steady);
  layWeapon(board, art, at, look);
  if (reload !== undefined) return;
  if (i && i < 6 && !aimed && !s.steady) board.lay(art, cels['turn' + i]!, dx, dy, look);

  // The glass on the sight says how far off a shot fired now would land, red where it would not have armed. Down the
  // ladder it is let into the block.
  const sight = left ? s.heavy?.sight : undefined;
  const [gx, gy] = aimed ? [96 + dx, 90 + dy] : [round(glass![0]) + dx, round(glass![1]) + dy];
  for (let j = -4; j <= 4; j++)
    for (let k = -6; k <= 6; k++) {
      const [side, end] = [abs(k) === 6, abs(j) === 4];
      if (!side || !end) board.dot(gx + k, gy + j, side || end ? RIM : DIAL);
    }
  const range = sight && sight.far < 99.5 ? String(round(sight.far)) : '--';
  board.figures(range, gx + 1 - range.length * 2, gy - 2, range === '--' ? [74, 112, 112] : sight!.armed ? MINT : RED);
}

// At native resolution the rolling 3 by 5 figure can lose a whole stroke.
// Sample the font on the same grid as the fine steel, after laying the hand
// and drum. Only the visible glass receives ink, never the overlapping lip.
export function finishDrumCounter(
  data: Uint8ClampedArray,
  stride: number,
  pad: number,
  at: Stand,
  board: Board,
  ammo: number,
) {
  const { hub, roll, turned = roll } = at.port;
  if (!hub || at.aimed) return;
  const left = at.fresh ? DRUM : ammo;
  const text = String(left);
  const colour = left ? MINT : RED;
  const cx = round((hub[0] + at.dx) * 2) - 1,
    cy = round((hub[1] + at.dy) * 2);
  const c = cos(turned),
    s = sin(turned);
  for (let y = -6; y < 6; y++) {
    const v = cy + y;
    if (v < 0 || v >= 2 * board.high) continue;
    for (let x = -6; x < 6; x++) {
      const u = cx + x;
      if (u < 0 || u >= 2 * board.wide || board.material[(v >> 1) * board.wide + (u >> 1)]! >> 4 !== MADE.gauge)
        continue;
      const a = (x + 0.5) * c - (y + 0.5) * s,
        b = (x + 0.5) * s + (y + 0.5) * c;
      if (!inked(text, floor((a + 3) / 2), floor((b + 5) / 2))) continue;
      const index = (v * stride + u + 2 * pad) * 4;
      data.set(colour, index);
    }
  }
}

/** Logical display pixels. Only the hinge follows the gun's kick. The bead follows the room's predicted impact. */
export const LOBBER_SIGHT = { halfGap: 58, post: 11, height: 184, hook: 16, rung: 14, bead: 4 } as const;
type Ladder = { [K in keyof typeof LOBBER_SIGHT]: number };

export function drawLadder(
  ctx: OffscreenCanvasRenderingContext2D,
  { dx, dy, aimed, port }: Stand,
  s: WeaponState,
  shape: Ladder = LOBBER_SIGHT,
): void {
  if (!aimed || !port.ladder) return;
  const { halfGap, post, height, hook, rung, bead } = shape;
  const cx = 384 + 4 * dx,
    foot = HINGE * 4 + dy * 4,
    top = foot - height;
  const rim = '#050911';
  const box = (x: number, y: number, w: number, h: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  ctx.save();
  for (const side of [-1, 1]) {
    const x = cx + side * halfGap - (side < 0 ? post : 0);
    const lip = x - (side > 0 ? hook : 0);
    box(x, top + 3, post, height - 3, rim);
    box(lip + 2, top, hook + post - 4, post, rim);
    box(lip, top + 2, hook + post, post - 4, rim);
    box(x + 2, top + 3, post - 4, height - 3, side < 0 ? '#435064' : '#2a3546');
    box(lip + 2, top + 2, hook + post - 4, post - 5, '#566377');
    box(lip + 3, top + 2, hook + post - 6, 2, '#84909f');
    // The hinge darkens the foot. Only the left bevel and the hook catch direct light.
    const glint = side < 0 ? '#c0c7d0' : '#84909f';
    box(x + 2, top + 4, 2, height - 6, side < 0 ? '#68768a' : '#435064');
    box(x + 2, foot - 24, post - 4, 22, side < 0 ? '#2a3546' : '#1a2231');
    box(x + 2, top + 7, 2, 11, glint);
    box(lip + 4, top + 2, Math.min(hook, 9), 2, glint);
  }
  const sight = s.ammo && s.aim >= 0.875 ? s.heavy?.sight : undefined;
  if (sight && sight.rungs.length) {
    const { rungs, mark, armed, far } = sight;
    const valid = Number.isFinite(mark) && Number.isFinite(far);
    const near = rungs.reduce((a, b) => (abs(a.y - mark) < abs(b.y - mark) ? a : b));
    for (const tick of rungs) {
      const y = round(4 * (tick.y + dy + 0.5));
      const lit = valid && tick === near;
      for (const side of [-1, 1]) {
        const x = cx + side * halfGap - (side > 0 ? rung : 0);
        box(x, y - 2, rung, 5, rim);
        box(x, y - 1, rung, 2, lit ? '#fbd37e' : '#84909f');
      }
      const label = String(tick.far);
      for (const shadow of [1, 0]) {
        for (let j = 0; j < 5; j++) {
          for (let i = 0; i < label.length * 4; i++) {
            if (!inked(label, i, j)) continue;
            const x = cx - halfGap - post - 4 - (label.length * 4 - i) * 3;
            box(
              x - shadow,
              y + 3 * j - 7 - shadow,
              3 + shadow * 2,
              3 + shadow * 2,
              shadow ? rim : lit ? '#fff0b8' : '#efb24c',
            );
          }
        }
      }
    }
    if (valid) {
      const y = round(4 * (mark + 0.5));
      for (const d of [2, 0]) {
        const r = bead + d,
          colour = d ? rim : armed ? '#49cfd6' : '#ff603c';
        box(384 - r, y - 2, r * 2, 4, colour);
        box(384 - 2, y - r, 4, r * 2, colour);
      }
      box(383, y - 1, 2, 2, armed ? '#ffffff' : '#ffdcbe');
    }
  }
  ctx.restore();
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

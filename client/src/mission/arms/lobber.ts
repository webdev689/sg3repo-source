// The Lobber in the hands: a drum whose chambers show which rounds are left, a glass that says how far off a shot
// would land, the ladder that shows where, and a drum changed by hand.
import { chambers } from './ordnanceDetails.ts';
import { detached } from './reload.ts';
import {
  type Board,
  DARK,
  FIRE,
  type Look,
  MADE,
  type Move,
  noise,
  type OrdnanceArt,
  type Rgb,
} from './ordnanceArt.ts';

const { round, floor, min, max, hypot, atan2, sin, cos, abs, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

export const DRUM = 6;
/** What is drawn of it: a frame of one of the Gatling's own clips, and what its drum and sights stand at. */
export interface Drum {
  readonly clip: string;
  readonly frame: number;
  readonly aim: number;
  /** Seconds since its last shot. */
  readonly since: number;
  readonly rounds: number;
  /** Where the drum is between two chambers, 5 down to 0. */
  readonly phase: number;
  readonly heat: number;
  readonly steady: boolean;
  readonly sight?: LobSight | undefined;
}
/** How far off a grenade fired now would first strike, whether it would have armed by then, and, on the cel, where
 *  that is and how low each distance of the ladder stands. */
export interface LobSight {
  readonly far: number;
  readonly armed: boolean;
  readonly mark: number;
  readonly rungs: readonly { readonly far: number; readonly y: number }[];
}

/** How far a shot throws it, each step 36 ms: as the game's rifles are, but slower and heavier. */
const KICK: Readonly<Record<'hip' | 'aim', readonly (readonly [number, number])[]>> = {
  hip: [
    [4, -1],
    [8, -6],
    [9, -9],
    [8, -9],
    [6, -7],
    [4, -5],
    [2, -3],
    [1, -1],
    [0, 1],
    [0, 1],
  ],
  aim: [
    [1, -1],
    [2, -4],
    [2, -6],
    [2, -6],
    [1, -4],
    [1, -3],
    [0, -1],
    [0, 1],
    [0, 1],
  ],
};
/** Where the range glass stands: on the folded sight at the hip, let into the frame behind the raised ladder. */
const GLASS = { lob: [128, 69], lobSight: [96, 97] } as const;
const MINT: Rgb = [138, 245, 226];
const RED: Rgb = [255, 110, 72];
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

type DrumMotion = Pick<Drum, 'clip' | 'frame' | 'aim' | 'since' | 'steady'>;

/** Where the baked view stands in this frame. Down the ladder nothing sways, or its marks would lie. */
export function drumPose({ moves, lobber }: OrdnanceArt, o: DrumMotion) {
  const aimed = /ADS|AimWalk/.test(o.clip);
  const [idle, sight] = [moves['Idle']![0]!, lobber['ADS']![0]!];
  const move: Move = aimed ? sight : ((lobber[o.clip] ?? moves[o.clip])?.[o.frame] ?? idle);
  const swap = o.clip === 'Reload';
  // The hip drawing ends at the right edge. Dip it into the change and bring the raised sight in from the right.
  const step = swap ? 0 : round(clamp(o.aim) * 4);
  const settle = aimed ? 4 - step : 0;
  const kick = (aimed ? KICK.aim : KICK.hip)[swap || o.steady ? -1 : floor(o.since / 0.036)] ?? [0, 0];
  return {
    move,
    aimed,
    view: aimed ? ('lobSight' as const) : ('lob' as const),
    dx: (aimed ? 0 : move[0] - idle[0]) + kick[0] + settle * 6,
    dy: (aimed ? 0 : move[1] - idle[1]) + kick[1] + (aimed ? settle * 3 : step * 3),
  };
}

export function drawDrum(board: Board, art: OrdnanceArt, o: Drum): void {
  const { move, view, aimed, dx, dy } = drumPose(art, o);
  const { ramp, at, ports, moves, lobber } = art;
  const { frame: i, since, rounds } = o;
  const swap = o.clip === 'Reload';
  const gone = detached(o.clip, i);
  const loose = swap ? art.drum[i] : undefined;
  const port = ports[view]!;
  const fired = DRUM - rounds;

  // The back of each round is brass while it is live and burnt once it has gone. The drum turns a sixth after a shot.
  const look = (spent: number): Look => {
    const turned = spent - (since < 0.1 && spent ? 1 : 0);
    return (made, step, gauge, _x, _y, ink) => {
      if (made === MADE.glass) {
        const chamber = (((floor(gauge * DRUM) - turned) % DRUM) + DRUM) % DRUM;
        const live = (DRUM - chamber) % DRUM >= spent;
        ink.col = live ? ramp[MADE.brass]![step >> 1]! : ramp[MADE.copper]![max(0, (step >> 1) - 3)]!;
      } else if (made === MADE.dial) ink.col = DIAL;
      else if (made === MADE.hot) {
        const hot = step > 1 ? floor(clamp(o.heat * 1.3 * gauge - 0.2) * 5 + 0.5) / 5 : 0;
        ink.add = hot ? [hot * 150, hot * 52, hot * 12] : DARK;
      }
    };
  };
  const held = look(fired);
  const gun = (near = false) => {
    board.lay(art, gone ? 'lobBare' : view, dx, dy, held, near);
    if (!gone && o.phase) board.lay(art, view + o.phase, dx, dy, held, near);
  };
  // What was left in the old drum, then a full one, in the hand.
  const can = () => {
    const [x, y, turned] = loose!;
    const [left, spent] = i < 30 ? [rounds, fired] : [DRUM, 0];
    const hub = ports['drum' + turned]!.dial!;
    board.lay(art, 'drum' + turned, round(x - hub[0]), round(y - hub[1]), look(spent));
    board.figures(String(left), round(x) - 1, round(y) - 2, left ? MINT : RED);
  };
  const hand = () => {
    const [x, y, which, hx, hy] = move;
    if (which < 0) return;
    const rest = aimed ? lobber['ADS']![0]! : moves['Idle']![0]!;
    const piece = at['hand' + which]!;
    const [fx, fy] = swap ? [0, 0] : [dx - (x - rest[0]), dy - (y - rest[1])];
    board.lay(art, 'hand' + which, hx + fx - piece[4], hy + fy - piece[5]);
  };

  // The flash and its smoke leave the far side of the muzzle, so they are drawn first and the metal covers their root.
  if (!swap) {
    const x = port.mouth[0] + dx;
    const y = port.mouth[1] + dy;
    report(board, [x, y], atan2(54 - y, 96 - x), port.rim, o);
  }
  if (loose) {
    gun();
    can();
    board.lay(art, 'lobFront', dx, dy, held);
    hand();
  } else if (aimed) {
    hand();
    gun();
  } else {
    gun();
    hand();
    if (!swap || i < 6 || i > 62) gun(true);
  }

  // The hub counts the rounds in the drum. The glass on the sight says how far off a shot fired now would land, red
  // where it would not have armed.
  if (!gone && port.dial)
    board.figures(String(rounds), round(port.dial[0] + dx) - 1, round(port.dial[1] + dy) - 2, rounds ? MINT : RED);
  const sight = rounds > 0 && !swap ? o.sight : undefined;
  const [gx, gy] = [GLASS[view][0] + dx, GLASS[view][1] + dy];
  const plate = ramp[MADE.plate]!;
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < 15; x++) {
      if ((x === 0 || x === 14) && (y === 0 || y === 10)) continue;
      const rim = x < 1 || x > 13 || y < 1 || y > 9;
      const edge = x < 2 || x > 12 || y < 2 || y > 8;
      const metal = plate[y < 2 ? 6 : x < 2 ? 4 : 2]!;
      board.dot(gx - 7 + x, gy - 5 + y, rim ? RIM : edge ? metal : y === 2 ? [24, 46, 50] : DIAL);
    }
  chambers(board, gx, gy, gone ? undefined : rounds);
  const range = sight && sight.far < 99.5 ? String(round(sight.far)) : '--';
  board.figures(range, gx + 1 - range.length * 2, gy - 2, range === '--' ? [74, 112, 112] : sight!.armed ? MINT : RED);
  if (aimed && port.ladder && sight && o.aim >= 0.875) ladder(board, art, port.ladder, dx, dy, sight);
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
  const [plate, amber] = [ramp[MADE.plate]!, ramp[MADE.amber]!];
  if (!rungs.length) return;
  const near = rungs.reduce((best, one) => (abs(one.y - mark) < abs(best.y - mark) ? one : best));
  for (const rung of rungs) {
    const [lit, y] = [rung === near && Number.isFinite(far), round(rung.y + dy)];
    for (let i = 0; i < 4; i++)
      for (const x of [left + dx + i, right + dx - i]) {
        board.dot(x, y, lit ? amber[6]! : plate[5]!);
        board.dot(x, y + 1, plate[0]!);
      }
    board.figures(String(rung.far), left + dx - 12, y - 2, lit ? amber[7]! : amber[5]!, RIM);
  }
  if (!Number.isFinite(mark) || !Number.isFinite(far)) return;
  // The bead is projected from the room hit. The metal ladder can kick without moving that hit.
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
  { since: t, rounds, steady }: Drum,
): void {
  const seed = (DRUM - rounds) * 7;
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

// The Flamethrower in the hands: its fuel behind the glass, the needle that says what is left, the pilot light, the
// fire that licks round the nozzle, the metal glowing after a long burn, and a tank changed by hand.
import { pressure } from './ordnanceDetails.ts';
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

/** What is drawn of it: a frame of one of the Gatling's own clips, and what its gauges stand at. */
export interface Torch {
  readonly clip: string;
  readonly frame: number;
  readonly time: number;
  readonly aim: number;
  /** The pressure behind the trigger, and what is left in the tank, 0 to 1. */
  readonly press: number;
  readonly steady?: boolean;
  readonly level: number;
  /** Where the dial's needle stands, how far the pilot light has caught, how hot the metal is and how burnt the lip. */
  readonly needle: number;
  readonly pilot: number;
  readonly heat: number;
  readonly burnt: number;
  /** How fast its carrier goes sideways, which bends the pilot light. */
  readonly lean: number;
}

/** Where the tank is in each frame of a change that has it in the hand, and how it is turned. */
const TANK: Readonly<Record<number, readonly [number, number, number]>> = {
  16: [112, 92, 6],
  17: [108, 90, 0],
  18: [103, 88, 0],
  19: [97, 84, 0],
  20: [88, 78, 1],
  21: [77, 71, 1],
  22: [65, 67, 2],
  23: [53, 66, 2],
  24: [46, 68, 3],
  25: [40, 76, 3],
  26: [36, 86, 3],
  27: [34, 98, 3],
  34: [29, 99, 3],
  35: [28, 85, 3],
  36: [32, 74, 3],
  37: [40, 66, 4],
  38: [48, 68, 4],
  39: [56, 65, 2],
  40: [64, 65, 2],
  41: [70, 66, 5],
  42: [73, 70, 5],
  43: [77, 73, 1],
  44: [81, 77, 6],
  45: [84, 80, 6],
  46: [90, 83, 0],
  47: [104, 90, 0],
};
const CREAM: Rgb = [222, 212, 178];

/** Where the baked view stands in this frame: under fire it trembles on the pressure. */
export function torchPose(
  { moves }: OrdnanceArt,
  o: Pick<Torch, 'clip' | 'frame' | 'time' | 'aim' | 'press' | 'steady'>,
) {
  const aimed = /ADS|AimWalk/.test(o.clip);
  const [idle, sight] = [moves['Idle']![0]!, moves['ADS']![0]!];
  const move: Move = moves[o.clip]?.[o.frame] ?? idle;
  const base = aimed ? sight : idle;
  const swap = o.clip === 'Reload';
  const slide = swap ? 0 : aimed ? (1 - o.aim) * 2 : o.aim * 2;
  const [n, m] = [noise(o.time * 19, 3), noise(o.time * 23, 9)];
  // The reload hand and tank already move together. No leftover shoulder or pump motion on this track.
  const pulse = aimed ? [round(n), round(m)] : [round(0.6 + n * 1.3), round(0.4 + m * 1.3)];
  const shake = swap || o.steady || o.press <= 0.05 ? [0, 0] : pulse;
  return {
    move,
    aimed,
    view: aimed ? 'torchSight' : 'torch',
    dx: move[0] - base[0] + shake[0]! + (aimed ? round(slide * 5) : -round(slide * 4)),
    dy: move[1] - base[1] + shake[1]! + (aimed ? round(slide * 8) : -round(slide * 3)),
  };
}

/** The dial's face: cream under glass, shaded by its rim, ticks round the edge, and red where it runs dry. */
function face(x: number, y: number): Rgb {
  const [r, a] = [hypot(x, y), (((atan2(y, x) - 2.36) % (2 * PI)) + 2 * PI) % (2 * PI)];
  if (r > 3.7 && a < 4.9)
    return a < 1.02 ? [196, 48, 30] : abs(a / 0.785 - round(a / 0.785)) < 0.2 ? [64, 52, 40] : CREAM;
  if (x + y < -5) return [150, 140, 112];
  if (x - y > 3 && abs(x + y) < 1.5) return [255, 253, 240];
  return x + y > 3.5 ? [238, 230, 200] : CREAM;
}

export function drawTorch(board: Board, art: OrdnanceArt, o: Torch): void {
  const { move, view, aimed, dx, dy } = torchPose(art, o);
  const { ramp, at, ports, moves } = art;
  const { frame: i, time } = o;
  const swap = o.clip === 'Reload';
  const gone = detached(o.clip, i);
  const tank = swap ? TANK[i] : undefined;
  const port = ports[view]!;
  const feeds = !swap && o.press > 0.05;

  const look =
    (level: number, dial?: readonly [number, number]): Look =>
    (made, step, gauge, x, y, ink) => {
      if (made === MADE.glass) {
        const calm = level < 0.99;
        if (gauge >= level + (calm ? 0.02 * sin(time * 3 + (x - dx) * 0.8) : 0)) return;
        const amber = ramp[MADE.amber]!;
        ink.col = amber[min(6, (step >> 1) + 1)]!;
        // The top of the fuel catches the light, and bubbles run up the glass toward the nozzle while it feeds.
        if ((calm && gauge > level - 0.09) || (feeds && noise(gauge * 13 - time * 9, x * 0.9) > 0.74))
          ink.col = amber[7]!;
      } else if (made === MADE.dial && dial) ink.col = face(x - dx - dial[0], y - dy - dial[1]);
      else if (made === MADE.hot || made === MADE.rubber) {
        // Fire blackens the lip for good.
        if (made === MADE.hot && o.burnt) {
          const d = 1 - 0.5 * o.burnt * gauge * gauge;
          ink.col = [ink.col[0] * d, ink.col[1] * d * 0.98, ink.col[2] * d];
        }
        const hot = step > 1 ? floor(clamp(o.heat * 1.5 * gauge - 0.12) * 6 + 0.5) / 6 : 0;
        ink.add = hot ? [hot * 235, hot * (hot > 0.6 ? 150 : 70), hot * (hot > 0.85 ? 70 : 14)] : DARK;
      }
    };
  const gun = () => board.lay(art, gone ? 'torchBare' : view, dx, dy, look(gone ? 0 : o.level, port.dial));
  const can = () => {
    const [x, y, turned] = tank!;
    const piece = at['tank' + turned]!;
    board.lay(art, 'tank' + turned, x - piece[4], y - piece[5], look(i < 30 ? o.level : 1));
  };

  // Fire leaves the far side of the nozzle, which opens away from the eye. So it is drawn first, and the metal covers
  // all of it but what stands out past the rim.
  const [mx, my, rim] = [port.mouth[0] + dx, port.mouth[1] + dy, port.rim];
  if (feeds) lick(board, mx, my, rim, o);
  else if (o.heat > 0.25)
    for (let j = 0; j < 7 * o.heat; j++) {
      const f = (time * 0.55 + j * 0.143) % 1;
      if (noise(j * 7.3, floor(time * 3)) > 0.35)
        board.dot(mx - 2 + sin(f * 5 + j) * 2.4 * f, my - rim + 2 - f * 15, [104 - f * 50, 96 - f * 46, 94 - f * 40]);
    }
  const pilot = port.pilot!;
  pilotLight(board, pilot[0] + dx, pilot[1] + dy, o);

  if (tank && i < 22) {
    can();
    gun();
  } else {
    gun();
    if (tank) can();
  }
  // The needle trembles while it feeds, and shakes once it is in the red.
  const [cx, cy] = [port.dial![0] + dx, port.dial![1] + dy];
  pressure(board, cx, cy, o.level, !gone);
  const low = o.needle < 0.2 && feeds;
  const tremble = feeds ? (noise(time * 21, 5) - 0.5) * (low ? 0.14 : 0.045) : 0;
  const turn = 2.36 + 4.71 * clamp(o.needle + tremble, -0.02, 1.03);
  for (let r = 0; r <= 4; r += 0.5)
    board.dot(cx + cos(turn) * r, cy + sin(turn) * r, low ? [214, 40, 20] : [150, 30, 20]);
  board.dot(cx, cy, [48, 34, 26]);
  if (swap && i >= 16 && i < 34) vapour(board, i, dx, dy);
  const [x, y, hand, hx, hy] = move;
  if (hand < 0) return;
  // The hand goes with the gun, but for a change of tank, where it has its own way to go.
  const rest = aimed ? moves['ADS']![0]! : moves['Idle']![0]!;
  const piece = at['hand' + hand]!;
  const [fx, fy] = swap ? [0, 0] : [dx - (x - rest[0]), dy - (y - rest[1])];
  board.lay(art, 'hand' + hand, hx + fx - piece[4], hy + fy - piece[5]);
}

/** Licks curl out round the lip, longest on the side the jet leaves by, which is toward the sight. */
function lick(board: Board, mx: number, my: number, rim: number, { press, time }: Torch): void {
  const to = atan2(54 - my, 96 - mx);
  const wide = floor(rim + 7);
  for (let j = -wide; j <= wide; j++)
    for (let k = -wide; k <= wide; k++) {
      const [r, way] = [hypot(k, j), atan2(j, k)];
      const a = abs(((way - to + 3 * PI) % (2 * PI)) - PI);
      if (r < rim - 3 || a > 2) continue;
      const tall = ((1 - a / 2) * 3.4 + 0.2) * press;
      const h = (tall - (r - rim)) / 3 + (noise(way * 2.1 + 7, r * 0.3 - time * 13) - 0.5) * 1.7;
      if (h > 0.3) board.dot(mx + k, my + j, h < 0.5 && r < rim + 1.3 ? [92, 136, 232] : FIRE[min(4, floor(h * 3.1))]!);
    }
}

/** It sparks and catches once there is fuel behind it, then always burns. Its foot is hidden by its own cup. */
function pilotLight(board: Board, x: number, y: number, { pilot, time, press, lean }: Torch): void {
  if (pilot <= 0) return;
  if (pilot < 0.45) {
    if (noise(time * 34, 2) <= 0.42) return;
    const sparks = [
      [0, -2],
      [-1, -3],
      [1, -3],
      [0, -4],
      [-2, -2],
      [-3, -1],
      [-2, -4],
    ] as const;
    for (const [i, j] of sparks)
      if (noise(time * 41, i * 3 + j) > 0.45) board.dot(x + i, y + j, j > -3 ? [255, 255, 255] : [150, 196, 255]);
    return;
  }
  const high = 6 + floor(noise(time * 13, x) * 2.9) + (press > 0.1 ? 1 : 0);
  for (let j = 0; j < high; j++) {
    const bend = round((noise(time * 9 + j * 0.5, x * 3) - 0.5) * 1.4 * j * 0.4 - clamp(lean * j * 0.4, -2, 2));
    for (const i of j < high - 3 ? [-1, 0] : [0])
      board.dot(x + i + bend, y - j, j < 3 ? [92, 142, 255] : j < high - 1 ? [255, 198, 92] : [255, 120, 34]);
  }
}

/** What escapes as the old tank comes off, and the last drops out of it. */
function vapour(board: Board, i: number, dx: number, dy: number): void {
  const t = (i - 16) / 18;
  for (let j = 0; j < 16; j++) {
    const u = t * 1.5 - j * 0.035;
    if (u <= 0 || u >= 1 || noise(j * 5.1, i * 0.9) <= u * 0.8) continue;
    const x = 121 + dx - 9 * u + (noise(j * 3.7, 1) - 0.5) * (4 + 13 * u);
    board.dot(x, 99 + dy - 17 * u + (noise(j * 7.9, 2) - 0.5) * 5, u < 0.4 ? [206, 212, 210] : [128, 134, 136]);
  }
  for (let j = 0; j < 4; j++) {
    const u = (i - 17 - j * 2.6) / 7;
    if (u > 0 && u < 1) board.dot(119 + dx + j * 1.7, 98 + dy + 12 * u * u, [242, 150, 44]);
  }
}

// The Flamethrower in the hands: its fuel behind two glasses, the needle that says what is left, the pilot light, the
// fire that licks round the nozzle and the metal glowing after a long burn.
import { layWeapon } from './ordnanceReload.ts';
import { guns, type WeaponState } from './guns.ts';
import { type Board, DARK, FIRE, type Look, MADE, noise, type OrdnanceArt, type Rgb, upright } from './ordnanceArt.ts';
import { type Gauges, OFF, type Stand } from './ordnanceHeld.ts';

const { round, floor, min, max, hypot, atan2, sin, cos, abs, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

const CREAM: Rgb = [222, 212, 178];

/** Under fire it trembles on the pressure `press`, less where it is braced. */
export function tremble(press: number, time: number, aimed: boolean): readonly [number, number] {
  if (press <= 0.05) return [0, 0];
  const [n, m] = [noise(time * 19, 3), noise(time * 23, 9)];
  return aimed ? [round(n), round(m)] : [round(0.6 + n * 1.3), round(0.4 + m * 1.3)];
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

/** What its fire is drawn by: the pressure behind the trigger, the clock, and how fast its carrier goes sideways. */
interface Burning {
  readonly press: number;
  readonly time: number;
  readonly lean: number;
}

export function drawTorch(board: Board, art: OrdnanceArt, at: Stand, s: WeaponState, gauges: Gauges): void {
  const { port, dx, dy, reload, fresh, time } = at;
  const { mag, commit } = guns['Flamethrower']!;
  const { lean = 0 } = s.heavy ?? {};
  // The pressure dies away over the start of a change, with the nozzle turned from what it burned.
  const press = reload === undefined ? (s.heavy?.press ?? 0) : 0;
  const { needle, pilot, heat, burnt } = gauges;
  const left = (s.ammo ?? 0) / mag;
  // The glass on its shoulder is dry while no tank is seated; the other goes with the tank it is on.
  const line = reload === undefined || reload < OFF ? left : reload < commit ? 0 : 1;
  const tank = fresh ? 1 : left;
  const feeds = press > 0.05;
  const amber = art.ramp[MADE.amber]!;
  const [cx, cy] = [port.dial![0] + dx, port.dial![1] + dy];

  const look: Look = (made, step, gauge, x, y, ink) => {
    if (made === MADE.gauge) {
      const [level, up] = gauge < 0.5 ? [line, 2 * gauge] : [tank, 2 * gauge - 1];
      const calm = level < 0.99;
      if (!level || up >= level + (calm ? 0.02 * sin(time * 3 + (x - dx) * 0.8) : 0)) return;
      // The top of the fuel catches the light, and bubbles run up the glass toward the nozzle while it feeds.
      const bright = (calm && up > level - 0.09) || (feeds && noise(up * 13 - time * 9, x * 0.9) > 0.74);
      ink.col = amber[bright ? 14 : min(12, step + 4)]!;
    } else if (made === MADE.dial) ink.col = face(...upright(x - cx, y - cy, port.roll));
    else if (made === MADE.hot || made === MADE.rubber) {
      // Fire blackens the lip for good.
      if (made === MADE.hot && burnt) {
        const d = 1 - 0.5 * burnt * gauge * gauge;
        ink.col = [ink.col[0] * d, ink.col[1] * d * 0.98, ink.col[2] * d];
      }
      const hot = step > 1 ? floor(clamp(heat * 1.5 * gauge - 0.12) * 6 + 0.5) / 6 : 0;
      ink.add = hot ? [hot * 235, hot * (hot > 0.6 ? 150 : 70), hot * (hot > 0.85 ? 70 : 14)] : DARK;
    }
  };

  // Fire leaves the far side of the nozzle, which opens away from the eye. So it is drawn first, and the metal covers
  // all of it but what stands out past the rim.
  const [mx, my, rim] = [port.mouth[0] + dx, port.mouth[1] + dy, port.rim];
  const burning = { press, time, lean };
  if (feeds) lick(board, mx, my, rim, burning);
  else if (heat > 0.25)
    for (let j = 0; j < 7 * heat; j++) {
      const f = (time * 0.55 + j * 0.143) % 1;
      if (noise(j * 7.3, floor(time * 3)) > 0.35)
        board.dot(mx - 2 + sin(f * 5 + j) * 2.4 * f, my - rim + 2 - f * 15, [104 - f * 50, 96 - f * 46, 94 - f * 40]);
    }
  pilotLight(board, port.pilot![0] + dx, port.pilot![1] + dy, pilot, burning);
  layWeapon(board, art, at, look);

  // The needle trembles while it feeds, and shakes once it is in the red.
  const low = needle < 0.2 && feeds;
  const shake = feeds ? (noise(time * 21, 5) - 0.5) * (low ? 0.14 : 0.045) : 0;
  const turn = 2.36 + 4.71 * clamp(needle + shake, -0.02, 1.03) - port.roll;
  for (let r = 0; r <= 4; r += 0.5)
    board.dot(cx + cos(turn) * r, cy + sin(turn) * r, low ? [214, 40, 20] : [150, 30, 20]);
  board.dot(cx, cy, [48, 34, 26]);
  if (reload !== undefined) vapour(board, reload - OFF, port.seat![0] + dx, port.seat![1] + dy);
}

/** Licks curl out round the lip, longest on the side the jet leaves by, which is toward the sight. */
function lick(board: Board, mx: number, my: number, rim: number, { press, time }: Burning): void {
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
function pilotLight(board: Board, x: number, y: number, pilot: number, { time, press, lean }: Burning): void {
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

/** What escapes from the open seat at `x0`, `y0` as the old tank comes off, `t` seconds after, and the last drops. */
function vapour(board: Board, t: number, x0: number, y0: number): void {
  if (t < 0 || t > 0.72) return;
  const beat = floor(t * 25);
  for (let j = 0; j < 16; j++) {
    const u = (t / 0.72) * 1.5 - j * 0.035;
    if (u <= 0 || u >= 1 || noise(j * 5.1, beat * 0.9) <= u * 0.8) continue;
    const x = x0 - 9 * u + (noise(j * 3.7, 1) - 0.5) * (4 + 13 * u);
    board.dot(x, y0 - 17 * u + (noise(j * 7.9, 2) - 0.5) * 5, u < 0.4 ? [206, 212, 210] : [128, 134, 136]);
  }
  for (let j = 0; j < 4; j++) {
    const u = (t - 0.04 * (1 + j * 2.6)) / 0.28;
    if (u > 0 && u < 1) board.dot(x0 - 2 + j * 1.7, y0 - 1 + 12 * u * u, [242, 150, 44]);
  }
}

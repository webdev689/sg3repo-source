// Retain the third-person wristMap raster itself, down to the animated cross and
// two relief rings. The emitting pixel follows the cuff on the native actor.
import { rig } from './atlas.ts';
import { actor } from './body.ts';
import type { Config } from './look.ts';
import { draw, type Pen } from './pen.ts';
import { projector, wristPose, type WristClock } from './wristPose.ts';

const render = actor();
const facing = 1; // Three-quarter view keeps the wrist out from under the jaw.
let previous = '';
let cell: OffscreenCanvas;

function hologram(g: Pen, [x, y]: readonly [number, number], clock: WristClock) {
  const { light: k, press } = clock;
  if (!k) return;
  const [pixel, line] = draw(g);
  const c = '#55eadde1',
    gl = '#b5fff1',
    grid = '#33b2b596',
    dim = '#1a6c7c79',
    fg = '#f5bc58';
  const phase = Math.floor(clock.frame);
  const sign = x < 48 ? -1 : 1;
  const mx = Math.round(x + (48 + sign * Math.max(22, Math.abs(x - 48) + 12) - x) * k);
  const my = Math.max(13, Math.round(y - 15 * k));
  const w = Math.round(k * 13),
    h = Math.round(k * 8);
  for (let i = -w; i <= w; i++) line('#23d2cd16', x, y - 1, mx + i, my + h - 2);
  line(grid, x, y - 1, mx - w, my + h - 2);
  line(grid, x, y - 1, mx + w, my + h - 2);
  pixel('#123234', x - 1, y - 1, 3, 3);
  pixel(press > 0.7 ? fg : gl, x, y);
  const at = (i: number, j: number) => [mx + i, my + j + Math.round(sign * i * 0.12)] as const;
  for (let j = -h; j <= h; j++)
    for (let i = -w; i <= w; i++) {
      const color = Math.abs(j) === h || Math.abs(i) === w ? c : i % 5 === 0 || j % 4 === 0 ? grid : dim;
      pixel(color, ...at(i, j));
    }
  if (k < 0.93) return;
  for (const [u, v, r] of [
    [-6, -1, 3],
    [5, 1, 5],
  ] as const) {
    for (let j = 0; j < 28; j++)
      pixel(
        grid,
        ...at(
          Math.round(u + r * Math.cos((Math.PI * 2 * j) / 28)),
          Math.round(v + r * 0.64 * Math.sin((Math.PI * 2 * j) / 28)),
        ),
      );
  }
  const route = [
    [-9, 3],
    [-5, 0],
    [-1, 1],
    [4, -3],
    [8, -2],
  ] as const;
  for (let i = 1; i < route.length; i++) {
    const [u, v] = route[i - 1]!,
      [u1, v1] = route[i]!;
    line(c, ...at(u, v), ...at(u1, v1));
  }
  for (const [u, v] of route) pixel(gl, ...at(u, v));
  for (const [u, v] of [
    [-10, -4],
    [-3, 5],
    [1, -5],
    [3, 4],
    [10, 4],
    [8, 2],
  ] as const)
    pixel(c, ...at(u, v));
  const sweep = (((phase - 10) * 2) % 25) - 12;
  for (let j = -7; j <= 7; j++) pixel('#75ffea78', ...at(sweep, j));
  const radius = phase % 5 < 3 ? 2 : 1;
  for (let i = -radius; i <= radius; i++) {
    pixel(fg, ...at(8 + i, -2));
    pixel(fg, ...at(8, -2 + i));
  }
  pixel(gl, ...at(8, -2));
}

/** The player's full, animated 96×80 field-record cell. The foot pivot stays at (48,72). */
export function wristCell(look: Config, clock: WristClock): OffscreenCanvas {
  const key = JSON.stringify([look, clock]);
  if (key === previous) return cell;
  const pose = wristPose(rig.bones.idle[0]![facing]!, clock, facing);
  cell = render(look, 'idle', 0, facing, pose);
  hologram(cell.getContext('2d')!, projector(pose, facing), clock);
  previous = key;
  return cell;
}

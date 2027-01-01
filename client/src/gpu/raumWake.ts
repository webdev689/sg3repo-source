// The Kestrel and relief Keel share exhaust timing, with mounts in each hull’s local metres.
import { position, type Rect } from './raumData.ts';
import { basis, diff, dot, fade, kestrel, mix, plus, scaled, type Pose, type V, type View } from './raumPath.ts';

type Quad = (a: V, b: V, corner: V, last: V, region: Rect, mat: number, colour: V) => void;
type Glow = (point: V, radius: number, colour: V, ratio?: number) => void;
const warm: V = [1, 0.36, 0.065];
const blue: V = [0.18, 0.59, 0.96];
const white: V = [0.85, 0.95, 1];
const fractional = (value: number) => value - Math.floor(value);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A 29 m transfer uses the same two nozzles as the orbital carrier.
// Hull coordinates (aft, up, port) become flight coordinates (right, up, aft).
export const transferUnit = 1.72;
export const drive = (side: number, aft = 0): V => [
  side * 1.15 * transferUnit,
  0.04 * transferUnit,
  8.198 * transferUnit + aft,
];

// A camera-facing strip has shared edges, so a banking turn cannot open up cracks along its length.
function stream(cam: View, points: V[], start: number, end: number, colour: V, mat: number, draw: Quad) {
  let bottom: V = points[0]!,
    top: V = bottom;
  const n = points.length - 1;
  for (let i = 0; i <= n; i++) {
    const centre = points[i]!;
    const along = diff(points[Math.min(n, i + 1)]!, points[Math.max(0, i - 1)]!);
    const width = cross(along, diff(cam.eye, centre));
    const off = scaled(width, mix(start, end, i / n) / Math.max(0.0001, Math.hypot(...width)));
    const high = plus(centre, off),
      low = diff(centre, off);
    if (i) draw(bottom, low, high, top, [(i - 1) / n, -1, 1 / n, 2], mat, colour);
    bottom = low;
    top = high;
  }
}
export function wake(cam: View, craft: Pose, t: number, draw: Quad, glow: Glow, kind: 'kestrel' | 'keel', damage = 0) {
  const shuttle = kind === 'kestrel';
  const mount = (x: number, y: number, z: number) => position(craft, [x, y, z]);
  const heating = !shuttle || t < 21 ? 0 : fade(21, 22.65, t) * (1 - fade(25.25, 28.65, t));
  const thrust = fade(13.55, 14.25, t);
  const ignition = thrust * (1 - fade(14.25, 15.62, t));
  const [, , aft] = basis(craft[3], craft[4], craft[5]);
  const distance = Math.hypot(...diff(cam.eye, mount(0, 0, 0)));
  const direct = Math.max(0, dot(aft, diff(cam.eye, mount(0, 0, 0))) / distance);
  const wet = shuttle ? fade(26, 28.3, t) * (1 - fade(35, 40.45, t)) : 0;
  const load = wet * (0.33 + 0.67 * Math.min(1, Math.abs(craft[5]) * 1.9));
  // Use previous wing positions, independent of the current bank and the following camera.
  const past: Pose[] = [];
  if (load > 0) for (let j = 0; j <= 18; j++) past.push(kestrel(t - j * 0.023));
  if (heating) {
    const nose = mount(0, -0.92, -15.62);
    glow(nose, 9.1, scaled(warm, heating * 0.83));
    glow(nose, 3.5, scaled([1, 0.72, 0.27], heating * 1.2));
  }
  for (const side of [-1, 1]) {
    const nozzle = (z: number, aft = 0) => (shuttle ? mount(side * 6, 0, z + aft) : position(craft, drive(side, aft)));
    const jet = nozzle(13.81);
    const pulse =
      thrust *
      (side < 0 ? 1 - damage : 1) *
      (0.94 + 0.04 * Math.sin(23 * t + side) + 0.02 * Math.cos(37.1 * t)) *
      (1 - 0.41 * heating);
    const radius = shuttle ? 2.87 + 0.72 * direct + 0.74 * ignition : 1.28 + 0.34 * direct + 0.38 * ignition;
    const output = pulse * (0.52 + 0.67 * direct);
    glow(jet, radius * 2.52 + distance * 0.003, scaled([0.077, 0.31, 0.63], output));
    glow(jet, radius + distance * 0.003, scaled([0.73, 1.07, 1.32], output));
    glow(jet, 0.22 + distance * 0.00058, scaled([0.17, 0.46, 0.65], output), 20);
    const length = pulse * (13.8 + ignition * 8 + Math.sin(14 * t + side) * 0.56);
    if (pulse > 0) {
      const flame = [jet, nozzle(13.85, length * 0.25), nozzle(13.85, length)];
      stream(cam, flame, shuttle ? 2.24 : 1.02, shuttle ? 0.82 : 0.38, scaled(blue, 0.92 * pulse), 30, draw);
      stream(cam, flame, shuttle ? 1.17 : 0.54, shuttle ? 0.19 : 0.09, scaled(white, 0.93 * pulse), 30, draw);
      for (let j = 1; j <= 4; j++) {
        glow(
          nozzle(13.9, length * j * 0.18),
          shuttle ? 1.22 - 0.16 * j : 0.68 - 0.086 * j,
          scaled([0.47, 0.74, 1], pulse * (0.68 - j * 0.125)),
        );
      }
    }
    const pos = shuttle ? mount(side * 12.19, -1.54, 12.38) : mount(side * 1.98, 3.34, 12.87);
    const blink = Math.max(0, 1 - Math.abs(fractional(0.79 * t) - 0.13) * 31);
    glow(pos, shuttle ? 1.49 : 0.96, scaled(side < 0 ? [1, 0.08, 0.025] : [0.02, 0.89, 0.58], 1 + blink));
    if (blink > 0) glow(pos, shuttle ? 2.95 : 1.82, scaled(white, blink * 0.82));
    if (load > 0) {
      const path = past.map((pose, j) =>
        position(pose, [side * (12.13 + j * 0.078), -1.59 + 0.042 * j + 0.035 * j * Math.cos(t * 7 - j * 0.53), 12.45]),
      );
      stream(cam, path, 0.23, 2.24, scaled([0.68, 0.81, 0.92], load * 0.7), 31, draw);
      const sheet = past
        .slice(0, 6)
        .map((pose, j) => position(pose, [side * (10.25 + 0.34 * j), -0.75 + 0.11 * j, 8 + j * 0.944]));
      stream(cam, sheet, 2.2, 0.7, scaled(white, load * 0.34), 31, draw);
    }
    if (!heating) continue;
    // Bow shock spreads from the ceramic nose, the two inlets and both outer wing edges.
    const shock: V[] = [
      [0, -0.94, -15.78],
      [1.67 * side, -1.08, -14.84],
      [2.64 * side, -1.31, -11.9],
      [3.95 * side, -0.79, -6.2],
      [5.94 * side, -0.48, -3.67],
      [8.26 * side, -0.48, -0.3],
      [10.4 * side, -0.97, 4.15],
      [12.36 * side, -1.51, 8.71],
      [14.72 * side, -1.82, 20.4],
    ];
    const front = shock.map((point) => position(craft, point));
    stream(cam, front, 1.63, 1.03, scaled(warm, heating * 1.2), 32, draw);
    stream(cam, front, 0.34, 0.17, scaled([1, 0.72, 0.33], heating), 32, draw);
    for (const [x, y, z] of [
      [2.25, -1.41, -12.4],
      [6, -0.32, -3.39],
      [10.42, -1.31, 5.16],
      [12.16, -1.64, 9.02],
    ] as V[]) {
      glow(mount(x * side, y, z), 3.9, scaled(warm, heating * 0.81));
      const plume: V[] = [];
      for (let i = 0; i <= 12; i++) {
        const fraction = i / 12;
        plume.push(
          mount(
            side * (x + fraction * 5.1 + Math.sin(t * 9 - i) * fraction * 0.41),
            y - 0.8 * fraction + 0.35 * fraction * Math.sin(t * 6.1 - i * 0.83 + x),
            z + 53 * fraction,
          ),
        );
      }
      stream(cam, plume, 1.89, 3.65, scaled([1, 0.233, 0.04], heating * 0.71), 29, draw);
      stream(cam, plume, 0.62, 1.26, scaled([1, 0.53, 0.12], heating * 0.85), 29, draw);
    }
    // Short, independently timed streaks shed from points on the shield. No screen-space rain.
    for (let j = 0; j < 44; j++) {
      const phase = fractional(t * (1.2 + fractional(j * 1.467) * 1.31) + j * 0.618 + side * 0.17);
      const x = 1.42 + fractional(j * 5.1324) * 10.87;
      const y = -2.76 + 2.74 * fractional(j * 2.1378);
      const z = x * 2.06 - 16.2 + phase * 46;
      const centre = mount(side * (x + phase * (3 + (j % 6))), y + phase * 2.8 * Math.sin(j), z);
      const gain = heating * Math.sin(phase * Math.PI) * (0.48 + 0.45 * Math.cos(j * 1.09));
      stream(
        cam,
        [centre, plus(centre, scaled(aft, 1.1 + (j % 9) * 0.46))],
        0.043,
        0.008,
        scaled([1, 0.52, 0.17], gain),
        30,
        draw,
      );
    }
  }
}

// A testground shot in the wreck's axes. The room has already resolved the hit.
// Flight, light, shell sparks and cooling marks are purely visual.
import { ironView, shotsFor, type Pulse } from '../arms/kick.ts';
import { muzzle } from '../arms/pose.ts';
import { fieldMuzzle } from '../crew/fieldPlayer.ts';
import { basis, zoom } from '../render/geometry.ts';
import type { Camera, Point } from '../render/g.ts';
import type { Gun, Run } from '../run.ts';
import type { Edges } from './screen.ts';
import { edge, g, outsideView, prefs, run } from './frame.ts';
import { abs, clamp, cos, hypot, mix, sin } from './shared.ts';
import { weaponState } from './weapon.ts';

const fire: Record<Gun, string> = {
  Crimson: '#ff5848',
  Jovian: '#ffbd6a',
  Saturnian: '#61f8bd',
  Dorset: '#ffa452',
  Gatling: '#ffba62',
};
const hot = '#fffaea';
export function portRay(
  c: Camera,
  e: Edges,
  point: readonly number[],
  aim: boolean,
  gun: Gun,
  armory?: Run['armory'],
): Point {
  const view = ironView(aim, e.h, gun, armory);
  const x = 384 + e.x + view.scale * (point[0]! - 384) - e.w / 2;
  const y = e.h / 2 - view.y - view.scale * point[1]!;
  const { R, U, F, scale } = basis(c);
  const k = 2 / (e.h * zoom(e.w, e.h)[1] * scale);
  const at = (n: number) => 0.55 * (F[n]! + k * (x * R[n]! + y * U[n]!));
  return [c.x + at(0), c.y + at(1), c.z + at(2)];
}

// Both camera modes use sprites with their own authored muzzle flash.
function launch(a: Pulse, age: number, arrival: number) {
  const rifle = a.kind !== 'Gatling' && a.kind !== 'Dorset';
  const duration = a.beam ? 0.092 : arrival + 2 / 60;
  const col = fire[a.kind];
  if (age > 0.12 || run.gun !== a.kind || run.action !== 'fire') return;
  const src = outsideView
    ? fieldMuzzle(run, g.cam, prefs.steady)
    : portRay(g.cam, edge, muzzle(weaponState()), run.aim > 0.5, a.kind, run.armory);
  if (!prefs.steady && age < 0.083) {
    const power = (1 - age / 0.083) ** 2;
    g.light(...src, col, power * (rifle ? 1.23 : 0.95), rifle ? 6.6 : 5.5);
  }
  if (age >= duration || a.distance < 0.55) return;
  // Sample the leading edge of this 60 Hz exposure. At close range the
  // entire bolt can cross the room in less than one frame.
  const head = arrival === 0 ? 1 : clamp((age + 1 / 60) / arrival);
  const tail = clamp(head - (rifle ? 25 : 6) / a.distance);
  const at = (u: number): Point => [mix(src[0], a.x, u), mix(src[1], a.y, u), mix(src[2], a.z, u)];
  const tip = at(head);
  const base = at(tail);
  // A tapered ribbon keeps its hot middle legible all the way down the sight.
  const { R, U } = basis(g.cam);
  const start = g.project(...base),
    finish = g.project(...tip);
  const dx = finish.x - start.x,
    dy = finish.y - start.y;
  const len = hypot(dx, dy);
  if (len < 0.3) return;
  // Face the camera across the line, even for a horizontal tracer.
  const across = (axis: number) => (R[axis]! * dy + U[axis]! * dx) / len;
  const r: Point = [across(0), across(1), across(2)];
  const width = (rifle ? 0.0044 : 0.0027) * (run.aim > 0.5 ? 0.65 : 1);
  const edgeOf = (p: Point, w: number): Point => [p[0] + r[0] * w, p[1] + r[1] * w, p[2] + r[2] * w];
  const end = width * (1 + Math.min(6, head * a.distance) * 0.54);
  if (head > tail) {
    const band = (lo: number, hi: number, c: string) =>
      g.quad(edgeOf(base, lo * width), edgeOf(tip, lo * end), edgeOf(tip, hi * end), edgeOf(base, hi * width), c);
    band(-1.6, -0.45, col);
    band(-0.45, 0.45, hot);
    band(0.45, 1.6, col);
  }
  if (head < 1 && !prefs.steady) g.glow(...tip, Math.min(0.28, 0.05 + head * a.distance * 0.06), col, 0.84);
}

// Leave heat on a real contact surface, never in midair on a moving enemy.
// The room already supplies floor stains, so these are only for intact partitions.
function scorch(a: Pulse, age: number) {
  for (const w of run.walls ?? []) {
    if (w.broken >= 0 || a.y < 0 || a.y > w.high) continue;
    const dx = abs(a.x - w.x) - w.w / 2,
      dz = abs(a.z - w.z) - w.d / 2;
    if (dx > 0.01 || dz > 0.01 || Math.min(abs(dx), abs(dz)) > 0.015) continue;
    const alongX = abs(dx) < abs(dz);
    const radius = 0.162 - 0.033 * Math.floor(age / 0.75);
    const x = a.x + (alongX ? Math.sign(a.x - w.x) * 0.022 : 0);
    const z = a.z + (alongX ? 0 : Math.sign(a.z - w.z) * 0.022);
    // Two crossed strips soften the notch at each corner of the scorch.
    for (const f of [0.55, 1]) {
      const size = radius * f;
      g.box(x, a.y, z, alongX ? 0.008 : size, radius * (1.4 - f), alongX ? size : 0.008, '#150e12');
    }
    if (age < 0.4 && !prefs.steady) g.glow(x, a.y, z, radius * 2, fire[a.kind], 0.7 * (1 - age / 0.4));
    return;
  }
}

function contact(a: Pulse, age: number) {
  if (!a.impact || age < 0 || age >= 3) return;
  const col = fire[a.kind];
  if (age < 0.12) {
    const power = 1 - age / 0.12;
    g.glow(a.x, a.y, a.z, 0.32 + 0.63 * power, a.organic ? '#fa5851' : col, power * (prefs.steady ? 0.24 : 0.92));
  }
  if (a.organic) return;
  scorch(a, age);
  if (age >= 0.3 || prefs.steady) return;
  // Ten fragments spit out against the incoming direction and fall back.
  for (let j = 0; j < 10; j++) {
    const spin = a.seed + j * 2.4;
    const yaw = a.yaw + sin(spin) * 1.29;
    const v = 3 + 3 * cos(4 * spin);
    const h = 0.9 + 3.8 * sin(2 * spin);
    const at = (t: number): Point => [
      a.x - t * v * sin(yaw),
      Math.max(0.02, a.y + t * (h - 9.8 * t)),
      a.z + t * v * cos(yaw),
    ];
    g.rod(at(age), at(Math.max(0, age - 0.024)), (1 - age / 0.3) * 0.013, j % 3 ? col : hot, 3);
  }
}

export function discharges() {
  for (const a of shotsFor(run.fx)) {
    const age = run.t - a.start;
    if (age < 0) continue;
    const arrival = a.beam
      ? 0
      : Math.max(0, a.distance - 0.55) / (a.kind === 'Dorset' || a.kind === 'Gatling' ? 350 : 1500);
    if (age < 0.12) launch(a, age, arrival);
    if (hypot(a.x - run.p.x, a.z - run.p.z) < 42) contact(a, age - arrival);
  }
}

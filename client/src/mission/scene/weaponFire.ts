// The player's shot in the wreck's axes. The room has already resolved the hit.
// Flight, light, shell sparks and cooling marks are purely visual.
import { ironView, shotsFor, type Pulse } from '../arms/kick.ts';
import {
  arrivalOf,
  breadth,
  cuts,
  exposure,
  hot,
  impactSparks,
  lookOf,
  motes,
  pathAt,
  spreadOf,
  type Look,
} from '../arms/shotProjection.ts';
import { ignition, muzzle } from '../arms/pose.ts';
import { basis, zoom } from '../render/geometry.ts';
import type { Camera, Point } from '../render/g.ts';
import type { Gun, Run } from '../run.ts';
import type { Edges } from './screen.ts';
import { edge, g, prefs, run } from './frame.ts';
import { abs, hypot, mix } from './shared.ts';
import { weaponState } from './weapon.ts';

function portRay(c: Camera, e: Edges, point: readonly number[], aim: boolean, gun: Gun, armory?: Run['armory']): Point {
  const view = ironView(aim, e.h, gun, armory);
  const x = 384 + e.x + view.scale * (point[0]! - 384) - e.w / 2;
  const y = e.h / 2 - view.y - view.scale * point[1]!;
  const { R, U, F, scale } = basis(c);
  const k = 2 / (e.h * zoom(e.w, e.h)[1] * scale);
  const at = (n: number) => 0.55 * (F[n]! + k * (x * R[n]! + y * U[n]!));
  return [c.x + at(0), c.y + at(1), c.z + at(2)];
}

// The gun's own cels carry the muzzle flash. A shot leaves the barrel where it stood at ignition: the kick that
// follows lifts the gun off its path.
function launch(a: Pulse, look: Look, age: number, arrival: number) {
  if (run.gun !== a.kind) return;
  const aimed = run.aim > 0.5;
  const [x, y] = muzzle(ignition(weaponState()));
  const ports = look.barrels.map((barrel) => {
    const [dx, dy] = barrel[aimed ? 1 : 0];
    return portRay(g.cam, edge, [x + 4 * dx, y + 4 * dy], aimed, a.kind, run.armory);
  });
  const { R, U, scale } = basis(g.cam);
  // As thick on the screen whatever the sight magnifies.
  const fine = 1.75 / scale;
  const burn = 0.083 * Math.sqrt(look.punch);
  if (!prefs.steady && age < burn) {
    const power = (1 - age / burn) ** 2;
    g.light(...ports[0]!, look.color, power * (0.6 + 0.5 * look.punch), 6 * Math.sqrt(look.punch));
    const flicker = 0.85 + 0.3 * ((a.seed * 0.618) % 1);
    const size = (0.07 + 0.035 * look.punch) * flicker * fine * (aimed ? 0.75 : 1);
    for (const port of ports) g.glow(...port, size, look.color, (aimed ? 0.45 : 0.7) * power);
  }
  if (a.distance < 0.55) return;
  const { head, tail, level, root } = exposure(a, look, age, arrival);
  const pieces = level > 0 && head > tail ? cuts(a.distance, tail, head, look.pellets > 1 ? 5 : 8) : [];
  for (const src of ports)
    for (const [right, up] of spreadOf(a, look)) {
      const end = (n: 0 | 1 | 2) => [a.x, a.y, a.z][n]! + R[n] * right + U[n] * up;
      const at = (u: number): Point => [mix(src[0], end(0), u), mix(src[1], end(1), u), mix(src[2], end(2), u)];
      const wide = (u: number) => fine * breadth(look, u * a.distance);
      // Dimmest by the gun.
      for (let i = 0; i < pieces.length - 1; i++) {
        const [near, u] = pieces[i]!,
          [far, w] = pieces[i + 1]!;
        const shine = (seen: number) => level * mix(root, 1, (seen - tail) / (1 - tail));
        const line = (size: number, colour: string, power: number) =>
          g.streak(at(u), at(w), size * wide(u), size * wide(w), colour, power * shine(near), power * shine(far));
        // A wide halo of the shot's colour, and a core that burns through to white.
        line(2.6, look.color, 0.6);
        line(1, look.color, 1.8);
        line(0.6, hot, 1.2);
      }
      if (prefs.steady) continue;
      if (age < arrival) {
        const tip = pathAt(a.distance, head);
        g.glow(...at(tip), wide(tip) * 3.2, look.color, 0.9);
      }
      for (const [seen, fallen, size, light] of motes(a, look, age, arrival)) {
        const u = pathAt(a.distance, seen);
        const [mx, my, mz] = at(u);
        g.glow(mx, my - fallen, mz, wide(u) * size, look.color, 1.6 * light);
      }
    }
}

// Leave heat on a real contact surface, never in midair on a moving enemy.
// The room already supplies floor stains, so these are only for intact partitions.
function scorch(a: Pulse, look: Look, age: number) {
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
    if (age < 0.4 && !prefs.steady) g.glow(x, a.y, z, radius * 2, look.color, 0.7 * (1 - age / 0.4));
    return;
  }
}

function contact(a: Pulse, look: Look, age: number) {
  if (!a.impact || age < 0 || age >= 3) return;
  if (age < 0.12) {
    const power = 1 - age / 0.12,
      strength = power * (prefs.steady ? 0.24 : 0.92),
      col = a.organic ? '#fa5851' : look.color;
    g.glow(a.x, a.y, a.z, (0.32 + 0.63 * power) * Math.sqrt(look.punch), col, strength);
    if (look.pellets > 1 && !a.organic) {
      const { R, U } = basis(g.cam);
      const at = (n: 0 | 1 | 2, [right, up]: readonly [number, number]) => R[n] * right + U[n] * up;
      for (const p of spreadOf(a, look)) g.glow(a.x + at(0, p), a.y + at(1, p), a.z + at(2, p), 0.24, col, strength);
    }
  }
  if (a.organic) return;
  scorch(a, look, age);
  if (!prefs.steady) impactSparks(a, look, age, spark);
}

function spark(from: Point, to: Point, radius: number, color: string) {
  g.rod(from, to, radius, color, 3);
}

export function discharges() {
  for (const a of shotsFor(run.fx)) {
    const age = run.t - a.born;
    if (age < 0) continue;
    const look = lookOf(a.kind, run.armory);
    const arrival = arrivalOf(a);
    if (age < arrival + look.linger + 0.12) launch(a, look, age, arrival);
    if (hypot(a.x - run.p.x, a.z - run.p.z) < 42) contact(a, look, age - arrival);
  }
}

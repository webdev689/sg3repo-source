// The player's shot in the wreck's axes. The room has already resolved the hit.
// Light, shell sparks and cooling marks are purely visual, and nothing shows on the way.
import { ironView, shotsFor, type Pulse } from '../arms/kick.ts';
import { arrivalOf, impactSparks, lookOf, spreadOf, type Look } from '../arms/shotProjection.ts';
import { LENS } from '../arms/ordnanceArt.ts';
import { ordnancePort } from '../arms/ordnanceHeld.ts';
import { ignition, muzzle, pose } from '../arms/pose.ts';
import type { Nozzle } from '../ordnance/stream.ts';
import { basis, zoom } from '../render/geometry.ts';
import type { Camera, Point } from '../render/g.ts';
import type { Gun, Run } from '../run.ts';
import type { Edges } from './screen.ts';
import { edge, g, prefs, run } from './frame.ts';
import { abs, hypot, min } from './shared.ts';
import { fragCloud } from './smoke.ts';
import { weaponState } from './weapon.ts';

/** Fuel that leaves nearer the eye than this leaves a nozzle with a wall before it: the rules hold it further off. */
const PRESSED = 0.45;

/** The way from the eye through a point of the arms' view, as long as the step it takes ahead is one metre. */
function portWay(c: Camera, e: Edges, point: readonly number[], aim: boolean, gun: Gun, armory?: Run['armory']): Point {
  const view = ironView(aim, e.h, gun, armory);
  const x = 384 + e.x + view.scale * (point[0]! - 384) - e.w / 2;
  const y = e.h / 2 - view.y - view.scale * point[1]!;
  const { R, U, F, scale } = basis(c);
  const k = 2 / (e.h * zoom(e.w, e.h)[1] * scale);
  const at = (n: number) => F[n]! + k * (x * R[n]! + y * U[n]!);
  return [at(0), at(1), at(2)];
}

/** The Flamethrower's nozzle in the world, while it burns. The gun is drawn through its own lens, `LENS` of its cel's
 *  pixels long. The same rim, as wide and as far off the middle, stands nearer in the world's wider lens: there the
 *  fire begins, on the barrel's lines and at its width. */
export function nozzle(): Nozzle | undefined {
  const press = run.heavy?.press ?? 0;
  if (run.gun !== 'Flamethrower' || run.action === 'reload' || press <= 0.05) return;
  const state = weaponState();
  const aimed = run.aim > 0.5;
  const port = ordnancePort(run.gun, aimed);
  if (!port || !pose(state)) return;
  const { cam } = g;
  const { F, scale } = basis(cam);
  const [x, y, z] = portWay(cam, edge, muzzle(state), aimed, run.gun);
  const long = hypot(x, y, z);
  const focus = (edge.h * zoom(edge.w, edge.h)[1] * scale) / (8 * ironView(aimed, edge.h, run.gun).scale);
  let far = ((port.deep * focus) / LENS) * long;
  // Pressed against a wall, the rules let the fuel go on this side of it.
  const seat = run.company?.seat ?? 0;
  const [gx, gy, gz, vx, vy, vz, born] = run.fire?.globs.findLast((glob) => !glob[10] && glob[11] === seat) ?? [];
  if (born !== undefined && run.t - born < 0.06) {
    const back = run.t - born;
    const start = hypot(gx! - vx! * back - run.p.x, gy! - vy! * back - run.p.y, gz! - vz! * back - run.p.z);
    if (start < PRESSED) far = min(far, start);
  }
  const share = far / long;
  return { at: [cam.x + x * share, cam.y + y * share, cam.z + z * share], way: F, press };
}

// The gun's own cels carry the muzzle flash. Its light stays where the barrel stood at ignition: the kick that
// follows lifts the gun off it.
function ignite(a: Pulse, look: Look, age: number) {
  const burn = 0.083 * Math.sqrt(look.punch);
  if (prefs.steady || run.gun !== a.kind || age >= burn) return;
  const aimed = run.aim > 0.5;
  const [x, y] = muzzle(ignition(weaponState()));
  const ports = look.barrels.map((barrel) => {
    const [dx, dy] = barrel[aimed ? 1 : 0];
    const way = portWay(g.cam, edge, [x + 4 * dx, y + 4 * dy], aimed, a.kind, run.armory);
    return [g.cam.x + 0.55 * way[0], g.cam.y + 0.55 * way[1], g.cam.z + 0.55 * way[2]] as const;
  });
  const power = (1 - age / burn) ** 2;
  g.light(...ports[0]!, look.color, power * (0.6 + 0.5 * look.punch), 6 * Math.sqrt(look.punch), 'player');
  const flicker = 0.85 + 0.3 * ((a.seed * 0.618) % 1);
  // As large on the screen whatever the sight magnifies.
  const size = ((0.07 + 0.035 * look.punch) * flicker * (aimed ? 1.3125 : 1.75)) / basis(g.cam).scale;
  for (const port of ports) g.glow(...port, size, look.color, (aimed ? 0.45 : 0.7) * power);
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
  // A hard impact can light its own face once the muzzle has dimmed. Leave free rays dark.
  if (!prefs.steady && age < 0.096)
    g.light(a.x, a.y, a.z, look.color, 0.39 * look.punch * (1 - age / 0.096) ** 2, 1.46, 'muzzle');
  scorch(a, look, age);
  if (!prefs.steady && age < 0.3) {
    // Exchange one of the ten spark trails for a fleck of displaced dust. Its silhouette
    // comes from the Frag's existing cold ash cache. Avoid a sheet against the player's eye.
    const dx = g.cam.x - a.x,
      dz = g.cam.z - a.z;
    const d2 = dx * dx + dz * dz + (g.cam.y - a.y) ** 2;
    const smoke = d2 > 1.44 && d2 < 625 && typeof OffscreenCanvas !== 'undefined';
    if (smoke) {
      const u = age / 0.3;
      const size = Math.sqrt(look.punch) * (0.12 + 0.55 * u) * (1 - u * u);
      const wind = g.cam.atmosphere?.weather?.wave;
      const drift = 0.19 * u * u;
      const gap = 0.075 / Math.sqrt(d2);
      g.sprite(
        fragCloud(0, 0, 0.52),
        a.x + dx * gap + drift * (wind?.[0] ?? 0),
        a.y + (g.cam.y - a.y) * gap + 0.23 * u,
        a.z + dz * gap + drift * (wind?.[1] ?? 0),
        size,
        size * 0.79,
      );
    }
    impactSparks(a, look, age, spark, smoke ? 9 : 10);
  }
}

function spark(from: Point, to: Point, radius: number, color: string) {
  g.rod(from, to, radius, color, 3);
}

export function discharges() {
  for (const a of shotsFor(run.fx)) {
    const age = run.t - a.born;
    if (age < 0) continue;
    const look = lookOf(a.kind, run.armory);
    ignite(a, look, age);
    if (hypot(a.x - run.p.x, a.z - run.p.z) < 42) contact(a, look, age - arrivalOf(a));
  }
}

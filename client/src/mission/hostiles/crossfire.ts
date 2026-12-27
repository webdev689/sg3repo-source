// Shots can come from outside the view, or outlive their shooter. Draw both armies' fire from the same snapshots
// that resolved the hits. No extrapolating through a wall, and no impact at the end of a shot that ran clear.
import { lerpPoint } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { ahead, along, clearance, delta, eye, normal, ribbon } from '../scene/ribbon.ts';
import { clamp, cos, hypot, sin } from '../scene/shared.ts';
import { tracers } from './soldier.ts';
import { rifleTravel } from './soldierIssue.ts';

type Rifle = NonNullable<Host['rifle']>;

/** Three neighbouring strips, so the narrow hot centre is visible even when looking up the barrel. */
function streak(g: G, a: Point, b: Point, ink: string, weight: number, steady: boolean) {
  const shown = ahead(g, a, b);
  if (!shown) return;
  const [start, end] = shown;
  const n = normal(g, start, end),
    camera = eye(g);
  const width = (p: Point) => clamp(hypot(...delta(p, camera)) * 0.0021, 0.002, 0.103) * weight;
  const tail = width(start) * 0.48,
    head = width(end);
  const strip = (lo: number, hi: number, color: string) =>
    g.quad(
      along(start, n, tail * lo),
      along(start, n, tail * hi),
      along(end, n, head * hi),
      along(end, n, head * lo),
      color,
    );
  strip(-1, -0.33, ink);
  strip(-0.33, 0.33, '#fff7dd');
  strip(0.33, 1, ink);
  const range = hypot(...delta(b, camera));
  if (!steady && range > 1.2 && clearance(g, b) > 0)
    g.glow(...b, clamp(range * 0.009, 0.055, 0.41) * weight, ink, 1.12);
}

/** Splinters spring back towards the shooter from a hard surface. An armour hit sheds fewer, shorter flecks. */
function contact(g: G, end: Point, ray: Point, age: number, seed: number, ink: string, hard: boolean, steady: boolean) {
  const life = hard ? 0.096 : 0.072;
  if (age < 0 || age >= life || clearance(g, end) < 0.5) return;
  const distance = hypot(...delta(end, eye(g)));
  if (distance > 110) return;
  const power = 1 - age / life;
  const at = along(end, ray, -0.052);
  const radius = clamp(distance * 0.015, 0.12, 0.6) * (hard ? 1 : 0.75);
  g.glow(...at, radius * (1.2 - power * 0.4), ink, power * (steady ? 0.45 : 1.65));
  if (steady || distance > 68) return;
  const width = clamp(distance * 0.00095, 0.004, 0.042) * power;
  const amount = hard ? 5 : 3;
  for (let i = 0; i < amount; i++) {
    const turn = seed + i * 2.4;
    const speed = (hard ? 4.5 : 2.4) + sin(turn * 3.7);
    const velocity: Point = [
      speed * (cos(turn) - ray[0] * 0.9),
      speed * (0.62 + 0.65 * sin(turn * 1.4) - ray[1]),
      speed * (sin(turn) - ray[2] * 0.9),
    ];
    const position = (t: number): Point => {
      const [x, y, z] = along(at, velocity, t);
      return [x, y - 4.9 * t * t, z];
    };
    const p = position(age * 0.76),
      q = position(age + 0.012 * power);
    ribbon(g, p, q, normal(g, p, q), -width, width, i === 0 ? '#fff7dd' : ink);
  }
}

function round(g: G, gun: Rifle, t: number, id: number, steady: boolean) {
  const { launch, tracer, fired, faction, impact } = gun;
  if (!launch || fired === null) return;
  const age = t - fired;
  if (age < 0 || age >= 0.25) return;
  const path = delta(tracer, launch),
    length = hypot(...path);
  if (length < 0.02) return;
  const travel = rifleTravel(length);
  const weight = gun.class === 'heavy' ? 1.28 : gun.class === 'scout' ? 1.14 : 1;
  const ink = tracers[faction];
  const tail = clamp((age - 0.052) / travel),
    tip = clamp(age / travel);
  if (tip > tail) streak(g, lerpPoint(launch, tracer, tail), lerpPoint(launch, tracer, tip), ink, weight, steady);
  if (impact && age >= travel) {
    const ray: Point = [path[0] / length, path[1] / length, path[2] / length];
    contact(g, tracer, ray, age - travel, id * 2.41 + fired * 7, ink, impact === 'surface', steady);
  }
}

export function drawCrossfire(
  g: G,
  { t, host, conquest, front }: Pick<Run, 't' | 'host' | 'conquest' | 'front'>,
  steady: boolean,
) {
  const line = conquest ?? front;
  if (!line) return;
  for (const army of [host, line.friends]) {
    for (const { rifle, id } of army) if (rifle?.launch) round(g, rifle, t, id, steady);
  }
}

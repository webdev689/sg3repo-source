// The first contact uses the same hostile IDs on both sides of the grilles.
// The renderer supplies sheet metal, shadows and poses, never a second enemy.
import { bearing, latticePose } from '../hostiles/assaultPose.ts';
import { facing } from '../field/fronts.ts';
import type { G, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { brass } from '../wreck/insignia.ts';
import { black, cold, copper, dark, edge, iron, steel, wire } from '../wreck/kit.ts';
import { skin } from '../wreck/skins.ts';
import { markFloor, stamp } from '../wreck/stamps.ts';
import { latticeMotion } from './latticeMotion.ts';
import { jamb, shutter } from './scareDoor.ts';
import { spall } from './scareEffects.ts';
import { clamp, cos, ease, pi, sin } from './shared.ts';

const ducts = [
  [-1, -12, 2.8],
  [1, -14, 4.2],
] as const;
const lip = 2.84,
  mid = 1.72,
  half = 0.68;

/** Service trunks are part of the hull. Their open throats have depth even
 * when inspected from the side, with a route behind the inner baffle. */
function housing(g: G, s: number, z: number) {
  g.box(s * 3.76, mid, z, 0.32, 1.65, 2.32, '#070912');
  for (const sign of [-1, 1]) {
    g.box(s * 3.46, mid, z + sign * 1.03, 1.08, 1.6, 0.23, iron);
    g.box(s * lip, mid, z + sign * 1.02, 0.18, 1.65, 0.18, black);
    g.box(s * (lip - 0.056), mid, z + sign * 1.02, 0.154, 1.42, 0.08, brass);
    for (const y of [1.12, 1.41, 2.1, 2.32]) g.box(s * (lip - 0.148), y, z + sign * 1.02, 0.043, 0.06, 0.13, steel);
    g.box(s * 3.47, mid + sign * 0.79, z, 1.07, 0.2, 2.32, black);
    g.box(s * 2.88, mid + sign * 0.79, z, 0.18, 0.175, 2.32, edge);
    g.box(s * 3.46, mid + sign * 1.23, z, 1.06, 0.72, 2.28, dark);
    const y = mid + sign * 1.23;
    g.tile(
      skin('wall', 3),
      [s * 2.91, y + 0.35, z + 0.99],
      [s * 2.91, y + 0.35, z - 0.99],
      [s * 2.91, y - 0.35, z - 0.99],
      [s * 2.91, y - 0.35, z + 0.99],
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = z - 0.73 + i * 0.28;
    g.box(s * 3.48, mid, a, 0.08, 1.51, 0.077, '#28141b');
    g.box(s * 3.4, mid + 0.44, a, 0.09, 0.026, 0.039, '#82362b');
  }
  // The front cheek, lamp and caution strip face the player's approach.
  const front = z + 1.167;
  g.box(s * 3.43, 1.71, z + 1.08, 1.05, 3.42, 0.155, dark);
  g.tile(
    skin('seam', 4),
    [s * 2.95, 3.31, front],
    [s * 3.85, 3.31, front],
    [s * 3.85, 0.22, front],
    [s * 2.95, 0.22, front],
  );
  g.tile(
    stamp(11),
    [s * 2.95, 2.28, front + 0.01],
    [s * 3.85, 2.28, front + 0.01],
    [s * 3.85, 2.15, front + 0.01],
    [s * 2.95, 2.15, front + 0.01],
  );
  g.box(s * 3.23, 2.54, front + 0.03, 0.66, 0.19, 0.16, black);
  g.box(s * 3.24, 2.53, front + 0.12, 0.51, 0.064, 0.05, cold);
  wire(
    g,
    [
      [s * 3.14, 2.64, front],
      [s * 3, 3.12, front + 0.12],
      [s * 3.12, 3.85, front - 0.21],
      [s * 3.39, 4.66, front - 0.24],
    ],
    0.048,
    black,
  );
  markFloor(g, 0, 2.67 * s, z, 1.83, 2.31, s * 0.31);
}

/** Rotate around the top hinge while a scout pulls in. During the outbreak
 * the hinge shears, the frame pitches out, strikes the floor and skips. */
function cover(g: G, s: number, z: number, dt: number, entry: number, steady: boolean) {
  let x = lip,
    y = mid,
    angle = 0;
  if (dt < 0) {
    const rattle = steady ? 0 : 0.08 * ease((dt + 1.05) * 2.1) * (1 + sin(dt * 43));
    angle = -s * (entry * 1.17 + rattle);
    x += s * half * sin(angle);
    y += half * (1 - cos(angle));
  } else {
    const fall = clamp(dt / 0.62),
      bounce = sin(pi * clamp((dt - 0.62) / 0.23));
    const turn = ease(dt / 0.56);
    angle = s * ((pi / 2) * turn + (steady ? 0 : 0.11 * bounce));
    x -= (steady ? 0.64 : 1.19 + 0.14 * s) * (1 - (1 - clamp(dt / 0.92)) ** 2);
    y = 0.069 + (mid - 0.069) * (1 - fall * fall) + 0.77 * fall * (1 - fall) + (steady ? 0 : 0.14 * bounce);
    z += 0.44 * ease(dt / 0.98);
  }
  // A bent hinge yaws the cover on its last skid. The opposite grille
  // catches on a different corner. Leave both and their shadows on deck.
  const yaw = dt > 0 ? (s < 0 ? 0.21 : -0.12) * ease(dt / 0.79) : 0;
  const point = (v: number, u: number): Point => [
    s * x - v * sin(angle) * cos(yaw) + u * sin(yaw),
    y + v * cos(angle),
    z + u * cos(yaw) + v * sin(angle) * sin(yaw),
  ];
  if (dt > 0.31) markFloor(g, 0, s * x, z, 1.66 * ease((dt - 0.31) / 0.31), 2.27, yaw, 0.015);
  for (const sign of [-1, 1]) {
    g.box(...point(0, sign * 0.86), 0.087, half * 2, 0.086, iron, yaw, 0, angle);
    g.box(...point(sign * 0.64, 0), 0.085, 0.083, 1.8, steel, yaw, 0, angle);
  }
  for (let i = -3; i <= 3; i++) {
    const q = i * 0.157;
    g.box(...point(q, 0), 0.058, 0.081, 1.69, i % 2 ? edge : iron, yaw, 0, angle + s * 0.28);
  }
  g.box(...point(0, 0.14), 0.091, 1.36, 0.058, brass, yaw, 0, angle);
}

function exhaust(g: G, s: number, z: number, dt: number, entry: number, steady: boolean) {
  cover(g, s, z, dt, entry, steady);
  const stress = dt < 0 ? ease((dt + 1.14) / 0.8) : 1 - ease(dt / 0.74);
  g.glow(s * 3.24, 2.52, z + 1.34, 0.81, cold, 0.38);
  if (stress > 0) {
    g.glow(s * 2.65, 1.72, z, 0.88 + stress, '#ff653a', 0.38 * stress);
    if (!steady) g.light(s * 2.14, 1.83, z + 0.42, dt < -0.26 ? '#ec833b' : '#ff673a', 0.87 * stress, 3.42);
  }
  if (dt < 0) return;
  spall(g, dt, 2.71 * s, 2.18, z + 0.18, -s, 0, 22, steady);
  spall(g, dt - 0.62, 1.83 * s, 0.12, z + 0.41, -s, 0, 8, steady);
  // Two snapped louvers remain behind, bent out at the free ends.
  for (const k of [-1, 1]) {
    g.rod([s * 2.92, mid + k * 0.52, z + k * 0.93], [s * 2.64, mid + k * 0.41, z + k * 0.53], 0.041, edge, 4);
    g.rod([s * 2.64, mid + k * 0.41, z + k * 0.53], [s * 2.48, mid + k * 0.4, z + k * 0.41], 0.027, copper, 4);
  }
}

type Passage = Pick<Run, 'age' | 'step' | 'host' | 'contactClosed'>;
export function contactScene(g: G, run: Passage, steady: boolean) {
  if (g.cam.z < -48) return;
  // The descent rail passes the threshold in the opposite direction.
  // The intact shutter is behind the eye by the time the commander wakes.
  const descent = run.step === 'descent';
  const t =
    run.step === 'breach'
      ? run.age
      : run.contactClosed || ['search', 'wake', 'eyes', 'radio', 'history', 'create', 'descent'].includes(run.step)
        ? 0
        : 15;
  g.cache('dr-contact', () => {
    jamb(g);
    for (const [s, z] of ducts) housing(g, s, z);
  });
  for (const [s, z, at] of ducts) {
    const scout = run.host.find((e) => e.contact === 'scout' && e.x * s > 1.9);
    const lift = scout?.lift ?? 0;
    exhaust(g, s, z, t - at, ease((lift - 0.32) / 0.72) * (1 - ease((lift - 1.29) / 0.16)), steady);
  }
  shutter(g, t, steady, descent);
}

/** Only the existing rear rank is visible during the physical tear.
 * Combat remains blocked by the buckling steel until the seal is clear. */
export function contactVisible(e: Pick<Host, 'contact' | 't'>) {
  return e.t >= 0 || (e.contact === 'rush' && e.t >= -0.42);
}

/** Keep the normal wounds and lethal clips, including hits in midair. Each
 * rush uses its own weight curve and walk phase from the simulation. */
export function entryPose(e: Host, yaw: number, run?: Pick<Run, 'p' | 'fx'>) {
  const hit = e.hp > 0 && e.hurt > 0;
  let act = hit ? 'hit' : e.status,
    age = hit ? 0.16 - e.hurt : e.age,
    dir = 0;
  let x = e.x;
  if (e.hp > 0 && e.climb) {
    // It scrambles up whatever it has hold of, hit or not.
    [act, age, dir] = ['walk', e.t * 1.5, facing(sin(e.climb.yaw), -cos(e.climb.yaw), yaw)];
  } else if (e.hp > 0 && e.assault) {
    // A non-staggering hit cannot conceal an irreversible attack.
    const pose = latticePose(e.assault);
    const heading = bearing(e.assault, e.assault.move === 'rake' ? e.assault.path : e.assault.target);
    return { act: pose.act, age: pose.age, dir: pose.act === 'walk' ? facing(sin(heading), cos(heading), yaw) : 0, x };
  } else if (e.hp > 0 && !hit) {
    if (e.contact === 'scout') {
      const across = clamp((Math.abs(x) - 0.54) / 0.69),
        side = Math.sign(x);
      act = 'walk';
      // Run out, turn across the aisle, climb, then pass behind the grille.
      dir = across * side * 2.77 + (yaw * 4) / pi;
      age = e.t * 1.23;
      x += side * ease(((e.lift ?? 0) - 0.84) / 0.61) * 0.38;
    } else if (e.contact === 'vent') {
      act = 'walk';
      age = e.t * 1.5;
      dir = -Math.sign(x) + (yaw * 4) / pi;
    } else if (e.contact === 'rush' && act !== 'attack') {
      const weight = e.stumble ?? 0;
      if (e.t < 0) {
        act = 'idle';
        age = 0.42 + e.t + e.id * 0.21;
      } else if (weight > 0.18) {
        // The recovery cels carry the outstretched hands and buckled knees.
        // Only the follow-through plays. A real attack owns its entire windup.
        act = 'attack';
        age = 0.84 - 0.35 * weight;
      } else {
        act = 'walk';
        age = e.t * 1.49 + e.id * 0.182;
      }
    }
    if (act === 'walk' && run && e.contact !== 'scout' && e.contact !== 'vent') {
      const path = latticeMotion(run.fx, e.id);
      // A brief collision pause or repeated snapshot must not restart a step.
      // Only walk has eight views. Keep the authored clock through each turn.
      const idle = path ? path.t - path.moved - 0.12 : -1;
      if (idle >= 0) {
        act = 'idle';
        age = Math.min(idle, e.age);
      } else {
        dir = path && (path.dx || path.dz) ? facing(path.dx, path.dz, yaw) : facing(run.p.x - e.x, run.p.z - e.z, yaw);
      }
    }
  }
  return { act, age, dir, x };
}

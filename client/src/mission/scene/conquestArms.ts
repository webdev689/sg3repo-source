// Extra equipment belongs to the soldier or vehicle which the room assigned it. None of the
// equipment below creates a second body, and tracers end at the room's actual point of fire.
import { sideInk } from '../../platform/postMark.ts';
import type { FieldAsset } from '../../rules/operation.ts';
import { burst } from '../field/conflict.ts';
import { cl, cos, hypot, lerpPoint, max, min, sin, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { airframe, breechOf } from '../field/strike.ts';
import { coal, frame, rust, shining, siteKit, steel, trim, yellow } from '../operations/siteKit.ts';
import { placed } from '../ordnance/jet.ts';
import { heading } from '../ordnance/kit.ts';
import type { Colour, G, Point } from '../render/g.ts';
import { bank, compose, move, tilt, turn } from '../field/pantherRig.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { tracer } from '../vehicles/rounds.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { column, fragments, pressure, type BattleView } from './conquestEffects.ts';
import { perimeter } from './conquestFire.ts';
import { sparks } from './repairSparks.ts';
import { ahead, normal, ribbon } from './ribbon.ts';

type Bed = Pick<VehicleState, 'id' | 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll' | 'roam' | 'arms'>;

const colour = (a: FieldAsset) => shining(parseInt(sideInk[a.side].slice(1), 16));

function cover(g: G, a: FieldAsset) {
  const { kind, id, x, y, z, yaw, hp, side } = a;
  const broken = hp < 0.48;
  const draw = () => {
    const { box, bar, stripe } = siteKit(g, x, y, z, yaw, id);
    if (kind === 'barrier') {
      // Stagger the courses. Folded ends and the retaining plates silhouette the usable height.
      box(0, 0.09, 0, 2.98, 0.32, 0.84, coal);
      for (const s of [-1, 1]) {
        box(s * 1.42, 0.41, 0, 0.11, 0.95, 0.88, steel);
        box(s * 1.42, 0.79, 0, 0.12, 0.1, 0.9, colour(a));
      }
      for (let row = 0; row < 3; row++) {
        const n = row % 2 ? 4 : 3;
        for (let j = 0; j < n; j++) {
          if (row === 2 && broken && j === 1) continue;
          const u = ((j - (n - 1) * 0.5) * 2.77) / n;
          const v = 0.33 + row * 0.258;
          box(u, v, 0, 2.72 / n, 0.27, 0.76, (row + j) % 2 ? '#706451' : '#82785e', 0.055 * sin(j * 4 + row));
          bar([u - 0.24, v + 0.1, -0.38], [u + 0.24, v + 0.1, -0.38], 0.018, '#aca086');
        }
      }
    } else {
      // The bridge is impassable to vehicles. Its fallen beams lie across the road.
      box(0, 0.47, 0, 4.93, 0.64, 1.51, frame, 0, 0.09, -0.12);
      for (const s of [-1, 1]) {
        box(0, 0.55, s * 0.73, 5.03, 0.32, 0.15, rust, 0, 0, -0.12);
        box(s * 1.8, 0.69, 0, 0.33, 1.79, 0.58, steel, 0, s * 0.35, -0.14);
        bar([s * 0.3, 0.84, 0], [s * 1.45, 1.35, 0.07], 0.11, trim);
      }
      box(0, 1.25, -0.91, 2.97, 0.39, 0.12, coal);
      stripe(0, 1.14, -0.98, 2.88);
      stripe(0, 1.14, -0.84, 2.88);
    }
  };
  g.cache(`works/${kind}/${id}`, draw, [x, y, z, yaw, side, broken].join(), 'visible');
}

/** A load leans with the vehicle that carries it. */
function cargo(g: G, a: FieldAsset, { x, y, z, yaw, pitch, roll }: Bed, t: number, steady: boolean) {
  const { action, kind } = a;
  const axes = compose(turn(yaw), compose(tilt(pitch), bank(roll)));
  const p = (...at: Point) => move(axes, at, [x, y, z]);
  const box = (u: number, v: number, w: number, wide: number, high: number, deep: number, ink: Colour) =>
    g.box(...p(u, v, w), wide, high, deep, ink, -yaw, pitch, roll);
  const bar = (from: Point, to: Point, r: number, ink: Colour) => g.rod(p(...from), p(...to), r, ink, 4);
  const sign = colour(a);
  if (kind === 'convoy') {
    for (const s of [-1, 1]) {
      box(s * 0.49, 1.58, 1.89, 0.89, 0.81, 0.92, steel);
      box(s * 0.49, 1.98, 1.89, 0.93, 0.13, 0.96, coal);
      for (const b of [-1, 1]) box(s * 0.49 + b * 0.26, 1.65, 1.89, 0.069, 0.86, 0.98, yellow);
      box(s * 0.49, 1.7, 2.362, 0.28, 0.1, 0.03, sign);
    }
  } else {
    for (const s of [-1, 1]) {
      bar([s * 1.09, 1.31, 2.18], [s * 1.09, 2.33, 1.91], 0.057, frame);
      bar([s * 1.09, 2.33, 1.91], [s * 1.09, 2.33, 0.94], 0.057, frame);
      box(s * 1.09, 1.58, 1.63, 0.12, 0.41, 1.31, steel);
      box(s * 1.09, 1.7, 1.64, 0.15, 0.085, 1.12, sign);
    }
    bar([-1.09, 2.33, 1.91], [1.09, 2.33, 1.91], 0.067, steel);
  }
  if (action === 4) g.glow(...p(0, 2.23, 2.13), 1.23, sideInk[a.side], steady ? 0.55 : 0.8 + 0.24 * sin(t * 5));
}

/** A Fletcher in direct support. The two gun lines match its own pods. A pair of raised
 * rails shows the full run before the first impact, even if the aircraft is off screen. */
function gunship(g: G, a: FieldAsset, t: number, steady: boolean, see: BattleView, floor: Floor) {
  const { x, y, z, yaw, tx, tz, side, action, hp } = a;
  const at: V = [x, y, z];
  const s = sin(yaw),
    c = cos(yaw);
  const flying = action !== 3;
  const p = placed({
    at,
    axes: heading([s, flying ? 0 : -0.35, -c], steady ? 0 : flying ? 0.09 * sin(t * 0.8) : 1.13),
  });
  const ink = sideInk[side];
  if (see(at, 24, 540)) {
    airframe(g, p);
    for (const sign of [-1, 1]) {
      g.glow(...p(sign * 2.51, 0.16, -6.5), 2.65, ink, steady ? 0.5 : 1.32);
      if (!steady) g.rod(p(sign * 2.51, 0.16, -6.5), p(sign * 2.51, 0.16, -10.8), 0.097, colour(a), 4);
    }
    if (hp < 0.5 || !flying)
      for (let j = 0; j < 5; j++) g.sprite(wisp(4), ...p(2.51, j * 0.31, -7 - j * 2), 2 + j * 0.76, 1.6 + j * 0.46);
  }
  if (action === 1 && see([tx, a.ty, tz], 23, 370)) {
    const lane = (along: number, across: number): Point => {
      const px = tx + s * along + c * across,
        pz = tz - c * along + s * across;
      return [px, floor(px, pz) + 0.21, pz];
    };
    for (let j = -15; j <= 15; j += 3)
      for (const sign of [-1, 1]) {
        const tip = lane(j + 1, sign * 4);
        g.rod(lane(j - 1, sign * 4), tip, 0.085, colour(a), 3);
        g.rod(tip, lane(j - 0.2, sign * 3.25), 0.085, colour(a), 3);
      }
    perimeter(g, { x: tx - s * 15, z: tz + c * 15, side, progress: cl(1 - a.eta / 2.7), radius: 4 }, floor, steady);
  }
  if (action !== 2) return;
  const to: Point = [tx, a.ty, tz];
  if (!steady) {
    for (const sign of [-1, 1]) tracer(g, p(...breechOf(sign)), to, (t + 0.04 * sign) % 0.11, ink, '#fff1c8', 0.095);
    if (see(to, 7)) {
      fragments(g, to, t % 0.34, a.id, false);
      pressure(g, to, t % 0.62, 4, a.id, floor);
    }
  }
  g.glow(tx, a.ty + 0.42, tz, 1.55, ink, steady ? 0.41 : 1.02);
}

/** A deployed gun has a cradle and shield. Infantry flak and anti-tank missiles use the
 * smaller twin-tube or single portable launcher. Vehicles use their own mounted muzzle. */
function weapon(g: G, a: FieldAsset, visible: boolean): Point {
  const { kind, x, y, z, tx, ty, tz, yaw } = a;
  const turret = kind === 'turret';
  const up = turret ? 1.13 : 1.47;
  const foot: Point = [x, y + up, z];
  const rise = Math.atan2(ty - y - up, max(0.1, hypot(tx - x, tz - z)));
  const length = turret ? 1.23 : 0.94;
  const at = (d: number, s = 0): Point => [
    x + sin(yaw) * cos(rise) * d + cos(yaw) * s,
    foot[1] + sin(rise) * d,
    z - cos(yaw) * cos(rise) * d + sin(yaw) * s,
  ];
  if (visible) {
    const { box, bar } = siteKit(g, x, y, z, yaw, a.id);
    if (turret) {
      for (const s of [-1, 1]) {
        bar([0, 1.02, -0.63], [s * 0.48, 0, -1.08], 0.048, steel);
        box(0.31 * s, 1.13, -0.63, 0.37, 0.48, 0.11, frame);
        box(0.31 * s, 1.29, -0.63, 0.36, 0.075, 0.12, colour(a));
      }
      bar([0, 1, -0.63], [0, 0, -0.13], 0.055, steel);
    }
    for (const offset of kind === 'flak' ? [-0.16, 0.16] : [0]) {
      const r = turret ? 0.045 : 0.084;
      g.rod(at(-0.47, offset), at(length, offset), r, coal, 6);
      g.rod(at(-0.4, offset), at(length * 0.55, offset), r * 1.32, steel, 6);
      g.rod(at(length - 0.17, offset), at(length - 0.12, offset), r * 1.18, trim, 6);
    }
  }
  return at(length);
}

function specialist(g: G, a: FieldAsset, mounted: Point | undefined, steady: boolean, see: BattleView, floor: Floor) {
  const { tx, ty, tz, kind, side, action, eta } = a;
  const to: Point = [tx, ty, tz];
  const flak = kind === 'flak',
    high = kind === 'howitzer';
  const visible = see([a.x, a.y, a.z], 6, mounted ? 290 : 145);
  const muzzle = mounted ?? (high ? ([a.x, a.y + 2.7, a.z] as const) : weapon(g, a, visible));
  const ink = sideInk[side];
  if (action === 1) {
    const u = cl(1 - eta / (high ? 3 : flak ? 0.85 : kind === 'turret' ? 1.2 : 1.6));
    if (visible) g.glow(...muzzle, 0.35 + u, ink, steady ? 0.56 : 0.39 + u);
    if (high) {
      if (see(to, 10, 330)) perimeter(g, { x: tx, z: tz, side, radius: 5.5, progress: (u * 3) / 5.45 }, floor, steady);
    } else {
      const line = ahead(g, muzzle, to);
      if (!line) return;
      const [p, q] = line;
      const n = normal(g, p, q);
      const w = flak ? 0.082 : 0.027;
      for (let i = 0; i < 12; i++)
        ribbon(g, lerpPoint(p, q, i / 12), lerpPoint(p, q, (i + 0.25 + 0.71 * u) / 12), n, -w, w, ink);
    }
    return;
  }
  if (action !== 2) return;
  const age = max(0, 0.22 - eta);
  if (!steady && visible) g.glow(...muzzle, high ? 2.83 : 1.34, '#ffbc67', 1.27 * cl(1 - age * 6));
  if (high) return; // Its airborne shell and eventual impact are separate room events.
  if (!steady) tracer(g, muzzle, to, age, ink, '#fffbe2', flak ? 0.08 : 0.051);
  if (!see(to, 10, 300)) return;
  if (steady) g.glow(...to, 1.7, ink, 0.45);
  else if (flak) burst(g, ...to, 1.6, age / 0.25, age, 0.6);
  else fragments(g, to, age, a.id, false);
}

export function combinedArms(
  g: G,
  assets: readonly FieldAsset[],
  mounts: ReadonlyMap<number, Point> | undefined,
  cars: readonly Bed[] | undefined,
  t: number,
  steady: boolean,
  see: BattleView,
  floor: Floor,
) {
  for (const a of assets) {
    const { x, y, z, kind, action } = a;
    const at: Point = [x, y, z];
    if (kind === 'gunship') gunship(g, a, t, steady, see, floor);
    else if (kind === 'barrier' || kind === 'closure') {
      if (see(at, 4)) cover(g, a);
    } else if (kind === 'transport' || kind === 'convoy') {
      const bed = cars?.find(({ id }) => id === a.id);
      if (!bed || g.cam.gunner === bed.id || !see(at, 6)) continue;
      // Physical supply crates already count down as the freight is used.
      if (kind === 'convoy' && (bed.roam?.arms ?? bed.arms) === 'rack') {
        if (action === 4) g.glow(x, y + 2.1, z, 1.23, sideInk[a.side], steady ? 0.55 : 0.8 + 0.24 * sin(t * 5));
      } else cargo(g, a, bed, t, steady);
    } else if (kind === 'smoke') {
      if (!see(at, 27, 380)) continue;
      column(g, at, t, max(4, 21 * cl(a.eta / 4)), steady);
      // This wreck actually cuts vision. The low smoke fills the same space as the screen.
      for (let i = 0; i < 5; i++) {
        const u = 2.4 * i;
        const px = x + sin(u) * 2.7,
          pz = z + cos(u) * 2.7;
        if (hypot(px - g.cam.x, pz - g.cam.z) > 2.5) g.sprite(wisp(1), px, floor(px, pz), pz, 5.7, 3.8);
      }
    } else if (kind === 'repair') {
      if (action === 4 && see(at, 5, 78)) {
        const to: Point = [a.tx, a.ty + 0.66, a.tz];
        const hand: Point = [x, y + 1.22, z];
        const end = lerpPoint(hand, to, min(1, 1.07 / max(0.01, hypot(a.tx - x, a.tz - z))));
        g.rod(hand, end, 0.039, steel, 5);
        sparks(g, end, t, steady);
      }
    } else specialist(g, a, mounts?.get(a.id), steady, see, floor);
  }
}

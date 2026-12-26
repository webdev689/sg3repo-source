// Paired exhausts follow the sockets on the cell. A wash of dust belongs to the ground where
// the pilot fired the boosters or came down, even when the walker is already strides away.
import { MASTIFF_RECHARGE, type VehicleState } from '../../rules/vehicles.ts';
import { abs, cl, cos, max, min, sin, sm } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { move } from '../field/pantherRig.ts';
import { along, heading } from '../ordnance/kit.ts';
import type { G } from '../render/g.ts';
import { mastiffJet } from './mastiffHull.ts';
import type { mountMastiff } from './mastiffRig.ts';
import type { Floor } from './vehicle.ts';

type Rig = Pick<ReturnType<typeof mountMastiff>, 'seat' | 'head'>;
type Walker = Pick<VehicleState, 'roam' | 'x' | 'z' | 'id'>;

/** Ignition and full thrust, taper into a coast, then a short braking pulse before contact. */
export function thrust({ roam }: Walker) {
  const { jet = 0, windup = 0, vy = 0, contact = 1, impact = 0 } = roam ?? {};
  if (windup > 0) return 0.18 * sm(windup);
  if (contact) return 0.38 * sm((impact - 0.67) / 0.33);
  if (MASTIFF_RECHARGE - jet > 2.4) return 0;
  const main = 1 - sm((MASTIFF_RECHARGE - jet - 0.2) / 0.52);
  return max(main, 0.62 * sm((-vy - 5) / 5.2)) + 0.074;
}

export function exhaust(g: G, car: Walker, rig: Rig, t: number, steady: boolean, fine: boolean) {
  const throttle = thrust(car);
  if (throttle <= 0.001) return;
  for (const side of [-1, 1]) {
    const { exit, axis } = mastiffJet(side);
    const mouth = move(rig.head, exit, rig.seat);
    const jet = move(rig.head, axis);
    const [right, up] = heading(jet, side * 0.45);
    const pulse = steady ? 1 : 1 + 0.067 * sin(49 * t + side) + 0.052 * sin(87 * t);
    const reach = throttle * 2.58 * pulse;
    const radius = 0.191 * min(1, throttle * 3.8);
    const point = (u: number, v: number, d: number) =>
      along(along(along(mouth, jet, d * reach), right, radius * u), up, radius * v);
    // The inner shock cells break up into short blue tongues at the edge of the stream.
    const core = point(0, 0, 0.49);
    const tip = point(0, 0, 1);
    for (const axis of [right, up]) {
      const edge = (s: number, k: number) => along(mouth, axis, radius * s * k);
      g.tri(edge(-1, 1), edge(1, 1), tip, '#46bfe2');
      g.tri(edge(-1, 0.78), edge(1, 0.78), core, '#f6fff9');
    }
    g.glow(...mouth, 1.14, '#91eaff', 1.48 * throttle);
    if (!fine) continue;
    g.glow(...core, 1.03, '#55c3ff', 0.93 * throttle);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + side;
      const k = steady ? 0.52 : 0.56 + 0.16 * sin(58 * t + i * 5 + side);
      const lip = (u: number) => point(cos(a + u), sin(a + u), 0);
      g.tri(lip(-0.27), lip(0.27), point(cos(a) * 0.56, sin(a) * 0.56, k), i % 2 ? '#83e7ff' : '#d2feff');
      if (steady || throttle < 0.25) continue;
      const p = (t * 4 + i * 0.173) % 1;
      const x = cos(a) * (1 + 1.1 * p);
      const y = sin(a) * (1 + 1.1 * p);
      g.rod(point(x, y, p), point(x, y, p + 0.063), 0.011, '#a9edff', 3);
    }
  }
}

interface Burst {
  id: number;
  at: number;
  x: number;
  z: number;
  land: boolean;
}

export class JetWash {
  private rings: Burst[] = [];
  private last = -1;

  note(car: Walker, t: number) {
    if (t < this.last) this.rings = [];
    this.last = t;
    const { jet = 0, impact = 0 } = car.roam ?? {};
    const land = impact > 0.62;
    if (!land && MASTIFF_RECHARGE - jet > 0.19) return;
    if (this.rings.some((e) => e.id === car.id && e.land === land && abs(e.at - t) < 0.8)) return;
    this.rings.push({ id: car.id, at: t, x: car.x, z: car.z, land });
    if (this.rings.length > 16) this.rings.shift();
  }

  draw(g: G, t: number, floor: Floor, steady: boolean) {
    if (!this.rings.length) return;
    this.rings = this.rings.filter(({ at }) => t >= at && t - at < 0.86);
    for (const { x, z, at, id, land } of this.rings) {
      const age = t - at;
      const u = cl(age / 0.86);
      const spread = 1 - (1 - u) ** 3;
      const size = (land ? 1.32 : 0.99) * (1 - sm((u - 0.14) / 0.86));
      const ground = floor(x, z);
      for (let i = 0; i < (steady ? 9 : 18); i++) {
        const a = i * 2.4 + id;
        const r = 0.68 + spread * (2.46 + 1.26 * abs(sin(i * 6.1))) * (land ? 1 : 0.84);
        const east = x + cos(a) * r;
        const south = z + sin(a) * r;
        const h = floor(east, south);
        if (abs(ground - h) > 1.25) continue;
        const wide = size * (0.47 + 1.26 * spread) * (0.93 + 0.19 * sin(i * 7));
        g.sprite(wisp(i % 3 ? 2 : 0), east, h + 0.035 + u * 0.43, south, wide * 1.48, wide * 0.74);
        const bounce = age * ((land ? 3.65 : 2.6) + 1.42 * sin(i * 4.7) - age * 8);
        if (steady || bounce < 0) continue;
        const chip = 0.06 + 0.051 * abs(sin(i * 1.41));
        g.box(
          east,
          h + bounce,
          south,
          chip,
          chip * 0.6,
          chip * 1.2,
          i % 2 ? '#545251' : '#756c5e',
          a + age * 12,
          age * 17,
        );
      }
    }
  }
}

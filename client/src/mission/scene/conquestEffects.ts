import { stationGun } from '../mount.ts';
// Extra field geometry follows the time of each event, so the view can skip frames or run twice at the same time.
import type { VehicleState } from '../../rules/vehicles.ts';
import { abs, cl, cos, hypot, max, min, sin, sm, tau } from '../field/kit.ts';
import { gauge, SCALE } from '../field/meerkatGauge.ts';
import { beltEnd, meerkatBelt } from '../field/meerkatMotion.ts';
import { hubs } from '../field/pantherDrive.ts';
import { wisp } from '../field/paint.ts';
import { shining } from '../operations/siteKit.ts';
import type { G, Point } from '../render/g.ts';
import { basis, inView, modelPlanes, zoom } from '../render/geometry.ts';
import type { Floor } from '../vehicles/vehicle.ts';

/** Cull only additions at their origin. The actual shot can still cross the screen from a gun behind the eye. */
export function battleView(g: G) {
  const planes = modelPlanes(g.cam, basis(g.cam), ...zoom(...(g.viewport?.() ?? [768, 432])));
  return ([x, y, z]: Point, radius: number, far = 240) =>
    (x - g.cam.x) ** 2 + (y - g.cam.y) ** 2 + (z - g.cam.z) ** 2 < (far + radius) ** 2 &&
    inView(planes, x, y, z, radius);
}
export type BattleView = ReturnType<typeof battleView>;

/** A low moving pressure front. The centre remains open and individual puffs disappear before reaching the lens. */
export function pressure(g: G, at: Point, age: number, radius: number, seed: number, floor: Floor) {
  const u = age / 0.82;
  if (u < 0 || u >= 1) return;
  const [x, y, z] = at;
  const size = radius * (0.1 + 0.16 * u) * sm((1 - u) * 2.2);
  if (size < 0.04) return;
  const count = radius > 6 ? 14 : 8;
  for (let i = 0; i < count; i++) {
    const a = seed + (i * tau) / count;
    const d = radius * (0.17 + 0.83 * u * (2 - u)) * (0.95 + 0.065 * sin(a * 5.1));
    const px = x + cos(a) * d,
      pz = z + sin(a) * d;
    if (hypot(px - g.cam.x, pz - g.cam.z) < size + 1.4) continue;
    const py = floor(px, pz);
    if (abs(py - y) > radius * 0.55) continue;
    g.sprite(wisp(i % 3 ? 5 : 3), px, py + 0.035 + u * 0.26, pz, size * 1.55, size * (0.32 + 0.14 * sin(i * 8.2)));
  }
}

/** Draw a hot trail between flight samples. It fades before the chip hits the ground. */
export function fragments(g: G, at: Point, age: number, seed: number, large: boolean) {
  const duration = large ? 0.88 : 0.34;
  if (age <= 0 || age >= duration) return;
  const power = 1 - age / duration;
  for (let i = 0; i < (large ? 13 : 6); i++) {
    const a = seed + i * 2.39996,
      speed = (large ? 12 : 4.3) * (1 + 0.52 * sin(a * 3.4));
    const rise = (large ? 8.5 : 3.2) * (1 + 0.5 * cos(a * 6.7));
    const point = (t: number): Point => [
      at[0] + cos(a) * speed * t,
      at[1] + t * (rise - 4.905 * t),
      at[2] + sin(a) * speed * t,
    ];
    const head = point(age),
      tail = point(max(0, age - (large ? 0.063 : 0.026)));
    const width = (large ? 0.066 : 0.034) * power;
    g.rod(tail, head, width, shining(i % 3 ? 0xff953a : 0xffebac), 3);
    if (large && i % 2 === 0) g.glow(...head, 0.95 * power, '#ff6429', 1.1 * power);
  }
}

/** Debris thrown backwards from the trailing axle. The track and tyre centres come from the vehicle meshes. */
function gravel(g: G, car: VehicleState, t: number, floor: Floor) {
  const { roam, speed, slip, skid, yaw } = car;
  if (!roam || !roam.contact || roam.tipped || roam.tumbles) return;
  const belt = car.frame === 'meerkat';
  const load = cl((abs(speed) - 3) / 12 + skid * 0.8 + abs(slip) * 0.1) * roam.contact;
  if (load < 0.13 && (!belt || abs(car.yawRate) < 0.2)) return;
  const left = belt ? meerkatBelt(car, -1) : undefined;
  const right = belt ? meerkatBelt(car, 1) : undefined;
  const half = belt ? gauge.track * SCALE : hubs[3][1];
  const c = cos(yaw),
    s = sin(yaw);
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const tread = side < 0 ? left : right;
    const pace = tread?.speed ?? speed;
    const sign = pace < 0 ? -1 : 1;
    const wheel = belt ? beltEnd(roam.down, side, sign < 0) : (sign < 0 ? 0 : 2) + (i % 2);
    if (wheel < 0 || (roam.down !== undefined && !(roam.down & (1 << wheel)))) continue;
    const bite = tread ? cl(max(load, tread.scrub) * (0.45 + tread.load)) : load;
    if (bite < 0.13) continue;
    const u = (t * 1.85 + i * 0.125 + car.id * 0.317) % 1;
    const x = side * (half + u * (0.58 + 0.22 * sin(i * 4.2))) - slip * u * 0.39;
    const back = belt ? -gauge.stations[wheel >> 1]! * SCALE : sign * hubs[3][2];
    const z = back + sign * u * (1.2 + 0.46 * abs(pace));
    const px = car.x + c * x - s * z,
      pz = car.z + s * x + c * z;
    if (hypot(px - g.cam.x, pz - g.cam.z) < 2.8) continue;
    const y = floor(px, pz),
      w = bite * (1 - u);
    const h = y + 0.07 + u * (1 - u) * (0.9 + bite);
    g.tri(
      [px - w * 0.1, h, pz],
      [px + w * 0.1, h + 0.08 * w, pz + 0.04],
      [px, h + 0.16 * w, pz - 0.08 * w],
      i % 3 ? '#87634b' : '#473e37',
    );
    if (w > 0.14) g.sprite(wisp(5), px, y + 0.05, pz, w * 1.75, w * 0.53);
  }
}

/** The hull already carries its own lamps, recoil, damage smoke and wreck. Add only contact with the ground,
 * the last struck side, and the pressure that runs out from a fresh wreck. */
export function hullWake(g: G, car: VehicleState, t: number, see: BattleView, floor: Floor) {
  const at: Point = [car.x, car.y, car.z];
  if (!see(at, 12, 146)) return;
  if (car.wrecked !== null) {
    pressure(g, at, t - car.wrecked, car.frame === 'meerkat' ? 8.1 : 5.9, car.id, floor);
    return;
  }
  const walker = car.frame === 'mastiff';
  if (!walker) gravel(g, car, t, floor);
  if (car.struck === null || !car.roam || car.roam.shows <= 0) return;
  const age = t - car.struck;
  if (age < 0 || age >= 0.34) return;
  const { side } = car.roam,
    belt = car.frame === 'meerkat';
  const reach = walker
    ? 1.34
    : (side % 2 ? (belt ? gauge.track * SCALE : hubs[3][1]) : belt ? gauge.sprocket[0] * SCALE : hubs[3][2]) + 0.22;
  const angle = car.yaw + (side * tau) / 4;
  const hit: Point = [
    car.x + sin(angle) * reach,
    car.y + (walker ? 3.22 : belt ? 1.64 : 1.02),
    car.z - cos(angle) * reach,
  ];
  g.glow(...hit, 1.16 * sm(1 - age / 0.34), '#ff9949', 1.45);
  fragments(g, hit, age, car.id + car.struck, false);
}

/** A fired barrel vents along the sight and up. The view from behind the gun keeps its line of fire clear. */
export function barrelWake(g: G, car: VehicleState, muzzle: Point, t: number, mine: boolean, see: BattleView) {
  const { fired, yaw, pitch } = car.turret;
  if (fired === null || car.wrecked !== null || !see(muzzle, 5, 185)) return;
  const arms = stationGun(car);
  if (arms === 'rack') return;
  const age = t - fired,
    heavy = arms === 'cannon' || arms === 'siege',
    u = age / (heavy ? 0.68 : 0.28);
  if (u < 0 || u >= 1) return;
  const force = (heavy ? 1.6 : arms === 'auto' || arms === 'repeater' ? 0.95 : 0.67) * (mine ? 0.46 : 1);
  const light = sm(1 - u * 2.8);
  if (light > 0) g.glow(...muzzle, force * (1.55 + u * 2.1), '#ff8a39', light * 1.32);
  for (let i = 0; i < (heavy ? 6 : 2); i++) {
    const side = i % 2 ? 1 : -1;
    const across = side * (0.18 + u * 1.1 + 0.14 * i) * force;
    const ahead = (0.38 + u * 1.65) * cos(pitch);
    const size = force * (0.33 + u * 0.94) * sm((1 - u) * 2.2);
    if (size < 0.045) continue;
    g.sprite(
      wisp(3),
      muzzle[0] + sin(yaw) * ahead + cos(yaw) * across,
      muzzle[1] + sin(pitch) * ahead + u * (0.56 + i * 0.19),
      muzzle[2] - cos(yaw) * ahead + sin(yaw) * across,
      size * 1.23,
      size * 0.82,
    );
  }
}

/** A column rises from its actual seat and bends into the current weather. Shrink at both
 * ends of the cycle, and keep the lens clear when a soldier walks through the base. */
export function column(g: G, at: Point, t: number, height: number, steady: boolean, age = Infinity) {
  const [x, y, z] = at;
  const [wx, wz] = g.cam.atmosphere?.weather?.wave ?? [0.74, 0.27];
  const drift = (height * 0.33) / max(0.001, hypot(wx, wz));
  const layers = steady ? 5 : 9;
  for (let i = 0; i < layers; i++) {
    const u = ((i + 0.5) / layers + (steady ? 0 : (t * 0.13) % 1)) % 1;
    if (u > age * 0.19) continue;
    const width = height * (0.22 + 0.36 * u) * sm((1 - u) * 3.8) * sm(u * 16);
    const px = x + u * (drift * u * wx + sin(i * 4.21) * height * 0.08);
    const pz = z + u * (drift * u * wz + cos(i * 3.17) * height * 0.08);
    if (width < 0.05 || hypot(px - g.cam.x, pz - g.cam.z, y + u * height - g.cam.y) < 1.4 + width * 0.72) continue;
    g.sprite(wisp(u < 0.16 ? 3 : u < 0.59 ? 4 : 1), px, y + u * height, pz, width * 1.38, width);
  }
  const heat = steady ? 0.4 : 0.81 + 0.14 * sin(t * 7 + x) + 0.11 * cos(t * 11 + z);
  if (hypot(x - g.cam.x, z - g.cam.z) > 2) g.glow(x, y + 0.7, z, min(5, height * 0.28), '#ff6528', heat);
}

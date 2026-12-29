// Tyre and belt tracks are the field vehicles' own. The wash throws water instead of pebbles.
// A new run, an interrupted chase or a checkpoint seek must not drag marks from the old ground.
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import { cl, cos, hypot, max, min, sin, sm, type V } from '../field/kit.ts';
import { hubs, tyreRadius } from '../field/pantherDrive.ts';
import { bank, compose, place, tilt, turn } from '../field/pantherRig.ts';
import { wisp } from '../field/paint.ts';
import { Brush } from '../ordnance/kit.ts';
import { Ruts } from '../ordnance/ruts.ts';
import type { FieldG, G } from '../render/g.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { motors } from './motorPool.ts';
import { roadX } from './road.ts';
import { landHeight } from './roadLand.ts';
import { spur, waterAt } from './wash.ts';

interface Track {
  ruts: Ruts;
  time: number;
  z: number;
  landed: number;
  spark: number;
  loose: Map<number, ReturnType<typeof release>>;
}
const tracks = new WeakMap<StrikeLayer, Track>();

/** Keep the front tyre's velocity at the instant the steering joint parts. The
 *  hull spins away from it, so no subsequent pose can give it the right heading. */
function release(car: VehicleState, side: number, t: number) {
  const [id, u, w] = hubs[side > 0 ? 1 : 0];
  const s = sin(car.yaw),
    c = cos(car.yaw);
  const x = car.x + u * c - w * s,
    z = car.z + u * s + w * c;
  const vx = car.speed * s + side * 5.8 * c,
    vz = -car.speed * c + side * 5.8 * s;
  const spin = side > 0 ? car.right : car.left;
  return { id, u, w, x, z, vx, vz, side, spin, t };
}

function rollAway(g: G, road: PursuitState['road'], wheel: ReturnType<typeof release>, t: number) {
  const { id, u, w, vx, vz, spin, side } = wheel;
  const age = t - wheel.t;
  // Two diminishing rebounds before it tips over and slides.
  const rebound = (part: number, duration: number) => max(0, 4.905 * part * (duration - part));
  const lift = rebound(age, 0.86) + rebound(age - 0.86, 0.4);
  const flat = sm((age - 1) / 0.68);
  const run = min(2, age);
  const reach = run * (1 - run * 0.25);
  const x = wheel.x + reach * vx,
    z = wheel.z + reach * vz;
  const y = landHeight(road, x, z) + lift + tyreRadius - 0.4 * flat;
  const heading = compose(turn(Math.atan2(vx, -vz)), bank(side * (1.57 * flat + (1 - flat) * 0.18 * sin(14 * age))));
  const roll = tilt(-(spin + reach * hypot(vx, vz)) / tyreRadius);
  place(g, motors.panther[id], compose(heading, roll), [x, y, z], [0.9, 0.84, 0.77], [u, tyreRadius, w]);
}

/** Keep the spray low. The roof sight looks backwards through the gap between the two fans. */
export function spray(g: G, car: VehicleState, t: number, level: number, steady: boolean) {
  if (!car.running || car.wrecked !== null || !car.roam?.contact || level < 0.1) return;
  const force = level * cl(Math.abs(car.speed) / 17) * car.roam.contact;
  if (force < 0.06) return;
  const [s, c] = [sin(car.yaw), cos(car.yaw)];
  const count = steady ? 12 : 42;
  for (let j = 0; j < count; j++) {
    const u = ((steady ? 0 : t * 1.65) + j * 0.38197 + car.id * 0.36) % 1;
    const side = j % 2 ? 1 : -1;
    const high = force * (0.76 + 0.33 * sin(j * 2.53));
    const at = (v: number, dx: number): V => {
      const w = side * (1.13 + v * (1.97 + 0.48 * cos(j * 1.78))) + dx - car.slip * v * 0.41;
      const b = -1.44 + car.speed * v * 0.54;
      return [car.x + w * c - b * s, car.y + 0.12 + high * 4 * v * (1 - v), car.z + w * s + b * c];
    };
    const size = 0.11 * force * (1 - u * 0.53);
    if (j % 3) g.tri(at(u, -size), at(u, size), at(max(0, u - 0.095), 0), j % 4 ? 0xacc7cb : 0x648589);
    else g.rod(at(u, 0), at(min(1, u + 0.037), 0), size * 0.46, 0xd0e0dc, 3);
  }
}

/** A flanker pushes a low, widening cloud back along the feeder. Stop emitting
 *  once it joins the lane, leaving the ordinary tyre trails to take over. */
export function feederDust(g: G, road: PursuitState['road'], car: VehicleState, t: number) {
  const lane = spur(car.z);
  if (!car.running || !car.roam?.contact || !lane || car.wrecked !== null) return;
  const across = car.x - roadX(road, car.z);
  const weight = sm((Math.abs(across) - 7) / 9) * sm(1 - Math.abs(across - lane) / 7) * sm(car.speed / 16);
  if (!weight) return;
  for (let i = 0; i < 10; i++) {
    const u = (t * 0.94 + i * 0.37 + car.id * 0.14) % 1;
    const back = 1.8 + u * car.speed;
    const x = car.x - back * sin(car.yaw) + 1.34 * sin(i * 4.1) + 1.35 * u;
    const z = car.z + back * cos(car.yaw);
    const width = weight * (1.4 + 4.6 * u) * sm((1 - u) * 3);
    if (width > 0.1) g.sprite(wisp(5), x, landHeight(road, x, z) + 0.12 + u * 0.88, z, width, width * 0.51);
  }
}

/** A damaged steering knuckle scores the road as the Panther spins. */
export function scrape(g: G, car: VehicleState, side: number, t: number, steady: boolean) {
  if (car.wrecked !== null || !side || steady || !car.roam?.contact) return;
  const [s, c] = [sin(car.yaw), cos(car.yaw)];
  const x = car.x + 1.12 * side * c + 1.7 * s,
    z = car.z + 1.12 * side * s - 1.7 * c;
  const force = sm(hypot(car.speed, car.slip) * 0.27);
  if (!force) return;
  for (let i = 0; i < 7; i++) {
    const u = (t * 4 + i * 0.45) % 1;
    const at = (v: number): V => [
      x - v * (car.speed * s + car.slip * c) * 0.14,
      car.y + 0.13 + v * (1 - v) * (0.91 + 0.41 * sin(i * 2.51)),
      z + v * (car.speed * c - car.slip * s) * 0.14,
    ];
    g.rod(at(u), at(max(0, u - 0.17)), 0.019 * force, 0xf6be7a, 3);
  }
  g.glow(x, car.y + 0.3, z, 0.65, 0xff7623, force * 0.7);
}

export function roadTracks(
  g: FieldG,
  chase: PursuitState,
  cars: readonly VehicleState[],
  ride: VehicleState,
  t: number,
  steady: boolean,
) {
  const layer = g.strikes ?? g.cards();
  if (!layer) return;
  let past = tracks.get(layer);
  if (!past || t < past.time || t - past.time > 1 || Math.abs(ride.z - past.z) > 35) {
    const { road } = chase;
    past = {
      time: t,
      z: ride.z,
      ruts: new Ruts(new Brush(layer), (x, z) => landHeight(road, x, z) + 0.035),
      landed: -1,
      spark: -1,
      loose: new Map(),
    };
    tracks.set(layer, past);
  }
  const { ruts } = past;
  const dt = t - past.time;
  past.time = t;
  past.z = ride.z;
  if (!steady) {
    for (const raider of chase.raiders ?? []) {
      if (!raider.wheel || raider.duty === 'down' || raider.age > 0.22 || past.loose.has(raider.id)) continue;
      const car = cars.find(({ id }) => id === raider.id);
      if (car) past.loose.set(car.id, release(car, raider.wheel, t));
    }
    for (const [id, wheel] of past.loose) {
      if (t - wheel.t > 7) past.loose.delete(id);
      else rollAway(g, chase.road, wheel, t);
    }
  }
  // Ruts keeps a trail per hull. Forget its last contact as soon as both tyres enter water.
  ruts.drive(
    cars.filter((car) => waterAt(chase.road, car.x, car.z) < 0.28),
    t,
    dt,
  );
  const hit = chase.landing;
  if (typeof hit === 'number' && hit > past.landed && hit <= t && t - hit < 0.18) {
    ruts.land(ride, [ride.x, ride.y, ride.z], hit, 6, true);
    past.landed = hit;
  }
  if (!steady && chase.repairing && t > past.spark + 0.39) {
    ruts.weld(
      [
        ride.x - 1.35 * sin(ride.yaw) + 0.68 * cos(ride.yaw),
        ride.y + 1.65,
        ride.z + 1.35 * cos(ride.yaw) + 0.68 * sin(ride.yaw),
      ],
      t,
    );
    past.spark = t;
  }
  ruts.draw(t);
}

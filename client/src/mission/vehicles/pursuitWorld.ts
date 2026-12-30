// A chase as its gunner sees it: the road and its land, every vehicle on it, the rounds and shells in the air, a
// vehicle on its way down from orbit, and the war along the horizon.
import type { PursuitState } from '../../rules/vehicles.ts';
import { RAUM_MOON } from '../../platform/skyCatalog.ts';
import { skyVessel } from '../field/airTraffic.ts';
import { burst } from '../field/conflict.ts';
import { plume } from '../field/drift.ts';
import { cos, hypot, PI, sin, sm } from '../field/kit.ts';
import type { Camera, Colour, FieldG, G, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { tone } from '../operations/ecology.ts';
import { roadsideHit, severedRoad } from './roadBreaks.ts';
import { feederDust, roadTracks, scrape, spray } from './roadTracks.ts';
import { roadX, roadY, roadYaw } from './road.ts';
import { waterAt } from './wash.ts';
import { chance, landHeight } from './roadLand.ts';
import { drawRoad, fires } from './roadTiles.ts';
import { drawFall, landing, shell, tracer } from './rounds.ts';
import { roadCabin } from './cabin.ts';
import type { Occupants } from './pantherCrew.ts';
import { drawVehicle } from './vehicle.ts';

/** Raum's own air over open country. `front` is how far the sky has closed over, 0 to 1. */
export const roadAir = (
  front = 0.1,
  haze: Colour = '#cfae88',
  zenith: Colour = '#46555f',
  visibility = 620,
): NonNullable<Camera['atmosphere']> => ({
  haze,
  zenith,
  visibility,
  front,
  water: '#39484d',
  weather: { wave: [0.83, 0.56, 0.4], climate: 0, fixed: true, lightning: 0 },
  moons: [RAUM_MOON],
});

/** The last clouds of the chase stay overhead while the Panther parks. */
export function roadLight(omen: number) {
  const k = sm(omen);
  return { front: 0.1 + 0.19 * k, haze: tone(0xcfae88, 0xb99581, k), zenith: tone(0x46555f, 0x413f50, k) };
}
export function chaseAir(omen: number) {
  const { front, haze, zenith } = roadLight(omen);
  return roadAir(front, haze, zenith);
}

/** Guns, flares and hulls far beyond the road, so the war is all round it and not only behind. */
export function horizon(g: G, cam: Camera, t: number, steady: boolean, omen = 0) {
  const quiet = sm(omen);
  for (let i = 0; i < 9; i++) {
    if ((i + 1) / 9 <= quiet) continue;
    const beat = 3.1 + i * 0.73,
      round = Math.floor((t + i * 1.9) / beat),
      age = (t + i * 1.9) % beat;
    const a = chance(round, i) * 2 * PI,
      far = 330 + 210 * chance(round, i + 20);
    const x = cam.x + sin(a) * far,
      z = cam.z - cos(a) * far;
    if (age < 1.2) burst(g, x, cam.y + 4 + 26 * chance(round, i + 9), z, 9, age / 1.2, t, steady ? 0.12 : 0.8);
    if (i % 3) continue;
    // A battery's tracers climb in a string.
    for (let j = 0; j < 7; j++) {
      const p = age * 0.6 - j * 0.07;
      if (p < 0 || p > 1) continue;
      const lean = (chance(round, i + 40) - 0.5) * 160;
      g.glow(x + lean * p, cam.y + 20 + 210 * p - 60 * p * p, z, 2.1, i ? '#9be4e0' : '#ffb964', 1.5 * (1 - p));
    }
  }
  for (let i = 0; i < 4; i++) {
    // Opposing patrols break away in sequence. Bank the capital and lift its nose.
    const direction = i % 2 ? 1 : -1;
    const scatter = sm((omen - i * 0.082) / 0.7);
    // Wrap the course after the acceleration, so neither end of a lane ever falls
    // inside the eye's 620 m horizon during the breakaway.
    const run = ((t * (17 + 5 * i) + i * 390 + scatter * 240) % 1500) - 750;
    const x = cam.x + direction * run;
    const y = 215 + i * 17 + scatter * (182 + i * 49);
    const z = cam.z + 250 - i * 170 + direction * scatter * 156;
    if (hypot(x - cam.x, z - cam.z) > 620) continue;
    const k = 1.5 + (i % 3) * 0.5;
    const pitch = 0.51 * scatter;
    const roll = (steady ? 0.17 : 0.17 + 0.09 * sin(t * 0.27 + i)) + 0.63 * direction * scatter;
    skyVessel(
      g,
      cam,
      'capital',
      i,
      (u, v, w) => {
        const h = v * cos(roll) + w * sin(roll);
        return [
          x + direction * k * (u * cos(pitch) - h * sin(pitch)),
          y + k * (h * cos(pitch) + u * sin(pitch)),
          z + direction * k * (w * cos(roll) - v * sin(roll)),
        ];
      },
      k,
      steady ? 0 : t,
    );
  }
}

/** The second ring's light, standing up out of the land ahead as it gets near. */
function beacon(g: G, road: PursuitState['road'], z: number, t: number, steady: boolean) {
  const x = roadX(road, z),
    y = roadY(road, z);
  g.rod([x, y, z], [x, y + 330, z], 0.5, '#8ad8dc', 5);
  for (let i = 0; i < 6; i++)
    g.glow(x, y + 3 + i * i * 6, z, 9 + i * 3, '#7fdfe6', steady ? 0.3 : 0.4 + 0.1 * sin(t * 3 + i));
}

/** What a chase shows between `begin` and `end`. `ahead` is how far off the ring is, once it is in sight. */
export function drawPursuit(
  g: FieldG,
  run: Run,
  chase: PursuitState,
  cam: Camera,
  steady: boolean,
  ahead?: number,
  occupants?: Occupants,
) {
  const { t } = run,
    { road } = chase;
  const floor = (x: number, z: number) => landHeight(road, x, z) + 0.03;
  const cars = run.vehicles ?? [];
  const ride = cars.find((car) => car.id === chase.ride);
  drawRoad(g, road, cam);
  horizon(g, cam, t, steady, chase.omen);
  if (ride) {
    severedRoad(g, road, ride.z, t, steady);
    roadTracks(g, chase, cars, ride, t, steady);
  }
  for (const object of chase.hazards ?? []) {
    if (Math.abs(object.z - cam.z) < 350) roadsideHit(g, road, object, t, steady);
  }
  for (const [x, y, z, high] of fires(road, cam)) plume(g, x, y, z, high, t);
  let muzzle: Point | undefined;
  let tip: Point | undefined;
  for (const car of cars) {
    const far = hypot(car.x - cam.x, car.z - cam.z);
    if (far > 560) continue;
    const mine = car.id === chase.ride;
    const raider = chase.raiders.find((each) => each.id === car.id);
    // A defeat stops the clock: the vehicle ridden is seen as it goes up.
    const lost = mine && run.dead ? { ...car, hp: 0, wrecked: t - 0.42 } : car;
    const inside = roadCabin(g, lost, steady ? 0 : t, mine ? occupants : undefined);
    const mount = drawVehicle(g, lost, t, steady, floor, raider, { inside });
    if (raider && !steady && !run.dead && far < 140) feederDust(g, road, car, t);
    if (far < 75 && !run.dead) {
      spray(g, car, t, waterAt(road, car.x, car.z), steady);
      if (raider?.wheel) scrape(g, car, raider.wheel, t, steady);
    }
    if (mine) {
      muzzle = mount.muzzle;
      if ('traceFrom' in mount) tip = mount.traceFrom;
      if (ahead !== undefined) beacon(g, road, car.z - ahead, t, steady);
    }
    if (raider?.tracer && car.turret.fired !== null)
      tracer(g, mount.muzzle, raider.tracer, t - car.turret.fired, '#ff8238', '#fff0c0', 0.055);
  }
  const { trace } = run;
  if (trace && muzzle) {
    const to: Point = [trace.x, trace.y, trace.z];
    tracer(g, muzzle, to, t - trace.born, '#ffd27a', '#ffffff', 0.05, tip);
    landing(g, to, t - trace.born, trace.impact, trace.born * 7, steady);
    if (!steady && t - trace.born < 0.05) g.light(...muzzle, '#ffb863', 0.28, 5, 'muzzle');
  }
  for (const one of chase.shells) shell(g, one, t);
  if (chase.fall) {
    const { x, z, at, frame, side } = chase.fall;
    drawFall(g, { frame, side }, [x, landHeight(road, x, z), z], roadYaw(road, z), t - at, t, steady, floor);
  }
}

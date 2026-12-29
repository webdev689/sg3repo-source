// A chase as its gunner sees it: the road and its land, every vehicle on it, the rounds and shells in the air, a
// vehicle on its way down from orbit, and the war along the horizon.
import type { PursuitState } from '../../rules/vehicles.ts';
import { RAUM_MOON } from '../../platform/skyCatalog.ts';
import { burst, escort } from '../field/conflict.ts';
import { plume } from '../field/drift.ts';
import { cos, hypot, PI, sin } from '../field/kit.ts';
import type { Camera, Colour, FieldG, G, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { roadX, roadY, roadYaw } from './road.ts';
import { chance } from './roadLand.ts';
import { drawRoad, fires } from './roadTiles.ts';
import { drawFall, landing, shell, tracer } from './rounds.ts';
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

/** Guns, flares and hulls far beyond the road, so the war is all round it and not only behind. */
export function horizon(g: G, cam: Camera, t: number, steady: boolean) {
  for (let i = 0; i < 9; i++) {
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
    const run = ((t * (17 + 5 * i) + i * 390) % 1500) - 750;
    const [x, y, z] = [cam.x + run * (i % 2 ? 1 : -1), 215 + i * 17, cam.z + 250 - i * 170];
    if (hypot(x - cam.x, z - cam.z) < 620) escort(g, t, x, y, z, 1.5 + (i % 3) * 0.5, i);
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
export function drawPursuit(g: FieldG, run: Run, chase: PursuitState, cam: Camera, steady: boolean, ahead?: number) {
  const { t } = run,
    { road } = chase;
  const floor = (_x: number, z: number) => roadY(road, z) + 0.03;
  drawRoad(g, road, cam);
  horizon(g, cam, t, steady);
  for (const [x, y, z, high] of fires(road, cam)) plume(g, x, y, z, high, t);
  let muzzle: Point | undefined;
  let tip: Point | undefined;
  for (const car of run.vehicles ?? []) {
    const far = hypot(car.x - cam.x, car.z - cam.z);
    if (far > 560) continue;
    const mine = car.id === chase.ride;
    const raider = chase.raiders.find((each) => each.id === car.id);
    // A defeat stops the clock: the vehicle ridden is seen as it goes up.
    const lost = mine && run.dead ? { ...car, hp: 0, wrecked: t - 0.42 } : car;
    const mount = drawVehicle(g, lost, t, steady, floor, raider);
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
    drawFall(g, { frame, side }, [x, roadY(road, z), z], roadYaw(road, z), t - at, t, steady, floor);
  }
}

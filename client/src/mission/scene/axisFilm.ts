// The film that ends the first drop: the Panther parks short of the second ring, its crew walk for home, and the
// Axis comes down through the sky. The ring takes the player as it strikes, and the camera stays for what the strike
// makes of the land and of the three who are left.
import type { PursuitState } from '../../rules/vehicles.ts';
import { fieldIdentity } from '../../platform/uniformIdentity.ts';
import { style } from '../crew/look.ts';
import { trooper } from '../crew/trooper.ts';
import { drawAxisBeam, drawAxisBody } from '../field/axis.ts';
import { plume } from '../field/drift.ts';
import { withFieldSeed } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { tone } from '../operations/ecology.ts';
import type { Camera, Point } from '../render/g.ts';
import type { Run } from '../run.ts';
import { horizon, roadAir, roadLight } from '../vehicles/pursuitWorld.ts';
import { chance, landHeight } from '../vehicles/roadLand.ts';
import { drawRoad, fires } from '../vehicles/roadTiles.ts';
import { outburst } from '../vehicles/turnedLand.ts';
import { roadCabin } from '../vehicles/cabin.ts';
import { drawVehicle, dust } from '../vehicles/vehicle.ts';
import { drawChange } from './axisChange.ts';
import { drawFront, drawShelter } from './axisWave.ts';
import { shotAt } from './axisShots.ts';
import { MARK, skyAt, STRIKE, ways, type Who } from './axisClock.ts';
import { groundOf, parked, passed, stanceOf, waveAt } from './axisStage.ts';
import { fade } from './draw.ts';
import { transmatPad } from './effects.ts';
import { g, prefs, profile, run } from './frame.ts';
import { clamp, cos, ease, hypot, mix, pi, sin } from './shared.ts';
import { recruit, roadCrew } from './yard.ts';

const rideOf = (at: Run, chase: PursuitState) => at.vehicles!.find((car) => car.id === chase.ride)!;

/** The film's camera. */
export function axisCamera(at: Run, chase: PursuitState, steady: boolean): Camera {
  return shotAt(groundOf(chase, rideOf(at, chase)), at.age, steady);
}

/** The player as the others see them, redrawn when their recruit is another. The profile is a new object each tick. */
let pilot: { key: string; drawn: ReturnType<typeof trooper> } | undefined;
function player() {
  const { look } = fieldIdentity(profile),
    gun = profile.starter || 'Crimson',
    key = JSON.stringify([look, gun]);
  if (pilot?.key !== key) pilot = { key, drawn: trooper(style(look), gun) };
  return pilot.drawn;
}

/** Crystal and flesh over the parked Panther, `k` grown. */
function crust(at: (across: number, back: number, up: number) => Point, k: number) {
  if (k <= 0) return;
  withFieldSeed(4111, () => {
    for (const [across, back, up, h] of [
      [-1.2, -1.9, 0.3, 2.4],
      [1.25, 0.4, 0.4, 3.1],
      [-1.3, 1.7, 0.2, 2.7],
      [0.2, 1.4, 1.7, 2.2],
      [0.5, -2.7, 0.1, 1.8],
    ] as const)
      outburst(g, ...at(across, back, up), h * k, 4);
  });
}

/** Draws the film from `c`. */
export function drawAxis(c: Camera, chase: PursuitState) {
  const { t } = run,
    { steady } = prefs;
  const u = run.age,
    ground = groundOf(chase, rideOf(run, chase));
  const sky = skyAt(u),
    wave = waveAt(ground, u);
  const lightning = steady || u < MARK.shows ? 0 : Math.max(0, sin(t * 2.3) * sin(t * 7.1) - 0.72) * 3.2;
  const before = roadLight(chase.omen ?? 0);
  const haze = tone(tone(before.haze, 0x6d5f5c, sky.dark), wave ? 0x8a2f2a : 0x6b2c2c, sky.red),
    zenith = tone(tone(before.zenith, 0x20242c, sky.dark), 0x1a0c14, sky.red);
  const air = roadAir(mix(before.front, 0.92, sky.dark), haze, zenith, mix(700, 1500, sky.red));
  air.weather = { wave: [0.83, 0.56, 0.4], climate: 0, fixed: true, lightning };
  g.begin({ ...c, skyTime: run.t, steadyLeaves: steady, atmosphere: air }, true);
  drawRoad(g, chase.road, g.cam, wave);
  // The silence after the intercept holds through the arrival. The wave puts the fires out.
  if (u < 21.2) horizon(g, g.cam, t, steady, chase.omen);
  for (const [fx, fy, fz, high] of fires(chase.road, g.cam))
    if (passed(wave, fx, fz) < 0) plume(g, fx, fy, fz, high, t);

  const floor = (x: number, z: number) => landHeight(chase.road, x, z) + 0.03;
  for (const car of run.vehicles ?? []) {
    const ours = car.id === chase.ride,
      at = ours ? parked(chase, car, ground, u) : car;
    if (hypot(at.x - c.x, at.z - c.z) > 400) continue;
    const since = passed(wave, at.x, at.z),
      k = ease(since / 0.8);
    if (!ours) {
      if (since < 0) drawVehicle(g, at, t, steady, floor);
      continue;
    }
    const coat = [mix(0.98, 1.15, k), mix(1.02, 0.5, k), mix(0.98, 0.52, k)] as const;
    const seats = roadCrew((who) => u < ways[who][0]![0]);
    const inside = roadCabin(g, at, steady ? 0 : t, seats);
    const mount = drawVehicle(g, at, t, steady, floor, undefined, { coat, inside });
    if (at.roam) dust(g, at, t, floor);
    crust((across, back, up) => mount.hull(across, up, back), k);
  }

  const [x, y, z] = ground.ring;
  if (wave && passed(wave, x, z) > -0.3) drawShelter(ground, clamp(1 - (u - MARK.struck) / 1.6), steady, t);
  transmatPad(t, {
    x,
    y,
    z,
    rise: ease((u - MARK.parks - 0.6) / 1.5),
    charge: clamp((u - 6) / 27) * (1 - ease((u - MARK.struck) / 2.5)),
    active: u > MARK.parks + 0.4 && u < 41,
    on: u > 33.6 && u < MARK.struck,
    leaving: ease((u - MARK.takes) / 0.7) * (1 - ease((u - MARK.takes - 0.95) / 0.45)),
  });
  if (sky.red > 0) {
    const [lx, ly, lz] = ground.at(0, -4, 9);
    g.light(lx, ly, lz, '#ff4a30', 0.17 * sky.red * sky.power, 46);
  }
  for (const who of ['Kovac', 'Adair', 'Moss', 'You'] as const) figure(who, u);

  if (u > MARK.shows - 0.5) {
    const [ax, ay, az] = ground.at(0, STRIKE);
    const axis = { x: ax, y: y + mix(860, 246, sky.down), z: az, open: sky.open, power: sky.power };
    drawAxisBody(g, axis, t, steady);
    parting(axis.x, y + 372, axis.z, sky.down, t);
    drawAxisBeam(g, axis, ay, sky.strike, t, steady);
  }
  if (wave) drawFront(chase.road, wave, u, steady);
  g.end();

  function figure(who: Who, at: number) {
    const stance = stanceOf(who, ground, at);
    if (!stance) return;
    if (who === 'You') {
      const there = 1 - ease((at - MARK.takes - 0.25) / 0.55);
      if (there > 0.03) player().draw(g, stance, t, steady, there);
      return;
    }
    const since = passed(wave, stance.x, stance.z);
    if (since > 0) drawChange(who, stance, ground, since, at, steady);
    else recruit(who).draw(g, stance, t, steady);
  }
}

/** The cloud that the Axis comes down through, thrown outward round it. */
function parting(x: number, y: number, z: number, down: number, t: number) {
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * pi) / 26 + 0.4 * chance(i, 3),
      r = mix(30, 165 + 95 * chance(i, 5), down);
    const w = 110 + 90 * chance(i, 7);
    g.sprite(
      wisp(4),
      x + r * cos(a + t * 0.012),
      y - 24 + 40 * chance(i, 9),
      z + r * sin(a + t * 0.012),
      w * (0.5 + 0.5 * down),
      w * 0.42,
    );
  }
}

/** The film's own fades: up from the road, and out as the wave closes over everyone. */
export function axisFades(u: number) {
  fade(1 - u / 0.7);
  fade(ease((u - MARK.ends + 1.3) / 1.1));
  if (u < MARK.struck || u > 38) return;
  const k = u < 36 ? ease((u - 35.5) / 0.3) : 1 - ease((u - 36.1) / 1.5);
  fade(k, prefs.steady ? '#12060a' : '#ffe6d2');
}

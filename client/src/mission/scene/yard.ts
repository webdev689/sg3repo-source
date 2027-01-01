// What stands in the relay's yard once the riflemen are down: the disabled Panther and its repairs, the Repair Tool
// sent down for it, and the soldiers who come through the ring.
import { fieldIdentity } from '../../platform/uniformIdentity.ts';
import type { AllyState, MotorState } from '../../rules/vehicles.ts';
import { recruitLook, trooper, along, type Stance } from '../crew/trooper.ts';
import type { Point } from '../render/g.ts';
import { delivered, landing } from '../repairs.ts';
import type { Gun } from '../run.ts';
import { roadCabin } from '../vehicles/cabin.ts';
import type { Occupants } from '../vehicles/pantherCrew.ts';
import type { Who } from './axisClock.ts';
import { drawVehicle } from '../vehicles/vehicle.ts';
import { stageOf } from '../../platform/introStage.ts';
import { g, prefs, profile, run } from './frame.ts';
import { soil } from './level.ts';
import { drawRepairs } from './repairSparks.ts';
import { clamp, cos, ease, sin } from './shared.ts';

/** The recruits' faces and rifles, by name: the same people in the yard, on the road and at the second ring. */
const crew: Readonly<Record<string, readonly [seed: number, faction: string, gun: Gun]>> = {
  Kovac: [0x4a1f03, 'Crimson', 'Crimson'],
  Adair: [0x91c217, 'Jovian', 'Jovian'],
  Moss: [0x2b7e2e, 'Saturnian', 'Saturnian'],
};
const uniformOf = (name: string) => {
  const [seed, faction] = crew[name] ?? crew.Kovac!;
  return recruitLook(seed, faction);
};

/** Kovac drives and the rookie works the roof. Back seats match the doors
 * Moss and Adair use when they step out at the second ring. */
export function roadCrew(aboard: (name: Who) => boolean = () => true): Occupants {
  const seats: Occupants = {};
  if (aboard('Kovac')) seats.wheel = uniformOf('Kovac');
  if (aboard('You')) seats.gun = fieldIdentity(profile).look;
  if (aboard('Moss')) seats.left = uniformOf('Moss');
  if (aboard('Adair')) seats.right = uniformOf('Adair');
  return seats;
}

const drawn = new Map<string, ReturnType<typeof trooper>>();
export function recruit(name: string) {
  let one = drawn.get(name);
  if (!one) {
    const [, , gun] = crew[name] ?? crew.Kovac!;
    drawn.set(name, (one = trooper(uniformOf(name), gun)));
  }
  return one;
}

const stance = (ally: AllyState, y: number): Stance => ({
  x: ally.x,
  y,
  z: ally.z,
  yaw: ally.facing,
  walked: ally.step,
  sprint: ally.moving && !ally.aim,
  aim: ally.aim ? 1 : 0,
  fired: ally.fired,
  ...(ally.moving && along(ally.heading, 4.6)),
});

/** A flash of the ring's light where something comes through it, `age` seconds after. */
function arrival(x: number, y: number, z: number, age: number, high: number) {
  const k = 1 - ease(age / 0.7);
  if (k <= 0) return;
  g.rod([x, y, z], [x, y + 7 * k + high, z], 0.05 + 0.3 * k * k, '#c9fbff', 6);
  g.glow(x, y + high / 2, z, 1.2 + 1.6 * k, '#8eeaf2', (prefs.steady ? 0.5 : 1.2) * k);
}

function ally(each: AllyState) {
  if (each.t < 0 || each.aboard) return;
  const y = soil(each.x, each.z),
    one = recruit(each.name),
    at = stance(each, y);
  one.draw(g, at, run.t, prefs.steady, clamp(each.t / 0.3));
  arrival(each.x, y, each.z, each.t, 1.8);
  const age = each.fired === undefined ? 9 : run.t - each.fired;
  if (each.tracer && age < 0.07) {
    const from = one.muzzle(at, run.t, g.cam, prefs.steady);
    g.rod(from, each.tracer, 0.016, '#ffdf9d', 3);
    g.glow(...from, 0.7, '#ffc36b', prefs.steady ? 0.6 : 1.5);
  }
}

/** The Repair Tool on the ring: its open case, the drill in it, and the light over it. */
function toolCase(age: number) {
  const y = soil(landing.x, landing.z),
    turn = 0.42;
  arrival(landing.x, y, landing.z, age, 0.4);
  if (age < 0.12) return;
  // Metres to the right of the case's middle, up, and away from the player.
  const at = (right: number, up: number, back: number): Point => [
    landing.x + right * cos(turn) + back * sin(turn),
    y + up,
    landing.z + right * sin(turn) - back * cos(turn),
  ];
  const box = (right: number, up: number, back: number, w: number, h: number, d: number, tint: string) =>
    g.box(...at(right, up, back), w, h, d, tint, turn);
  box(0, 0.12, 0, 1.06, 0.24, 0.64, '#33454c');
  box(0, 0.245, 0, 0.94, 0.02, 0.52, '#0f1619');
  box(0, 0.56, 0.35, 1.06, 0.62, 0.06, '#33454c');
  box(0, 0.56, 0.31, 0.94, 0.5, 0.03, '#0f1619');
  box(0, 0.79, 0.29, 0.42, 0.035, 0.02, '#edb14b');
  for (const side of [-1, 1]) {
    box(side * 0.5, 0.12, -0.3, 0.12, 0.27, 0.1, '#81989a');
    box(side * 0.3, 0.17, -0.33, 0.1, 0.1, 0.04, '#edb14b');
  }
  box(0.16, 0.4, 0, 0.34, 0.22, 0.17, '#d98f2c');
  box(0.14, 0.525, 0, 0.25, 0.04, 0.12, '#f2b650');
  box(0.31, 0.39, 0, 0.06, 0.15, 0.18, '#232c31');
  box(0.24, 0.28, 0, 0.11, 0.12, 0.11, '#232c31');
  box(0.13, 0.41, -0.088, 0.13, 0.035, 0.01, '#8ff2a4');
  g.rod(at(-0.01, 0.4, 0), at(-0.19, 0.4, 0), 0.09, '#46545b', 8);
  g.rod(at(-0.19, 0.4, 0), at(-0.32, 0.4, 0), 0.055, '#93a2a8', 6);
  g.rod(at(-0.32, 0.4, 0), at(-0.45, 0.4, 0), 0.026, '#c9d4d8', 5);
  const beat = prefs.steady ? 0.8 : 0.72 + 0.28 * sin(run.t * 4);
  g.light(...at(0, 0.9, -0.3), '#ffce7e', 0.13 * beat, 2.2);
  g.rod(at(0, 0.95, 0), at(0, 2.7, 0), 0.012, '#ffd99a', 3);
}

/** Draws it all. */
export function drawYard(motors: MotorState, playerAboard = false) {
  for (const car of motors.vehicles ?? []) {
    const seats = roadCrew((name) =>
      name === 'You' ? playerAboard : !!motors.allies?.some((ally) => ally.name === name && ally.aboard),
    );
    const inside = roadCabin(g, car, prefs.steady ? 0 : run.t, seats);
    drawVehicle(g, car, run.t, prefs.steady, soil, undefined, { inside });
  }
  for (const each of motors.allies ?? []) ally(each);
  if (stageOf(run.step).transmat !== 'cut') return;
  drawRepairs();
  if (!motors.tool && run.wave === 1) toolCase(run.age - delivered);
}

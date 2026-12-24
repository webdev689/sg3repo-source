// What stands in the relay's yard once the riflemen are down: the disabled Panther and its repairs, the Repair Tool
// sent down for it, and the soldiers who come through the ring.
import type { AllyState, MotorState } from '../../rules/vehicles.ts';
import { recruitLook, trooper, along, type Stance } from '../crew/trooper.ts';
import type { Point } from '../render/g.ts';
import type { Gun } from '../run.ts';
import { drawVehicle } from '../vehicles/vehicle.ts';
import { stageOf } from '../../platform/introStage.ts';
import { g, prefs, run } from './frame.ts';
import { soil } from './level.ts';
import { clamp, cos, ease, sin } from './shared.ts';

/** The recruits' faces and rifles, by name: the same people in the yard, on the road and at the second ring. */
const crew: Readonly<Record<string, readonly [seed: number, faction: string, gun: Gun]>> = {
  Kovac: [0x4a1f03, 'Crimson', 'Crimson'],
  Adair: [0x91c217, 'Jovian', 'Jovian'],
  Moss: [0x2b7e2e, 'Saturnian', 'Saturnian'],
};
const drawn = new Map<string, ReturnType<typeof trooper>>();
export function recruit(name: string) {
  let one = drawn.get(name);
  if (!one) {
    const [seed, faction, gun] = crew[name] ?? crew.Kovac!;
    drawn.set(name, (one = trooper(recruitLook(seed, faction), gun)));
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
    const from = one.muzzle(at, run.t, g.cam.yaw, prefs.steady);
    g.rod(from, each.tracer, 0.016, '#ffdf9d', 3);
    g.glow(...from, 0.7, '#ffc36b', prefs.steady ? 0.6 : 1.5);
  }
}

/** When the tool comes down, as the rules send it (`finale.rs`). */
const delivered = 5.4;

/** The Repair Tool in its case on the ring, and the light over it. */
function toolCase(age: number) {
  const y = 0.125,
    z = -101;
  arrival(0, y, z, age, 0.4);
  if (age < 0.12) return;
  const turn = 0.42;
  g.box(0, y + 0.16, z, 0.74, 0.3, 0.4, '#3b4950', turn);
  g.box(0, y + 0.33, z, 0.76, 0.05, 0.42, '#c98d3c', turn);
  g.box(0, y + 0.2, z, 0.16, 0.12, 0.44, '#1c262b', turn);
  for (const s of [-1, 1])
    g.box(s * 0.3 * cos(turn), y + 0.2, z + s * 0.3 * sin(turn), 0.05, 0.34, 0.44, '#59686d', turn);
  const beat = prefs.steady ? 0.8 : 0.72 + 0.28 * sin(run.t * 4);
  g.glow(0, y + 0.42, z, 0.9, '#ffce7e', 0.8 * beat);
  g.rod([0, y + 0.4, z], [0, y + 2.3, z], 0.012, '#ffd99a', 3);
}

/** Welding light on the Panther where the tool is working. */
function sparks(at: Point) {
  const t = run.t;
  const flick = prefs.steady ? 0.7 : 0.55 + 0.45 * Math.abs(sin(t * 47) * sin(t * 31));
  g.glow(...at, 0.34, '#8fe8ff', 0.9 * flick);
  g.glow(...at, 0.1, '#ffffff', 1.7 * flick);
  if (!prefs.steady) g.light(...at, '#8fdcff', 0.2 * flick, 3.4);
  for (let i = 0; i < 9; i++) {
    const u = (t * 2.7 + i / 9) % 1,
      a = i * 2.4 + Math.floor(t * 2.7 + i / 9) * 1.7;
    const p = (q: number): Point => [
      at[0] + cos(a) * 0.55 * q,
      at[1] + (0.42 + 0.3 * sin(a * 3)) * q - 1.9 * q * q,
      at[2] + sin(a) * 0.55 * q,
    ];
    g.rod(p(Math.max(0, u - 0.06)), p(u), 0.004, i % 2 ? '#ffcf74' : '#fff3cf', 3);
  }
}

/** Draws it all. */
export function drawYard(motors: MotorState) {
  for (const car of motors.vehicles ?? []) drawVehicle(g, car, run.t, prefs.steady, soil);
  for (const each of motors.allies ?? []) ally(each);
  if (stageOf(run.step).transmat !== 'cut') return;
  if (!motors.tool && run.wave === 1) toolCase(run.age - delivered);
  const item = run.utility?.item;
  if (item?.kind === 'repairTool' && item.approved && item.advance > 0.3) {
    const { p } = run;
    const far = 1.25;
    sparks([p.x + sin(p.yaw) * far, p.y - 0.05 + p.pitch * far, p.z - cos(p.yaw) * far]);
  }
}

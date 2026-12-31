// Flight, charge and contact belong to the room. Draw from that soldier's snapshot,
// even in a spectator view or just after a change of pilot.
import { dronePaint } from '../../platform/droneArt.ts';
import type { DroneState } from '../../rules/mission.ts';
import { lerpPoint } from '../field/kit.ts';
import { bank, compose, tilt, turn } from '../field/pantherRig.ts';
import { rifleTrail } from '../hostiles/soldier.ts';
import type { G, Point } from '../render/g.ts';
import { inView } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { drawAirframe, drawPayload, trunnion } from '../vehicles/droneRig.ts';
import { ahead, along, delta, eye, normal, ribbon, right } from './ribbon.ts';
import { atan2, clamp, cos, hypot, sin } from './shared.ts';

type View = Parameters<typeof inView>[0];
type Pilot = Pick<Run['p'], 'x' | 'y' | 'z' | 'yaw' | 'vx' | 'vz'>;

/** A narrow medical line to the left shoulder, with pulses travelling down it only while HP transfers. */
function link(g: G, from: Point, shoulder: Point, own: boolean, t: number, steady: boolean) {
  // From the soldier's eye continue the beam to the shoulder off the edge of the picture.
  // Someone else's beam may pass through the lens. Clip it as for a rifle's line of aim.
  const visible = own ? ([from, shoulder] as const) : ahead(g, from, shoulder);
  if (!visible) return;
  const [a, b] = visible;
  const n = normal(g, a, b);
  const glow = dronePaint('medDrone').glow;
  ribbon(g, a, b, n, -0.006, -0.002, '#279e91');
  ribbon(g, a, b, n, -0.002, 0.002, glow);
  ribbon(g, a, b, n, 0.002, 0.006, '#279e91');
  g.glow(...from, 0.15, glow, 0.72);
  if (hypot(...delta(shoulder, eye(g))) > 0.7) g.glow(...shoulder, 0.22, glow, 0.76);
  if (steady) return;
  for (let i = 0; i < 3; i++) {
    const u = (t * 1.25 + i / 3) % 1;
    const p = lerpPoint(a, b, u);
    if (hypot(...delta(p, eye(g))) > 0.58) g.glow(...p, 0.064, glow, 0.84);
  }
}

/** The power cell burns out locally. Its short shower falls away without a blast on the ground. */
function discharge(g: G, at: Point, age: number, kind: DroneState['kind'], steady: boolean) {
  if (age < 0 || age >= 0.5) return;
  const fade = 1 - 2 * age;
  const glow = dronePaint(kind).glow;
  g.glow(...at, 0.44 * fade, glow, (steady ? 0.45 : 1.3) * fade);
  if (steady) return;
  if (age < 0.12) g.light(...at, glow, 0.22 * (1 - age / 0.12), 2.2, 'blast');
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const speed = 0.48 + 0.55 * Math.abs(sin(4 * a));
    const p = (s: number): Point => [
      at[0] + cos(a) * (0.065 + speed * s),
      at[1] + (0.65 + 0.94 * cos(3 * a)) * s - 4.9 * s * s,
      at[2] + sin(a) * (0.065 + speed * s),
    ];
    const chip = p(age);
    if (i % 3 === 0) g.box(...chip, 0.049 * fade, 0.027 * fade, 0.038 * fade, '#36424b', a + age * 12, a - age * 8);
    else if (age > 0) g.rod(p(Math.max(0, age - 0.036)), chip, 0.006 * fade, i % 2 ? glow : '#fff9d2', 3);
  }
}

function flight(g: G, drone: DroneState, p: Pilot, own: boolean, t: number, steady: boolean, view?: View) {
  const { x, y, z, yaw, kind, spent } = drone;
  const at: Point = [x, y, z];
  const near = hypot(...delta(at, eye(g)));
  const flying = spent === undefined;
  // Keep clear of a close lens while manoeuvring beside a wall. A shot can still cross the view.
  const visible = near > 0.5 && (!view || inView(view, x, y, z, flying ? 0.55 : 1.5));
  if (!flying && visible) discharge(g, at, t - spent, kind, steady);
  const medical = kind === 'medDrone';
  const trace = medical ? undefined : drone.trace;
  const linking = medical && drone.healing && flying && near > 0.5;
  // Keep a crossing beam or the last shot even when its source is out of view.
  if ((!visible || !flying) && !trace && !linking) return;
  const sway = steady ? 0 : sin(t * 3.3) * 0.035;
  const roll = steady ? 0 : clamp((p.vx * cos(yaw) + p.vz * sin(yaw)) * -0.022, -0.21, 0.21);
  const pitch = steady ? 0 : clamp((p.vx * sin(yaw) - p.vz * cos(yaw)) * -0.023, -0.2, 0.2);
  const body = compose(turn(yaw), compose(tilt(pitch + sway), bank(roll + 0.6 * sway)));
  if (visible && flying) drawAirframe(g, drone, body, at, steady ? 0 : t * 19);
  const pivot = trunnion(body, at);
  const shoulder = along([p.x, p.y - 0.36, p.z], right(p.yaw), -0.21);
  const target = medical ? shoulder : trace ? ([trace.x, trace.y, trace.z] as const) : undefined;
  const [dx, dy, dz] = target ? delta(target, pivot) : ([sin(yaw), -0.08, -cos(yaw)] as const);
  const age = trace ? t - trace.born : Infinity;
  const kick = steady || age < 0 ? 0 : 0.028 * clamp(1 - age / 0.085);
  const tip = drawPayload(g, kind, pivot, atan2(dx, -dz), atan2(dy, hypot(dx, dz)), kick, !visible || !flying);
  if (linking) link(g, tip, shoulder, own, t, steady);
  // The last round leaves on the same tick the airframe is spent. Its trail keeps going.
  if (trace && target) rifleTrail(g, tip, target, age, steady || near < 2.8, tip, '#a9efe4');
}

export function drawDrones(g: G, run: Pick<Run, 'drone' | 'squad' | 'p' | 't'>, steady: boolean, view?: View) {
  if (run.drone && !run.squad?.out) flight(g, run.drone, run.p, true, run.t, steady, view);
  if (run.squad)
    for (const mate of run.squad.mates) {
      if (mate.drone && !mate.out) flight(g, mate.drone, mate.p, false, run.t, steady, view);
    }
}

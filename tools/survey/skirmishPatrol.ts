// A controller for the first-person replay. Only the patrol route and points of interest
// are specified. The soldier can miss, take fire, meet different opponents or lose the field.
import { clearRoute } from './skirmishContact.ts';
import { circuit, type Player, type Skirmish, type Unit } from './skirmish.ts';

const route = [
  [0, 0, 0],
  [4, 1, 4],
  [8, 2.8, 10],
  [16, 3.6, 13],
  [23, 2.5, 17],
  [29, 3.7, 19],
  [34, 4.4, 21],
  [42, 3.9, 22],
  [49, 3.1, 15.9],
  [56, -2.8, 16.4],
  [64, -4.5, 15.7],
  [72, 1.4, 17],
  [80, 3.7, 16],
  [90, 3.2, 19],
] as const;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
type Patrol = { yaw: number; pitch: number; lock?: number; until: number };
const path = new WeakMap<Skirmish, Patrol>();

function position(time: number) {
  const end = route.findIndex((p) => p[0] > time);
  if (end < 1) return { x: route.at(-1)![1], z: route.at(-1)![2] };
  const [at, x, z] = route[end - 1]!,
    [after, u, v] = route[end]!;
  const t = (time - at) / (after - at),
    blend = t * t * (3 - 2 * t);
  return { x: x + blend * (u - x), z: z + blend * (v - z) };
}
export function patrol(sim: Skirmish, dt: number): Player {
  const { time, grade, units } = sim;
  let state = path.get(sim);
  if (!state) {
    state = { yaw: -0.2, pitch: -0.028, until: 0 };
    path.set(sim, state);
  }
  const { x, z } = clearRoute(position(time), units),
    y = grade(x, z) + 1.61;
  let atX = 0,
    atZ = z + 25,
    height = 1.22;
  let attack = false;
  const opening = time < 4.5;
  const station = time > 27 && time < 32;
  const approach = time > 51 && time < 59;
  const after = time > 77;
  const close = (a: Unit) => Math.hypot(a.x - x, a.z - z);
  if (station) {
    atX = circuit.x;
    atZ = circuit.z;
    height = 1.18;
    attack = sim.power && time > 28.2;
  } else {
    let target: Unit | undefined;
    let best = Infinity;
    for (const unit of units) {
      const d = close(unit);
      if (d < 4 || d > 63) continue;
      let score = d + 0.29 * Math.abs(unit.x - x);
      if (opening) {
        if (unit.kind !== 'panther' || unit.team !== 0) continue;
      } else if (approach) {
        if (unit.kind !== 'meerkat' || unit.team !== 0) continue;
      } else if (after) {
        if (unit.kind === 'rifle' || unit.hp > 0) continue;
      } else {
        if (unit.team !== 1 || unit.hp <= 0 || unit.z - z < 5) continue;
        if (unit.kind === 'rifle') score *= 0.69;
        if (unit.id === state.lock && state.until > time) score *= 0.32;
      }
      if (score < best) {
        best = score;
        target = unit;
      }
    }
    if (target) {
      if (target.id !== state.lock) {
        state.lock = target.id;
        state.until = time + 2.6;
      }
      atX = target.x;
      atZ = target.z;
      height = target.kind === 'rifle' ? 1.12 : target.kind === 'panther' ? 1.34 : 1.78;
      attack = !opening && !approach && !after && time % 4.6 < 3.45;
    }
  }
  const aim = Math.atan2(atX - x, atZ - z),
    lift = Math.atan2(grade(atX, atZ) + height - y, Math.hypot(atX - x, atZ - z));
  const weight = 1 - Math.exp(-dt * (attack ? 9 : 3.7));
  const turn = wrap(aim - state.yaw);
  state.yaw += Math.sign(turn) * Math.min(Math.abs(turn) * weight, 1.25 * dt);
  state.pitch += (lift - state.pitch) * weight;
  const aligned = Math.abs(wrap(aim - state.yaw)) < 0.019 && Math.abs(state.pitch - lift) < 0.025;
  return { x, y, z, yaw: state.yaw, pitch: state.pitch, fire: attack && aligned && sim.down === 0 };
}

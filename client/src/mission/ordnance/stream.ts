// The Flamethrower's jet, drawn from the fuel in the air: every piece joined to the next by lengths closer together
// than they are thick, back to the nozzle in the hands. The rules own the fuel. `render/strikeShader.ts` makes one
// body of the lengths.
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { STRIKE_AT } from '../render/strikeGround.ts';
import type { Flames } from './flames.ts';
import { ceil, clamp, cos, dot, exp, hypot, max, min, mix, norm, sin, type V } from './kit.ts';

/** How the rules throw it: its speed, its fall, and how far it is sent above the sight where it meets it
 *  (`crates/mission/src/ordnance/{flamer,fire}.rs`). */
export const FUEL = { speed: 26, fall: 7.4, over: 0.55, meet: 13 } as const;
/** Two pieces further apart than this in time were not one squeeze of the trigger. */
const JOINED = 0.07;

/** The nozzle in the player's hands: where it stands in the world, the way it points, and the pressure behind it. */
export interface Nozzle {
  at: V;
  way: V;
  press: number;
}

/** How wide the jet is at an age. It spreads slower than it recedes, so from the eye it narrows all the way to the
 *  sight, as anything long does. */
const thick = (age: number) => 0.092 + 1.7 * age;
/** It is sent up a little, to come down on the sight. From behind the gun that reads as leaving to one side, so the
 *  first metres are drawn on the barrel's own line, until the arc has come back to it. */
function stray(age: number): number {
  const far = age * FUEL.speed;
  return max(0, far * (FUEL.over / FUEL.meet - (FUEL.fall / 2 / FUEL.speed ** 2) * far));
}
/** How wide a piece itself is, for what falls and smokes off it. */
const girth = (age: number) => 0.09 + 0.62 * (1 - exp(-age * 2.6));

/** Match only the connected, fresh end of a squadmate's jet to the barrel actually drawn.
 *  Leave the room's fuel and the end of any earlier burst alone. */
function joinBarrel(flying: (readonly number[])[], time: number, nozzle: Nozzle) {
  const { at, way } = nozzle;
  let after = time;
  for (let i = flying.length - 1; i >= 0; i--) {
    const glob = flying[i]!;
    const born = glob[6]!;
    // The room already folded the pressure and the carrier's motion into this launch.
    const far = (time - born) * hypot(glob[3]!, glob[4]!, glob[5]!);
    if (far < 0 || far >= 5 || after - born >= JOINED) break;
    const u = far / 5;
    const weight = 1 - u * u * (3 - 2 * u);
    const part = [...glob];
    for (let axis = 0; axis < 3; axis++) {
      const tip = at[axis]! + way[axis]! * far;
      part[axis] = mix(glob[axis]!, tip, weight);
    }
    flying[i] = part;
    after = born;
  }
}

/** Lays the jet of the commander at `seat` into the layer, and what peels, drips and smokes off it into `put`'s
 *  batch. */
export function stream(
  layer: StrikeLayer,
  globs: readonly (readonly number[])[],
  time: number,
  seat: number,
  nozzle: Nozzle | undefined,
  put: Flames['put'],
  outside = false,
): void {
  const { jet, uniform } = layer;
  const { eye, right, up, ahead } = layer.view;
  const flying = globs.filter((g) => !g[10] && g[11] === seat);
  const newest = flying.at(-1);
  // A late snapshot or a broken-off tongue cannot light or tether a remote muzzle.
  if (outside && nozzle) {
    const age = newest ? time - newest[6]! : Infinity;
    if (age < 0 || age >= 0.06) nozzle = undefined;
    else joinBarrel(flying, time, nozzle);
  }
  if (nozzle) {
    const [x, y, z] = [0, 1, 2].map((i) => nozzle.at[i]! + 0.1 * nozzle.way[i]!) as unknown as V;
    const size = (0.05 + 0.05 * nozzle.press) * 4.5;
    put(x, y, z, size, size, 0, 'bloom', 0.6, 1);
  }
  if (!newest) return;
  uniform.set(norm([newest[3]!, newest[4]!, newest[5]!]), STRIKE_AT.along + seat * 4);
  if (nozzle && time - newest[6]! < 0.06) {
    const [, , , vx, vy, vz, , seed, , push] = newest;
    flying.push([...nozzle.at, vx!, vy!, vz!, time, seed!, 1, push!, 0]);
  }
  // Once the trigger is let go, its tail runs thin.
  const end = flying.at(-1)![6]!;
  const tail = (born: number) => (nozzle ? 1 : mix(0.18, 1, clamp((end - born) / 0.22)));
  const lay = (...card: readonly number[]) => {
    const at = jet.next();
    if (at >= 0) jet.data.set(card, at);
  };
  for (const [i, g] of flying.entries()) {
    const [x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, born = 0, seed = 0, size = 1] = g;
    const after = flying[i + 1];
    const next = after && after[6]! - born < JOINED ? after : undefined;
    const span = next ? hypot(next[0]! - x, next[1]! - y, next[2]! - z) : 0;
    const old = time - born;
    const speed = hypot(vx, vy, vz) || 1;
    const [a, b] = [dot([vx, vy, vz], right) / speed, dot([vx, vy, vz], up) / speed];
    const [side, turn] = [hypot(a, b), Math.atan2(b, a)];
    const count = next ? clamp(ceil(span / (thick(max(0, time - next[6]!)) * 0.3)), 1, 22) : 1;
    for (let k = 0; k < count; k++) {
      const f = k / count;
      const since = next ? mix(born, next[6]!, f) : born;
      const age = time - since;
      // It wanders a little more the longer it has flown, and rolls up fat at its head.
      const way = age * age * 0.6;
      const head = 1 + 0.22 * exp(-(i + f) * 0.6) * min(1, age * 6);
      const w = thick(age) * tail(since) * (0.62 + 0.38 * size) * head;
      const [px, py, pz] = next ? [mix(x, next[0]!, f), mix(y, next[1]!, f), mix(z, next[2]!, f)] : [x, y, z];
      const at: V = [
        px + way * sin(since * 9.1),
        py - (outside ? 0 : stray(age)) + age * age * 1.1 + way * 0.6 * sin(since * 7.3),
        pz + way * cos(since * 8.3),
      ];
      if (dot([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], ahead) < 0.12) continue;
      const heat = 0.91 - 0.4 * (1 - exp(-max(0, age - 0.1) * 3));
      lay(...at, w + (span / count) * side * 1.2, w, turn, seat, heat, age, side, (since * FUEL.speed) % 4096);
    }
    // Flame peels off the top of it, burning drops fall from it, and past the first metres it trails soot.
    const s = girth(old);
    if (old > 0.1 && old < 1.1 && Math.trunc(seed * 11) % 2 === 0) {
      const w = thick(old) * mix(0.42, 0.7, side) * min(1, (1.1 - old) * 3);
      const top = y - (outside ? 0 : stray(old)) + (thick(old) * 0.3 + old * old * 1.7) * mix(0.1, 1, side);
      const [u, v] = [x + sin(seed * 9) * s * 0.5, z + cos(seed * 7) * s * 0.5];
      lay(u, top, v, w, w, 0, seat, 0.86 - old * 0.42, max(0.4, old), 0, (born * FUEL.speed) % 4096);
    }
    if (old > 0.18 && Math.trunc(seed * 13) % 3 === 0) {
      const t = old - 0.18;
      const down = y - s * 0.3 - 3.6 * t * t;
      put(x - vx * t * 0.35, down, z - vz * t * 0.35, 0.16, 0.2 + 0.3 * t, 0, 'ball', 1.12 - t * 0.5, seed);
    }
    if (old > 0.5 && Math.trunc(seed * 7) % 3 === 0) {
      const [u, v] = [x + sin(seed * 3) * s * 0.6, z + cos(seed * 4) * s * 0.6];
      const fade = clamp((old - 0.5) * 1.5, 0, 0.72) * clamp(side * 2.4 - 0.5);
      put(u, y + thick(old) * 0.5 + s + old, v, s * 1.4, s * 1.3, seed, 'soot', 0.5, seed, fade);
    }
  }
}

/** How deep in the view the jet goes in among the other cards. Seen end on it reaches from the hands to its far end:
 *  it goes in near its close end, so that nothing behind it shows over it. */
export function placeOf({ jet, view }: StrikeLayer): number {
  let [far, close] = [0, 99];
  for (let i = 0; i < jet.count * jet.floats; i += jet.floats) {
    const deep = [0, 1, 2].reduce((sum, n) => sum + (jet.data[i + n]! - view.eye[n]!) * view.ahead[n]!, 0);
    [far, close] = [max(far, deep), min(close, deep)];
  }
  return mix(close, far, 0.15);
}

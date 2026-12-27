// Keep advice in lockstep with the actual rounded lanes and the feet test in foes.rs.
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { hullHalf } from '../repairs.ts';
import type { Host, Player, Volley } from '../run.ts';
import { feetAt } from './signals.ts';
import { areaDist, clamp, max, min, pi, sin, cos } from './shared.ts';

const names = ['STRIKE', 'RUPTURE', 'TRIPLE RIFT', 'LOW WAVE', 'CHARGE', 'CROSSCUT'];

/** How long before a strike lands to step out of it, or to jump a low wave, seconds. */
export const STEP_WINDOW = 0.45;

/** `ground` is how high the ground is under them. The vault gives none: only a low wave passes under anybody there. */
export function lockAdvice(v: Volley, p: Player, t: number, jump: string, ground?: number) {
  const low = v.phase === 3,
    remaining = v.finish - t,
    ready = remaining <= STEP_WINDOW,
    m = p.motion,
    inFlight = m && (m.kind === 'jump' || m.kind === 'boost' || m.kind === 'fall'),
    // Allow the feet three ticks to clear the wave and one for the input to reach the simulation.
    tooLate = !inFlight && remaining < 4 / TICK_HZ,
    // It passes under feet this high as it lands: those of a jump, or of whoever stands on a floor above it.
    floor = ground ?? 0,
    clears = low ? 0.25 : ground === undefined ? Infinity : 1.55,
    over = !!m && feetAt(p, remaining + 1 / TICK_HZ, floor) >= floor + clears,
    safe = (over && (ready || !inFlight)) || v.tracks.every(([a, b]) => areaDist(p, a, b) > v.radius);
  const action = safe
    ? 'CLEAR'
    : !low || (inFlight && !over) || tooLate || p.tired || p.stam < 10
      ? 'MOVE'
      : ready
        ? jump
        : 'GET READY';
  return { safe, name: names[v.phase]!, action, label: names[v.phase]! + '   /   ' + action };
}

/** The same for a hull, which field.rs tests by three discs along it, whatever the blow. A hull clears one from out of
 *  its lanes, or off the ground as it lands. `floor` is the ground's level under it, before any crater. */
export function hullAdvice(v: Volley, hull: VehicleState, t: number, floor: number) {
  const [half, long] = hullHalf[hull.frame],
    nose = max(0, long - half),
    out = [-nose, 0, nose].every((back) => {
      const at = { x: hull.x - back * sin(hull.yaw), z: hull.z + back * cos(hull.yaw) };
      return v.tracks.every(([a, b]) => areaDist(at, a, b) > v.radius + half);
    }),
    remaining = max(0, v.finish - t),
    up = hull.y - floor,
    { contact, vy } = hull.roam ?? {},
    // Where it stands it stays. In the air it falls at 16 metres a second squared (springs.rs), and only a Mastiff's
    // state says how fast it goes, so another hull there is told to move. Below the floor it is under a bridge.
    off = up < 0 ? -up : contact ? up : vy === undefined ? 0 : up + remaining * (vy - 8 * remaining),
    safe = out || off >= 1.25;
  return { safe, name: names[v.phase]!, action: safe ? 'CLEAR' : 'MOVE' };
}

// Shared with foes::CARAPACE. This window reduces incoming damage without closing the socket.
export const carapace = 1.2;
/** The core's full health and each shoulder's, as foes::BULWARK_HEALTH has them: what their meters fill to. */
export const bulwarkHealth = { core: 54, shoulder: 33 } as const;
export const braced = (e: Host, t: number) => e.hp > 0 && typeof e.shattered === 'number' && t - e.shattered < carapace;

/** Project a normal sidestep with the vault's 60 Hz acceleration and current momentum.
 * Stop one stride beyond the widest lane so we point to a nearby gap, not through it.
 * All lanes must clear. A 4 cm tie keeps the cue steady across small look changes. */
export function escape(v: Volley, p: Player, remaining: number, aiming: boolean) {
  if (p.motion && p.motion.kind !== 'ground') return null;
  const speed = p.motion?.low ? 1.84 : aiming ? 2.32 : 3.95;
  const ticks = Math.floor(60 * clamp(remaining, 0, 2.55 / speed));
  // Summing the velocity recurrence in tick.rs gives the distance due to
  // the current velocity and the distance due to the new stick direction.
  const coast = (1 - Math.exp((-15 * ticks) / 60)) / (60 * Math.expm1(15 / 60));
  const reach = (ticks / 60 - coast) * speed;
  const x = p.x + p.vx * coast;
  const z = p.z + p.vz * coast;
  let best: number | null = null;
  let far = 0.04;
  for (const step of [1, -1, 2, 0, 1.5, -1.5, 0.5, -0.5]) {
    const dir = (step * pi) / 2;
    const yaw = dir + p.yaw;
    const at = { x: clamp(x + sin(yaw) * reach, -7.45, 7.45), z: clamp(z - cos(yaw) * reach, -79.2, -52.9) };
    const space = min(...v.tracks.map(([a, b]) => areaDist(at, a, b))) - v.radius;
    if (space > far + 0.04) {
      far = space;
      best = dir;
    }
  }
  return best;
}

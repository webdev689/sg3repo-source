// Keep advice in lockstep with the actual rounded lanes and the feet test in foes.rs.
import { TAKEOFF } from '../../../../generated/messages/ts/flight.ts';
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import type { Host, Player, Volley } from '../run.ts';
import { feetAt } from './signals.ts';
import { areaDist, clamp, min, pi, sin, cos } from './shared.ts';

const names = ['STRIKE', 'RUPTURE', 'TRIPLE RIFT', 'LOW WAVE', 'CHARGE', 'CROSSCUT'];

// A standing jump needs the planted frames before launch. A slide has already compressed.
export const jumpLead = (p: Player) => (p.motion?.kind === 'slide' ? 0 : TAKEOFF / TICK_HZ);
export const jumpWindow = (p: Player) => 0.45 + jumpLead(p);

export function lockAdvice(v: Volley, p: Player, t: number, jump: string) {
  const low = v.phase === 3,
    remaining = v.finish - t,
    ready = remaining <= jumpWindow(p),
    m = p.motion,
    inFlight = m && (m.kind === 'jump' || m.kind === 'boost' || m.kind === 'fall'),
    // Allow the feet three ticks to clear the wave and one for the input to reach the simulation.
    tooLate = !inFlight && remaining < jumpLead(p) + 4 / TICK_HZ,
    willHit = inFlight && feetAt(p, remaining + 1 / TICK_HZ) < 0.25,
    high = low && ready && !willHit && (m?.height ?? 0) >= 0.25,
    safe = high || v.tracks.every(([a, b]) => areaDist(p, a, b) > v.radius);
  const action = safe
    ? 'CLEAR'
    : !low || willHit || tooLate || p.tired || p.stam < 10
      ? 'MOVE'
      : ready
        ? jump
        : 'READY TO JUMP';
  return { safe, name: names[v.phase]!, action, label: names[v.phase]! + '   /   ' + action };
}

// Shared with foes::CARAPACE. This window reduces incoming damage without closing the socket.
export const carapace = 1.2;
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

// Keep advice in lockstep with the actual rounded lanes and the feet test in foes.rs.
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import type { Host, Player, Volley } from '../run.ts';
import { feetAt } from './signals.ts';
import { areaDist, bulwarkPose, clamp, min, pi, sin, cos } from './shared.ts';

// Keep the room's stride clock local to the guardian and its effects. The authored
// windup, hit and collapse take priority, even when the last locomotion was a walk.
export function guardianClock(foe: Host, time: number): [string, number] {
  const sample = bulwarkPose(foe, time);
  return sample[0] === 'walk' && foe.stride !== undefined ? ['walk', foe.stride * 0.8] : sample;
}

// Phase identifiers remain the room's mechanical contract. The same family of
// lanes can have very different spacing and recovery depending on its caster.
const casts: Partial<Record<NonNullable<Host['form']>, Readonly<Record<number, string>>>> = {
  ravager: { 1: 'SICKLE', 5: 'PINCERS' },
  amalgation: { 0: 'ERUPTION', 3: 'LOW BLOOM', 5: 'EMBRACE' },
  tyrant: { 2: 'TRIDENT', 3: 'LOW SWEEP', 5: 'CROWN' },
};
const names = ['STRIKE', 'RUPTURE', 'TRIPLE RIFT', 'LOW WAVE', 'CHARGE', 'CROSSCUT'];

/** How long before a strike lands to step out of it, or to jump a low wave, seconds. */
export const STEP_WINDOW = 0.45;

export function lockAdvice(v: Volley, p: Player, t: number, jump: string, floor = 0, form?: Host['form']) {
  const low = v.phase === 3,
    remaining = v.finish - t,
    ready = remaining <= STEP_WINDOW,
    m = p.motion,
    inFlight = m && (m.kind === 'jump' || m.kind === 'boost' || m.kind === 'fall'),
    // Allow the feet three ticks to clear the wave and one for the input to reach the simulation.
    tooLate = !inFlight && remaining < 4 / TICK_HZ,
    willHit = inFlight && feetAt(p, remaining + 1 / TICK_HZ) < floor + 0.25,
    high = low && ready && !willHit && (m?.height ?? 0) >= floor + 0.25,
    safe = high || v.tracks.every(([a, b]) => areaDist(p, a, b) > v.radius);
  const action = safe
    ? 'CLEAR'
    : !low || willHit || tooLate || p.tired || p.stam < 10
      ? 'MOVE'
      : ready
        ? jump
        : 'GET READY';
  const name = (form && casts[form]?.[v.phase]) ?? names[v.phase]!;
  return { safe, name, action, label: name + '   /   ' + action };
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
